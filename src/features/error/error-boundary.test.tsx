import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./error-boundary";

let montagens = 0;

/** Lança no desenho enquanto `quebrado.valor` for verdadeiro; conta as montagens. */
const quebrado = { valor: true, erro: new Error("linha inesperada") as unknown };

function Bomba() {
  montagens += 1;
  if (quebrado.valor) throw quebrado.erro;
  return <p>tela saudavel</p>;
}

beforeEach(() => {
  montagens = 0;
  quebrado.valor = true;
  quebrado.erro = new Error("linha inesperada");
  // O limite registra o erro no console de propósito; o teste não precisa do ruído.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Caixa({
  resetKey,
  onFailedChange,
}: {
  resetKey?: string;
  onFailedChange?: (failed: boolean) => void;
}) {
  return (
    <ErrorBoundary
      resetKey={resetKey}
      onFailedChange={onFailedChange}
      fallback={({ error, reset }) => (
        <div>
          <p>falhou: {error instanceof Error ? error.message : String(error)}</p>
          <button type="button" onClick={reset}>
            de novo
          </button>
        </div>
      )}
    >
      <Bomba />
    </ErrorBoundary>
  );
}

describe("ErrorBoundary", () => {
  it("mostra o fallback quando um filho lança ao desenhar", () => {
    render(<Caixa />);

    expect(screen.getByText("falhou: linha inesperada")).toBeDefined();
    expect(screen.queryByText("tela saudavel")).toBeNull();
  });

  it("registra o erro só no console do aparelho", () => {
    render(<Caixa />);

    expect(console.error).toHaveBeenCalledWith(quebrado.erro);
  });

  it("tentar de novo monta os filhos do zero", () => {
    render(<Caixa />);
    const antes = montagens;

    quebrado.valor = false;
    fireEvent.click(screen.getByRole("button", { name: "de novo" }));

    expect(screen.getByText("tela saudavel")).toBeDefined();
    expect(montagens).toBe(antes + 1);
  });

  it("tentar de novo com o defeito ainda presente volta ao fallback, sem sumir a tela", () => {
    render(<Caixa />);

    fireEvent.click(screen.getByRole("button", { name: "de novo" }));

    expect(screen.getByText("falhou: linha inesperada")).toBeDefined();
  });

  it("trocar a resetKey limpa o erro no mesmo render", () => {
    const { rerender } = render(<Caixa resetKey="inicio" />);
    expect(screen.getByText("falhou: linha inesperada")).toBeDefined();

    quebrado.valor = false;
    rerender(<Caixa resetKey="reservas" />);

    expect(screen.getByText("tela saudavel")).toBeDefined();
  });

  it("a mesma resetKey mantém o erro", () => {
    const { rerender } = render(<Caixa resetKey="inicio" />);

    quebrado.valor = false;
    rerender(<Caixa resetKey="inicio" />);

    expect(screen.getByText(/falhou/)).toBeDefined();
  });

  it("trata throw de valor que não é Error (string vazia) como falha", () => {
    quebrado.erro = "";
    render(<Caixa />);

    expect(screen.getByText("falhou:")).toBeDefined();
  });

  it("avisa quando o fallback entra e quando sai (tentar de novo e troca de tela)", () => {
    const avisos: boolean[] = [];
    const { rerender } = render(
      <Caixa resetKey="inicio" onFailedChange={(failed) => avisos.push(failed)} />,
    );
    expect(avisos).toEqual([true]);

    quebrado.valor = false;
    fireEvent.click(screen.getByRole("button", { name: "de novo" }));
    expect(avisos).toEqual([true, false]);

    quebrado.valor = true;
    rerender(<Caixa resetKey="reservas" onFailedChange={(failed) => avisos.push(failed)} />);
    // A tela nova também quebra: pode haver um "false" no meio, o que vale é o último aviso.
    expect(avisos.at(-1)).toBe(true);

    quebrado.valor = false;
    rerender(<Caixa resetKey="inicio" onFailedChange={(failed) => avisos.push(failed)} />);
    expect(avisos.at(-1)).toBe(false);
  });

  it("sem erro, não avisa nada", () => {
    quebrado.valor = false;
    const onFailedChange = vi.fn();
    render(<Caixa onFailedChange={onFailedChange} />);

    expect(onFailedChange).not.toHaveBeenCalled();
  });

  it("sem erro, só repassa os filhos", () => {
    quebrado.valor = false;
    render(<Caixa />);

    expect(screen.getByText("tela saudavel")).toBeDefined();
  });
});
