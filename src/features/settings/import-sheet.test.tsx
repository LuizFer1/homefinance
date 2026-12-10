import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrepareResult } from "../../data/import";
import type { ImportPlan } from "../../domain/export/import-data";
import { TABLE_NAMES, type TableName } from "../../domain/model/app-state";
import { StaleRowsError } from "../session/session";
import { ImportSheet } from "./import-sheet";

afterEach(cleanup);

function planWith(total: number): ImportPlan {
  const counts = Object.fromEntries(
    TABLE_NAMES.map((t) => [t, { created: 0, updated: 0, deleted: 0, ignored: 0 }]),
  ) as ImportPlan["counts"];
  const table: TableName = "budgets";
  counts[table] = { created: total, updated: 0, deleted: 0, ignored: 2 };
  return {
    counts,
    rows: {},
    expected: {},
    total,
    maxHlc: null,
    unknownTables: [],
    exportedAt: null,
  };
}

const FILE = new File(["{}"], "homefinance-2026-10-21.json", { type: "application/json" });

function open(over: {
  prepare?: (file: File) => Promise<PrepareResult>;
  apply?: (plan: ImportPlan) => Promise<void>;
}) {
  const onPrepare = vi.fn(over.prepare ?? (async () => ({ ok: true as const, plan: planWith(3) })));
  const onApply = vi.fn(over.apply ?? (async () => {}));
  const onClose = vi.fn();
  render(<ImportSheet onPrepare={onPrepare} onApply={onApply} onClose={onClose} />);
  return { onPrepare, onApply, onClose };
}

/** A etapa atual só existe no `aria-current` do Progress: não há subtítulo com o nome dela (#179). */
function etapa() {
  return screen
    .getByRole("list", { name: "Etapas" })
    .querySelector("[aria-current='step']")
    ?.getAttribute("aria-label");
}

function choose() {
  fireEvent.change(screen.getByLabelText("Escolher arquivo"), { target: { files: [FILE] } });
}

describe("ImportSheet", () => {
  it("comeca na escolha do arquivo e a previa nao esta alcancavel", () => {
    open({});

    expect(etapa()).toBe("Arquivo");
    // Sem o nome da etapa numa segunda linha: as setas dividem a linha do Progress (#179, TRV-5).
    expect(screen.queryByText("Escolha o arquivo")).toBeNull();
    const linhaDoProgress = screen.getByRole("list", { name: "Etapas" }).parentElement;
    expect(linhaDoProgress?.contains(screen.getByLabelText("Próxima etapa"))).toBe(true);
    expect(screen.queryByRole("button", { name: /^importar/i })).toBeNull();
    expect((screen.getByLabelText("Próxima etapa") as HTMLButtonElement).disabled).toBe(true);
  });

  it("o esqueleto e o do Importar PDF: Escolher arquivo e o primario do rodape", () => {
    open({});

    const botao = screen.getByRole("button", { name: "Escolher arquivo" }) as HTMLButtonElement;
    expect(botao.className).toContain("bg-highlight");
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeTruthy();
    // O seletor nativo continua um so, escondido: o botao do rodape o aciona.
    const input = screen.getByLabelText("Escolher arquivo") as HTMLInputElement;
    const clique = vi.spyOn(input, "click");
    fireEvent.click(botao);
    expect(clique).toHaveBeenCalledOnce();
  });

  it("o nome do arquivo na previa quebra por overflow-wrap, nao por break-all", async () => {
    open({});
    choose();
    const nome = await screen.findByText("homefinance-2026-10-21.json");
    expect(nome.className).toContain("[overflow-wrap:anywhere]");
    expect(nome.className).not.toContain("break-all");
  });

  it("mostra a previa por tabela e so grava ao confirmar, com botao que nomeia a acao", async () => {
    const { onApply } = open({});

    choose();

    await waitFor(() => expect(etapa()).toBe("Prévia"));
    expect(screen.getByText("Limites por categoria")).toBeTruthy();
    expect(screen.getByText("3 novos")).toBeTruthy();
    expect(screen.queryByText(/ignoradas|apagadas|atualizadas/)).toBeNull();
    expect(screen.getByText(/2 já estavam aqui/)).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Restaurar" }));

    await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
    expect((await screen.findByRole("status")).textContent).toMatch(/3 itens restaurados/);
    // Concluído, o rodapé fecha: o primário é o Fechar.
    const fechar = screen.getAllByRole("button", { name: "Fechar" });
    expect(fechar.some((botao) => botao.className.includes("bg-highlight"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Escolher arquivo" })).toBeNull();
  });

  it("lista so os tipos que mudam, com genero certo, e nao mostra zeros", async () => {
    const plan = planWith(2);
    plan.counts.users = { created: 1, updated: 1, deleted: 0, ignored: 0 };
    plan.counts.categories = { created: 0, updated: 0, deleted: 0, ignored: 5 };
    open({ prepare: async () => ({ ok: true, plan }) });

    choose();

    expect(await screen.findByText("Perfis")).toBeTruthy();
    expect(screen.getByText("1 novo · 1 atualizado")).toBeTruthy();
    expect(screen.getByText("Limites por categoria")).toBeTruthy();
    expect(screen.queryByText("Categorias")).toBeNull();
    expect(screen.queryByText(/0 novas|0 atualizadas|0 apagadas/)).toBeNull();
    expect(screen.getByText(/7 já estavam aqui/)).toBeTruthy();
  });

  it("arquivo invalido mostra a mensagem e fica na escolha", async () => {
    open({ prepare: async () => ({ ok: false, message: "Este arquivo não é um JSON válido." }) });

    choose();

    expect((await screen.findByRole("alert")).textContent).toMatch(/JSON válido/);
    expect(etapa()).toBe("Arquivo");
  });

  it("sem nada novo, o botao fica desabilitado e diz isso", async () => {
    open({ prepare: async () => ({ ok: true, plan: planWith(0) }) });

    choose();

    const button = (await screen.findByRole("button", {
      name: /nada para restaurar/i,
    })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("StaleRowsError volta para a escolha pedindo o arquivo de novo", async () => {
    open({ apply: () => Promise.reject(new StaleRowsError()) });

    choose();
    fireEvent.click(await screen.findByRole("button", { name: "Restaurar" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/mudaram em outra aba/);
    expect(etapa()).toBe("Arquivo");
  });

  it("mostra tabelas desconhecidas como ignoradas", async () => {
    open({
      prepare: async () => ({ ok: true, plan: { ...planWith(1), unknownTables: ["futuro"] } }),
    });

    choose();

    expect((await screen.findByText(/versão mais nova/)).textContent).toMatch(/futuro/);
  });
});
