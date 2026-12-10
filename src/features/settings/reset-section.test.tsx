import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResetSection } from "./reset-section";

afterEach(cleanup);

function digitar(valor: string) {
  fireEvent.input(screen.getByLabelText(/digite apagar/i), { target: { value: valor } });
}

function botao() {
  return screen.getByRole("button", { name: /apagar tudo deste aparelho/i });
}

describe("ResetSection", () => {
  it("o botao nasce ativo, mas tocar sem o texto nao apaga e explica sob o campo", () => {
    const onReset = vi.fn();
    render(<ResetSection onReset={onReset} onClose={vi.fn()} />);

    expect(botao().hasAttribute("disabled")).toBe(false);
    fireEvent.click(botao());

    const campo = screen.getByLabelText(/digite apagar/i);
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toContain("APAGAR");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.getAttribute("aria-describedby")).toBe(alerta.id);
    expect(document.activeElement).toBe(campo);
    expect(onReset).not.toHaveBeenCalled();

    // Digitar o texto exato apaga o erro; só então o toque dispara.
    digitar("APAGAR");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("nao libera com o texto em caixa errada nem parcial", () => {
    // Comparacao exata, sem trim nem toUpperCase: o ponto e a deliberacao, nao
    // a conveniencia.
    const onReset = vi.fn();
    render(<ResetSection onReset={onReset} onClose={vi.fn()} />);

    for (const texto of ["apagar", "APAGA", " APAGAR "]) {
      digitar(texto);
      fireEvent.click(botao());
      expect(onReset).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeDefined();
    }
  });

  it("dispara com o texto exato", () => {
    const onReset = vi.fn();
    render(<ResetSection onReset={onReset} onClose={vi.fn()} />);

    digitar("APAGAR");

    fireEvent.click(botao());

    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("falha no reset mostra o motivo no bloco, sem rejeicao solta", async () => {
    // `db.delete()` pode rejeitar (outra aba segurando o banco). Sem o catch
    // aqui, a promise escaparia como unhandled e a tela nao diria nada.
    const onReset = vi.fn(async () => {
      throw new Error("Banco bloqueado por outra aba");
    });
    render(<ResetSection onReset={onReset} onClose={vi.fn()} />);

    digitar("APAGAR");
    fireEvent.click(botao());

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Banco bloqueado por outra aba",
    );
  });

  it("nova tentativa limpa o erro anterior", async () => {
    const onReset = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("Banco bloqueado por outra aba"))
      .mockResolvedValueOnce(undefined);
    render(<ResetSection onReset={onReset} onClose={vi.fn()} />);

    digitar("APAGAR");
    fireEvent.click(botao());
    await screen.findByRole("alert");
    fireEvent.click(botao());

    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(onReset).toHaveBeenCalledTimes(2);
  });

  it("volta a barrar se o texto for corrigido para algo errado", () => {
    const onReset = vi.fn();
    render(<ResetSection onReset={onReset} onClose={vi.fn()} />);

    digitar("APAGAR");
    digitar("APAGARR");
    fireEvent.click(botao());

    expect(onReset).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("avisa que nao ha como desfazer antes de qualquer clique", () => {
    render(<ResetSection onReset={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByText(/não há como desfazer/i)).toBeDefined();
  });
});
