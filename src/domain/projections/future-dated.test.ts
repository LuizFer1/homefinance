import { describe, expect, it } from "vitest";
import { tx } from "../reserves/fixtures.fake";
import { futureDatedMinor } from "./future-dated";

const TODAY = "2026-12-09";

describe("futureDatedMinor", () => {
  it("soma receitas e despesas do mês corrente datadas depois de hoje, em módulo", () => {
    const items = [
      tx("a", "expense", 10_000, "2026-12-12"),
      tx("b", "income", 25_000, "2026-12-20"),
      tx("c", "expense", 30_060, "2026-12-31"),
    ];
    expect(futureDatedMinor(items, TODAY)).toBe(65_060);
  });

  it("hoje e o passado não são futuros", () => {
    const items = [
      tx("a", "expense", 10_000, "2026-12-09"),
      tx("b", "expense", 5_000, "2026-12-01"),
    ];
    expect(futureDatedMinor(items, TODAY)).toBe(0);
  });

  it("outro mês não entra, nem à frente nem atrás", () => {
    const items = [
      tx("a", "expense", 10_000, "2027-01-02"),
      tx("b", "expense", 5_000, "2026-11-30"),
    ];
    expect(futureDatedMinor(items, TODAY)).toBe(0);
  });

  it("transferência e oculto não contam nos totais, então não entram", () => {
    const items = [
      tx("a", "expense", 10_000, "2026-12-12", null, { reportState: "transfer" }),
      tx("b", "expense", 7_000, "2026-12-13", null, { reportState: "hidden" }),
      tx("c", "expense", 3_000, "2026-12-14"),
    ];
    expect(futureDatedMinor(items, TODAY)).toBe(3_000);
  });
});
