import { describe, expect, it } from "vitest";
import { ALIVE } from "../model/row.fake";
import { stateOf, tx } from "../reserves/fixtures.fake";
import { launchedBy } from "./launched-by";

const state = {
  ...stateOf({}),
  users: { A: { ...ALIVE, id: "A", name: "Ana", color: "teal" as const, avatar: null } },
};

describe("launchedBy", () => {
  it("soma por autor, junta autor desconhecido em Sem autor e bate com o total", () => {
    const items = [
      tx("1", "expense", 300, "2026-12-01", null, { userId: "A" }),
      tx("2", "expense", 500, "2026-12-01", null, { userId: "SUMIU" }),
      tx("3", "expense", 200, "2026-12-01"),
      tx("4", "income", 9_000, "2026-12-01", null, { userId: "A" }),
      tx("5", "expense", 9_000, "2026-12-01", null, { userId: "A", reportState: "transfer" }),
    ];
    expect(launchedBy(items, state).map((row) => [row.name, row.expenseMinor])).toEqual([
      ["Sem autor", 700],
      ["Ana", 300],
    ]);
  });
});
