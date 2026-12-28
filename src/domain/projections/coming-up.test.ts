import { describe, expect, it } from "vitest";
import { tx } from "../reserves/fixtures.fake";
import { comingUp } from "./future-dated";

describe("comingUp", () => {
  it("só depois de hoje, do mais próximo ao mais distante", () => {
    const items = [
      tx("IPVA", "expense", 100_000, "2027-01-20"),
      tx("HOJE", "expense", 5_000, "2026-12-21"),
      tx("BONUS", "income", 30_000, "2026-12-30"),
    ];
    const result = comingUp(items, "2026-12-21");
    expect(result.map((item) => item.id)).toEqual(["BONUS", "IPVA"]);
  });

  it("transferência aparece na lista", () => {
    const items = [tx("T", "expense", 9_000, "2026-12-30", null, { reportState: "transfer" })];
    expect(comingUp(items, "2026-12-21")).toEqual(items);
  });
});
