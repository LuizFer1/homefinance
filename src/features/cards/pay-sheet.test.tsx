import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { card, purchase, world } from "../../domain/cards/fixtures.fake";
import { cardInvoices } from "../../domain/cards/invoice";
import { PaySheet } from "./pay-sheet";

afterEach(cleanup);

const nu = card("nu", { name: "Nubank", closingDay: 5, dueDay: 12 });

describe("PaySheet", () => {
  function montar() {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-09-20", 10_000)],
    });
    const invoice = cardInvoices(state, nu, "2026-10-10").find((i) => i.month === "2026-10");
    if (invoice === undefined) throw new Error("sem fatura");
    render(
      <PaySheet
        card={nu}
        invoice={invoice}
        today="2026-10-10"
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />,
    );
  }

  it("valor vazio: o botão segue ativo e o toque mostra o erro sob o valor, com o foco", () => {
    montar();
    const valor = screen.getByRole("textbox", { name: "Valor" }) as HTMLInputElement;

    fireEvent.input(valor, { target: { value: "" } });
    const continuar = screen.getByRole("button", { name: "Continuar" });
    expect(continuar).toHaveProperty("disabled", false);
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(continuar);
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toBe("Informe o valor pago");
    expect(valor.getAttribute("aria-invalid")).toBe("true");
    expect(valor.getAttribute("aria-describedby")).toContain(alerta.id);
    expect(document.activeElement).toBe(valor);

    // Digitar apaga o erro; aí o botão avança.
    fireEvent.input(valor, { target: { value: "5000" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("button", { name: "Outra data" })).toBeDefined();
  });

  it("data futura escolhida em Outra data mostra o erro e não deixa passar da etapa", () => {
    montar();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Outra data" }));
    fireEvent.click(screen.getByRole("button", { name: "15 de outubro de 2026" }));

    expect(screen.getByText("O pagamento não pode ser no futuro")).toBeDefined();
    // O botão fica ativo (o toque não explica nada novo: o erro já está sob as datas),
    // mas a prévia continua fora de alcance.
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.queryByTestId("pay-preview")).toBeNull();
    expect(screen.getByText("O pagamento não pode ser no futuro")).toBeDefined();
  });
});
