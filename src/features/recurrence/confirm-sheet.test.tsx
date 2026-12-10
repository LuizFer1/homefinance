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

/** Nome do botão principal: "Confirmar R$ 80,00" (o Intl usa espaço rígido entre R$ e o valor). */
const confirmar = (reais: number) => (name: string) =>
  name.replace(/ /gu, " ") === `Confirmar R$ ${reais.toLocaleString("pt-BR")},00`;

describe("ConfirmSheet", () => {
  it("vem preenchida com a estimativa e confirma sem mudar nada", () => {
    const onConfirm = renderSheet();

    // "Out 2026", como o seletor de mês do resto do app (e não "out/2026").
    expect(screen.getByText(/Conta de luz · Out 2026/)).toBeDefined();
    expect((screen.getByLabelText("Valor real") as HTMLInputElement).value).toBe("200,00");
    fireEvent.click(screen.getByRole("button", { name: confirmar(200) }));

    expect(onConfirm).toHaveBeenCalledWith({ amountMinor: 20_000, occurredOn: "2026-10-10" });
  });

  it("confirma com o valor digitado; vazio não confirma", () => {
    const onConfirm = renderSheet();
    const input = screen.getByLabelText("Valor real");

    fireEvent.input(input, { target: { value: "" } });
    // Sem valor o botão perde o número e fica desligado.
    expect((screen.getByRole("button", { name: "Confirmar" }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    fireEvent.input(input, { target: { value: "32000" } });
    fireEvent.click(screen.getByRole("button", { name: confirmar(320) }));
    expect(onConfirm).toHaveBeenCalledWith({ amountMinor: 32_000, occurredOn: "2026-10-10" });
  });

  it("o botão principal nomeia o valor e acompanha o que foi digitado", () => {
    renderSheet();
    expect(screen.getByRole("button", { name: confirmar(200) })).toBeDefined();

    fireEvent.input(screen.getByLabelText("Valor real"), { target: { value: "8000" } });

    expect(screen.getByRole("button", { name: confirmar(80) })).toBeDefined();
    expect(screen.queryByRole("button", { name: confirmar(200) })).toBeNull();
  });

  it("Cancelar fica sempre no rodapé, e Ajustar é link no corpo só com onAdjust", () => {
    const onAdjust = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmSheet
        record={LUZ}
        today="2026-10-20"
        onConfirm={vi.fn()}
        onAdjust={onAdjust}
        onClose={onClose}
      />,
    );

    const ajustar = screen.getByRole("button", { name: "Ajustar a repetição" });
    // Fora do rodapé fixo: a saída do sheet não depende mais só do X.
    expect(ajustar.closest(".sticky")).toBeNull();
    expect(ajustar.className).toContain("min-h-11");
    fireEvent.click(ajustar);
    expect(onAdjust).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    cleanup();
    renderSheet();
    expect(screen.queryByRole("button", { name: "Ajustar a repetição" })).toBeNull();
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
