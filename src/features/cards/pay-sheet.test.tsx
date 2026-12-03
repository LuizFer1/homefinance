import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { card, purchase, world } from "../../domain/cards/fixtures.fake";
import { cardInvoices } from "../../domain/cards/invoice";
import { PaySheet } from "./pay-sheet";

afterEach(cleanup);

const nu = card("nu", { name: "Nubank", closingDay: 5, dueDay: 12 });

describe("PaySheet", () => {
  it("data futura escolhida em Outra data mostra o erro e trava o Continuar", () => {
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

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Outra data" }));
    fireEvent.click(screen.getByRole("button", { name: "15 de outubro de 2026" }));

    expect(screen.getByText("O pagamento não pode ser no futuro")).toBeDefined();
    expect(screen.getByRole("button", { name: "Continuar" })).toHaveProperty("disabled", true);
  });
});
