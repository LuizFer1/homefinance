import { describe, expect, it } from "vitest";
import { card, purchase, world } from "../cards/fixtures.fake";
import { lastMethodId } from "./last-method";

const methods = [card("NU"), card("ITAU")];
const at = (createdAt: string, extra = {}) => ({ createdAt, userId: "EU", ...extra });

describe("lastMethodId", () => {
  it("é a do último criado, não a do maior id nem a da data mais recente", () => {
    const state = world({
      methods,
      transactions: [
        purchase("Z", "ITAU", "2026-12-20", 1, at("2026-12-01T10:00:00.000Z")),
        purchase("A", "NU", "2026-12-02", 1, at("2026-12-05T10:00:00.000Z")),
      ],
    });
    expect(lastMethodId(state, "EU", "expense", methods)).toBe("NU");
  });

  it("ignora importado, série, outra pessoa e o outro tipo", () => {
    const later = "2026-12-09T10:00:00.000Z";
    const state = world({
      methods,
      transactions: [
        purchase("BASE", "NU", "2026-12-01", 1, at("2026-12-01T10:00:00.000Z")),
        purchase("PDF", "ITAU", "2026-12-01", 1, at(later, { importKey: "K" })),
        purchase("SERIE", "ITAU", "2026-12-01", 1, at(later, { recurrenceId: "R" })),
        purchase("OUTRA", "ITAU", "2026-12-01", 1, at(later, { userId: "ELA" })),
        purchase("REC", "ITAU", "2026-12-01", 1, at(later, { kind: "income" })),
      ],
    });
    expect(lastMethodId(state, "EU", "expense", methods)).toBe("NU");
  });

  it("forma que não é mais oferecida não volta", () => {
    const state = world({
      methods,
      transactions: [purchase("A", "NU", "2026-12-01", 1, at("2026-12-01T10:00:00.000Z"))],
    });
    expect(lastMethodId(state, "EU", "expense", [card("ITAU")])).toBeNull();
  });
});
