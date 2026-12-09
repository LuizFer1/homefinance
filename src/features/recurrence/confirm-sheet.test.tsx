import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { ConfirmSheet } from "./confirm-sheet";

afterEach(cleanup);

const LUZ: Transaction = {
  ...ALIVE,
  id: "LUZ-OUT",
  kind: "expense",
  description: "Conta de luz",
  amountMinor: 20_000,
  currency: "BRL",
  categoryId: null,
  paymentMethodId: null,
  cashbackMinor: null,
  occurredOn: "2026-10-10",
  userId: null,
  recurrenceId: "SERIE",
  occurrenceKey: "SERIE:2026-10",
  estimated: true,
};

function renderSheet() {
  const onConfirm = vi.fn();
  render(<ConfirmSheet record={LUZ} today="2026-10-20" onConfirm={onConfirm} onClose={vi.fn()} />);
  return onConfirm;
}

describe("ConfirmSheet", () => {
  it("vem preenchida com a estimativa e confirma sem mudar nada", () => {
    const onConfirm = renderSheet();

    expect(screen.getByText(/Conta de luz · out\/2026/)).toBeDefined();
    expect((screen.getByLabelText("Valor real") as HTMLInputElement).value).toBe("200,00");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(onConfirm).toHaveBeenCalledWith({ amountMinor: 20_000, occurredOn: "2026-10-10" });
  });

  it("confirma com o valor digitado; vazio não confirma", () => {
    const onConfirm = renderSheet();
    const input = screen.getByLabelText("Valor real");

    fireEvent.input(input, { target: { value: "" } });
    expect((screen.getByRole("button", { name: "Confirmar" }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    fireEvent.input(input, { target: { value: "32000" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(onConfirm).toHaveBeenCalledWith({ amountMinor: 32_000, occurredOn: "2026-10-10" });
  });

  it("com onAdjust o botão Ajustar abre a recorrência; sem ele fica o Cancelar", () => {
    const onAdjust = vi.fn();
    render(
      <ConfirmSheet
        record={LUZ}
        today="2026-10-20"
        onConfirm={vi.fn()}
        onAdjust={onAdjust}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ajustar" }));

    expect(onAdjust).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    cleanup();
    renderSheet();
    expect(screen.queryByRole("button", { name: "Ajustar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDefined();
  });

  it("avisa quando o valor digitado é dez vezes menor que a estimativa", () => {
    render(
      <ConfirmSheet
        record={{ ...LUZ, amountMinor: 50_000 }}
        today="2026-10-20"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByText(/dez vezes/)).toBeNull();

    // 5000 com a máscara de centavos é R$ 50,00: o zero que faltou.
    fireEvent.input(screen.getByLabelText("Valor real"), { target: { value: "5000" } });

    expect(screen.getByRole("status").textContent).toContain("dez vezes menor");
  });

  it("avisa quando o valor digitado é dez vezes maior que a estimativa", () => {
    renderSheet();

    fireEvent.input(screen.getByLabelText("Valor real"), { target: { value: "200000" } });

    expect(screen.getByRole("status").textContent).toContain("dez vezes maior");
  });

  it("não avisa com valor próximo da estimativa", () => {
    render(
      <ConfirmSheet
        record={{ ...LUZ, amountMinor: 50_000 }}
        today="2026-10-20"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.input(screen.getByLabelText("Valor real"), { target: { value: "52000" } });

    expect(screen.queryByText(/dez vezes/)).toBeNull();
  });
});
