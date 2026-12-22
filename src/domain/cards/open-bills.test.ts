import { describe, expect, it } from "vitest";
import { card, payment, purchase, world } from "./fixtures.fake";
import { cardDebtMinor } from "./open-bills";

// Fecha dia 5, vence dia 12. Em 20/11 a fatura aberta é a que fecha em 05/12.
const TODAY = "2026-11-20";
const nu = card("NU");

describe("cardDebtMinor", () => {
  it("soma a fatura aberta e a fechada que ainda não venceu", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("A", "NU", "2026-11-04", 3_000),
        purchase("B", "NU", "2026-11-06", 500),
      ],
    });
    // Em 08/11 a de novembro (A) fechou e vence dia 12; a de dezembro (B) está aberta.
    expect(cardDebtMinor(state, "2026-11-08")).toBe(3_500);
  });

  it("não conta a paga nem a vencida sem marcação", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("PAGA", "NU", "2026-11-06", 4_000),
        purchase("VENCIDA", "NU", "2026-09-10", 9_000),
      ],
      payments: [payment("P", "NU", "2026-12", { amountMinor: 4_000 })],
    });
    expect(cardDebtMinor(state, TODAY)).toBe(0);
  });

  it("compra depois de pagar a fatura aberta volta à dívida, só pelo que passou do pago", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("ANTES", "NU", "2026-11-06", 4_000),
        purchase("DEPOIS", "NU", TODAY, 1_500),
        purchase("FUTURA", "NU", "2026-11-25", 9_000),
      ],
      payments: [payment("P", "NU", "2026-12", { amountMinor: 4_000 })],
    });
    expect(cardDebtMinor(state, TODAY)).toBe(1_500);
  });

  it("pagar a mais numa fatura não abate a dívida de outra", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("A", "NU", "2026-11-04", 3_000),
        purchase("B", "NU", "2026-11-06", 500),
      ],
      payments: [payment("P", "NU", "2026-11", { amountMinor: 3_400 })],
    });
    expect(cardDebtMinor(state, "2026-11-08")).toBe(500);
  });

  it("deixa de fora a compra com data futura na fatura aberta", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("HOJE", "NU", TODAY, 1_000),
        purchase("AMANHA", "NU", "2026-11-21", 7_000),
      ],
    });
    expect(cardDebtMinor(state, TODAY)).toBe(1_000);
  });

  it("estorno abate, e nunca fica negativo", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("C", "NU", TODAY, 1_000),
        purchase("E", "NU", TODAY, 5_000, { kind: "income" }),
      ],
    });
    expect(cardDebtMinor(state, TODAY)).toBe(0);
  });
});
