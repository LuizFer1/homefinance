import { describe, expect, it } from "vitest";
import { tx } from "../reserves/fixtures.fake";
import { futureDated } from "./future-dated";

const TODAY = "2026-12-09";

describe("futureDated", () => {
  it("soma receitas e despesas do mês corrente datadas depois de hoje, cada uma à parte", () => {
    const items = [
      tx("a", "expense", 10_000, "2026-12-12"),
      tx("b", "income", 25_000, "2026-12-20"),
      tx("c", "expense", 30_060, "2026-12-31"),
    ];
    expect(futureDated(items, TODAY)).toEqual({ incomeMinor: 25_000, expenseMinor: 40_060 });
  });

  it("hoje e o passado não são futuros", () => {
    const items = [
      tx("a", "expense", 10_000, "2026-12-09"),
      tx("b", "expense", 5_000, "2026-12-01"),
    ];
    expect(futureDated(items, TODAY)).toEqual({ incomeMinor: 0, expenseMinor: 0 });
  });

  it("outro mês não entra, nem à frente nem atrás", () => {
    const items = [
      tx("a", "expense", 10_000, "2027-01-02"),
      tx("b", "expense", 5_000, "2026-11-30"),
    ];
    expect(futureDated(items, TODAY)).toEqual({ incomeMinor: 0, expenseMinor: 0 });
  });

  it("transferência e oculto não contam nos totais, então não entram", () => {
    const items = [
      tx("a", "expense", 10_000, "2026-12-12", null, { reportState: "transfer" }),
      tx("b", "expense", 7_000, "2026-12-13", null, { reportState: "hidden" }),
      tx("c", "expense", 3_000, "2026-12-14"),
    ];
    expect(futureDated(items, TODAY)).toEqual({ incomeMinor: 0, expenseMinor: 3_000 });
  });
});
