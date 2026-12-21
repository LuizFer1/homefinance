import { describe, expect, it } from "vitest";
import { category } from "../model/books.fake";
import { stateOf, tx } from "../reserves/fixtures.fake";
import { topCategories } from "./top-categories";

const byId = <T extends { id: string }>(rows: T[]) =>
  Object.fromEntries(rows.map((row) => [row.id, row]));
const categories = byId([
  category("A", { name: "Aluguel", kind: "expense" }),
  category("M", { name: "Mercado", kind: "expense" }),
  category("P", { name: "Pets", kind: "expense" }),
  category("S", { name: "Salário", kind: "income" }),
]);

describe("topCategories", () => {
  it("mais usadas primeiro, completa em ordem alfabética e respeita o tipo", () => {
    const state = {
      ...stateOf({
        transactions: [
          tx("1", "expense", 1, "2026-12-01", "P"),
          tx("2", "expense", 1, "2026-12-02", "P"),
          tx("3", "expense", 1, "2026-10-01", "M"),
        ],
      }),
      categories,
    };
    expect(topCategories(state, "expense", "2026-12-21", 3).map((c) => c.id)).toEqual([
      "P",
      "M",
      "A",
    ]);
  });

  it("uso antigo ou futuro não conta", () => {
    const state = {
      ...stateOf({
        transactions: [
          tx("1", "expense", 1, "2026-09-30", "P"),
          tx("2", "expense", 1, "2027-01-01", "P"),
          tx("3", "expense", 1, "2026-12-01", "M"),
        ],
      }),
      categories,
    };
    expect(topCategories(state, "expense", "2026-12-21", 1).map((c) => c.id)).toEqual(["M"]);
  });
});
