import { describe, expect, it } from "vitest";
import { budgetIdFor } from "../budgets/budget-id";
import { budgetReport } from "../budgets/status";
import type { Ulid } from "../ids/ulid";
import { category } from "../model/books.fake";
import { ALIVE } from "../model/row.fake";
import { stateOf, tx } from "../reserves/fixtures.fake";
import { monthOf } from "./periods";
import { listTransactions } from "./selectors";
import { spendDirection as direction } from "./spend-direction";

const state = {
  ...stateOf({
    transactions: [
      tx("1", "expense", 108_934, "2026-12-10", "M"),
      tx("2", "expense", 5_000, "2026-12-17", "T"),
      tx("3", "expense", 90_000, "2026-11-10", "M"),
    ],
  }),
  categories: {
    M: category("M", { name: "Mercado" }),
    T: category("T", { name: "Transporte" }),
  },
  budgets: {
    B: { ...ALIVE, id: budgetIdFor("M"), categoryId: "M", limitMinor: 141_500 },
  },
};
const on = "2026-12-21";

function spendDirection(
  st: typeof state,
  entry: { categoryId: Ulid | null; amountMinor: number; occurredOn: string },
) {
  const month = monthOf(entry.occurredOn);
  return direction(st, budgetReport(listTransactions(st), st, month), { ...entry, month });
}

describe("spendDirection", () => {
  it("com limite, diz quanto sobra depois deste gasto", () => {
    expect(spendDirection(state, { categoryId: "M", amountMinor: 8_500, occurredOn: on })).toEqual({
      kind: "left",
      categoryName: "Mercado",
      month: "2026-12",
      amountMinor: 24_066,
    });
  });

  it("no limite exato ainda cabe; um centavo a mais passa", () => {
    const at = (amountMinor: number) =>
      spendDirection(state, { categoryId: "M", amountMinor, occurredOn: on });
    expect(at(32_566)).toMatchObject({ kind: "left", amountMinor: 0 });
    expect(at(32_567)).toMatchObject({ kind: "over", amountMinor: 1 });
  });

  it("sem limite, dá o total da categoria no mês, com este gasto", () => {
    expect(
      spendDirection(state, { categoryId: "T", amountMinor: 8_500, occurredOn: on }),
    ).toMatchObject({ kind: "total", amountMinor: 13_500 });
  });

  it("usa o mês da data escolhida", () => {
    expect(
      spendDirection(state, { categoryId: "M", amountMinor: 1_500, occurredOn: "2026-11-30" }),
    ).toMatchObject({ month: "2026-11", kind: "left", amountMinor: 50_000 });
  });

  it("sem valor ou sem categoria viva, nada", () => {
    expect(spendDirection(state, { categoryId: "M", amountMinor: 0, occurredOn: on })).toBeNull();
    expect(spendDirection(state, { categoryId: null, amountMinor: 5, occurredOn: on })).toBeNull();
    expect(spendDirection(state, { categoryId: "X", amountMinor: 5, occurredOn: on })).toBeNull();
  });
});
