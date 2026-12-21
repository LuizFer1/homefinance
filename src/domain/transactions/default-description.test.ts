import { describe, expect, it } from "vitest";
import { category } from "../model/books.fake";
import { stateOf, tx } from "../reserves/fixtures.fake";
import { withDefaultDescription } from "./default-description";

const state = {
  ...stateOf({}),
  categories: { A: category("A", { name: "Alimentação" }), L: category("L", { name: "Lazer" }) },
};
const row = (description: string) => tx("1", "expense", 100, "2026-12-01", "A", { description });

describe("withDefaultDescription", () => {
  it("descrição que era o nome da categoria acompanha a troca", () => {
    const before = row("Alimentação");
    expect(withDefaultDescription(state, before, { ...before, categoryId: "L" }).description).toBe(
      "Lazer",
    );
  });

  it("descrição própria, ou editada agora, não muda", () => {
    const own = row("Padaria");
    expect(withDefaultDescription(state, own, { ...own, categoryId: "L" }).description).toBe(
      "Padaria",
    );
    const before = row("Alimentação");
    const typed = { ...before, categoryId: "L", description: "Cinema" };
    expect(withDefaultDescription(state, before, typed).description).toBe("Cinema");
  });

  it("sem categoria nova, mantém", () => {
    const before = row("Alimentação");
    expect(withDefaultDescription(state, before, { ...before, categoryId: null }).description).toBe(
      "Alimentação",
    );
  });
});
