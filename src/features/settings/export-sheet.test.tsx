import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import { ALIVE } from "../../domain/model/row.fake";
import { ExportSheet } from "./export-sheet";

afterEach(cleanup);

const STATE = {
  ...EMPTY_APP_STATE,
  budgets: { A: { ...ALIVE, id: "A", categoryId: "C", limitMinor: 1 } },
};

function open(onExport: () => Promise<void> = vi.fn(async () => {})) {
  render(<ExportSheet state={STATE} today="2026-10-21" onExport={onExport} onClose={vi.fn()} />);
  return onExport;
}

describe("ExportSheet", () => {
  it("mostra o aviso de privacidade e nao baixa antes de avancar", () => {
    const onExport = open();

    expect(screen.getByText(/quem abrir o arquivo lê tudo/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /baixar arquivo/i })).toBeNull();
    expect(onExport).not.toHaveBeenCalled();
  });

  it("o nome da etapa so existe no aria-label do Progress; as setas dividem a linha dele (#179)", () => {
    open();

    expect(screen.queryByText("Antes de baixar")).toBeNull();
    const linha = screen.getByRole("list", { name: "Etapas" }).parentElement;
    expect(linha?.contains(screen.getByLabelText("Próxima etapa"))).toBe(true);
    expect(linha?.contains(screen.getByLabelText("Etapa anterior"))).toBe(true);
    expect(
      screen
        .getByRole("list", { name: "Etapas" })
        .querySelector("[aria-current='step']")
        ?.getAttribute("aria-label"),
    ).toBe("Aviso");
    fireEvent.click(screen.getByLabelText("Próxima etapa"));
    expect(screen.queryByText("Prévia do arquivo")).toBeNull();
    expect(screen.getByText("homefinance-2026-10-21.json")).toBeTruthy();
  });

  it("a etapa 1 cancela e o Continuar vai sem seta", () => {
    const onClose = vi.fn();
    render(<ExportSheet state={STATE} today="2026-10-21" onExport={vi.fn()} onClose={onClose} />);
    expect(screen.getByRole("button", { name: "Continuar" }).querySelector("svg")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("na previa mostra o nome do arquivo e baixa ao confirmar", async () => {
    const onExport = open();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("homefinance-2026-10-21.json")).toBeTruthy();
    expect(screen.getByText("Limites por categoria")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /baixar arquivo/i }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(onExport).toHaveBeenCalledOnce();
  });

  it("depois de baixar o botao vira Baixado e a confirmacao fica acima da tabela", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: /baixar arquivo/i }));

    const botao = await screen.findByRole("button", { name: "Baixado" });
    expect(botao.querySelector("svg")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /baixar arquivo/i })).toBeNull();
    const aviso = screen.getByRole("status");
    const tabela = screen.getByRole("list", { name: "Conteúdo" });
    // O aviso vem antes da tabela no documento: aparece sem rolar.
    expect(aviso.compareDocumentPosition(tabela) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("o nome do arquivo quebra por overflow-wrap, e nao no meio da extensao por break-all", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    const nome = screen.getByText("homefinance-2026-10-21.json");
    expect(nome.className).toContain("[overflow-wrap:anywhere]");
    expect(nome.className).not.toContain("break-all");
  });

  it("mostra o erro quando a exportacao falha", async () => {
    open(() => Promise.reject(new Error("banco fechado")));

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: /baixar arquivo/i }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/banco fechado/);
  });
});
