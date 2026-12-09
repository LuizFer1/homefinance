import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportAll } from "../../data/export";
import { buildRow } from "../../data/repository";
import { openTestDb, TEST_DEVICE_ID } from "../../data/test-db.fake";
import { createRowClock } from "../../domain/clock/row-clock";
import type { Category } from "../../domain/model/category";
import { ErrorBoundary } from "./error-boundary";
import { ErrorScreen, errorDetails } from "./error-screen";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function tela(overrides: Partial<Parameters<typeof ErrorScreen>[0]> = {}) {
  const props = {
    variant: "screen" as const,
    error: new Error("valor inesperado"),
    onRetry: vi.fn(),
    onReload: vi.fn(),
    onExport: vi.fn(async () => {}),
    ...overrides,
  };
  render(<ErrorScreen {...props} />);
  return props;
}

describe("ErrorScreen", () => {
  it("diz em português que nada foi apagado e oferece as três saídas", () => {
    tela();

    expect(screen.getByRole("heading", { name: "Não deu para mostrar esta tela" })).toBeDefined();
    expect(screen.getByRole("alert").textContent).toMatch(/nada foi apagado/i);
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Recarregar" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Exportar meus dados" })).toBeDefined();
  });

  it("na raiz o título muda e a mensagem não fala em menu", () => {
    tela({ variant: "root" });

    expect(screen.getByRole("heading", { name: "Algo deu errado" })).toBeDefined();
    expect(screen.getByRole("alert").textContent).not.toMatch(/menu/i);
  });

  it("na raiz, sem onRetry, não há Tentar de novo e Recarregar vira a ação principal", () => {
    const props = tela({ variant: "root", onRetry: undefined });

    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Recarregar" }));
    expect(props.onReload).toHaveBeenCalledTimes(1);
  });

  it("o texto do erro fica num bloco recolhido", () => {
    tela({ error: new Error("valor inesperado") });

    const detalhes = screen.getByText("Detalhes do erro").closest("details");
    expect(detalhes).not.toBeNull();
    expect(detalhes?.open).toBe(false);
    expect(detalhes?.textContent).toContain("valor inesperado");
  });

  it("uma linha de ajuda sob cada botão diz a diferença entre os dois", () => {
    tela();

    const tentar = screen.getByRole("button", { name: "Tentar de novo" }).parentElement;
    const recarregar = screen.getByRole("button", { name: "Recarregar" }).parentElement;
    expect(tentar?.textContent).toMatch(/Desenha esta tela outra vez/);
    expect(recarregar?.textContent).toMatch(/Abre o app do zero/);
  });

  it("na raiz há só a linha de ajuda do Recarregar", () => {
    tela({ variant: "root", onRetry: undefined });

    expect(screen.queryByText(/Desenha esta tela outra vez/)).toBeNull();
    expect(screen.getByText(/Abre o app do zero/)).toBeDefined();
  });

  it("o alvo de toque do Detalhes do erro é o summary, com altura de verdade", () => {
    tela();

    const summary = screen.getByText("Detalhes do erro");
    expect(summary.tagName).toBe("SUMMARY");
    expect(summary.className.split(" ")).toContain("block");
    expect(summary.className).toContain("py-3.5");
  });

  it("Tentar de novo e Recarregar chamam os callbacks", () => {
    const props = tela();

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    fireEvent.click(screen.getByRole("button", { name: "Recarregar" }));

    expect(props.onRetry).toHaveBeenCalledTimes(1);
    expect(props.onReload).toHaveBeenCalledTimes(1);
  });

  it("exporta, avisa que o arquivo traz valores em texto puro e não exporta duas vezes ao mesmo tempo", async () => {
    let terminar: () => void = () => {};
    const onExport = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          terminar = resolve;
        }),
    );
    tela({ onExport });

    fireEvent.click(screen.getByRole("button", { name: "Exportar meus dados" }));
    expect(screen.getByRole("button", { name: "Gerando arquivo…" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Gerando arquivo…" }));
    terminar();

    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Arquivo gerado/));
    expect(screen.getByRole("status").textContent).toMatch(/texto puro/);
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it("mostra o motivo em português quando o export falha, sem a mensagem crua", async () => {
    const quota = new Error("The quota has been exceeded.");
    quota.name = "QuotaExceededError";
    tela({ onExport: vi.fn(() => Promise.reject(quota)) });

    fireEvent.click(screen.getByRole("button", { name: "Exportar meus dados" }));

    await waitFor(() =>
      expect(screen.getAllByRole("alert").at(-1)?.textContent).toMatch(
        /^Não foi possível gerar o arquivo\. Não há espaço livre/,
      ),
    );
  });

  it("export com erro desconhecido cai no texto padrão, nunca no inglês cru", async () => {
    tela({ onExport: vi.fn(() => Promise.reject(new Error("e.slice is not a function"))) });

    fireEvent.click(screen.getByRole("button", { name: "Exportar meus dados" }));

    await waitFor(() =>
      expect(screen.getAllByRole("alert").at(-1)?.textContent).toBe(
        "Não foi possível gerar o arquivo. Tente de novo; se continuar, veja os detalhes do erro.",
      ),
    );
  });
});

describe("errorDetails", () => {
  it("prefixa nome e mensagem quando o stack não os traz (Safari, Firefox)", () => {
    const erro = new TypeError("x is undefined");
    erro.stack = "render@app.js:1:1";

    expect(errorDetails(erro)).toBe("TypeError: x is undefined\nrender@app.js:1:1");
  });

  it("não repete a mensagem quando o stack já a traz (Chrome)", () => {
    const erro = new Error("boom");
    erro.stack = "Error: boom\n    at render (app.js:1:1)";

    expect(errorDetails(erro)).toBe("Error: boom\n    at render (app.js:1:1)");
  });

  it("aceita o que não é Error e corta o excesso", () => {
    expect(errorDetails("texto solto")).toBe("texto solto");
    expect(errorDetails("a".repeat(5000)).length).toBe(4001);
  });
});

describe("Exportar meus dados a partir do limite", () => {
  it("baixa o conteúdo do banco mesmo com a árvore quebrada e sem estado em memória", async () => {
    const db = openTestDb();
    try {
      const clock = createRowClock({
        deviceId: TEST_DEVICE_ID,
        now: () => 1_754_697_500_000,
        randomChunk: (count) => Array.from({ length: count }, () => 0),
      });
      await db.categories.put(
        buildRow<Category>(clock, { name: "Mercado", icon: "cart", color: "teal" } as never),
      );

      const baixados: string[] = [];
      const link = {
        href: "",
        download: "",
        rel: "",
        style: { display: "" },
        click() {},
        remove() {},
      };
      const deps = {
        doc: {
          createElement: () => link,
          body: { appendChild() {} },
        } as unknown as Document,
        url: {
          createObjectURL: (blob: Blob) => {
            void blob.text().then((text) => baixados.push(text));
            return "blob:fake";
          },
          revokeObjectURL() {},
        },
      };

      function Quebrado(): never {
        throw new Error("renderizacao quebrada");
      }

      render(
        <ErrorBoundary
          fallback={({ error, reset }) => (
            <ErrorScreen
              variant="root"
              error={error}
              onRetry={reset}
              onReload={() => {}}
              onExport={() => exportAll(db, 1_754_697_600_000, "2026-12-07", deps)}
            />
          )}
        >
          <Quebrado />
        </ErrorBoundary>,
      );

      fireEvent.click(screen.getByRole("button", { name: "Exportar meus dados" }));

      await waitFor(() => expect(screen.getByRole("status")).toBeDefined());
      await waitFor(() => expect(baixados).toHaveLength(1));
      expect(baixados[0]).toContain("Mercado");
      expect(link.download).toContain("2026-12-07");
    } finally {
      await db.delete();
    }
  });
});
