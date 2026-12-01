import { describe, expect, it } from "vitest";
import { formatBytes, readUsage } from "./storage-usage";

describe("formatBytes", () => {
  it("formata em pt-BR com uma casa", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(3.2 * 1024 * 1024)).toBe("3,2 MB");
    expect(formatBytes(5 * 1024 ** 3)).toBe("5,0 GB");
  });
  it("entrada invalida vira 0 B", () => {
    expect(formatBytes(Number.NaN)).toBe("0 B");
    expect(formatBytes(-1)).toBe("0 B");
  });
});

describe("readUsage", () => {
  it("le usage", async () => {
    expect(await readUsage({ estimate: async () => ({ usage: 100 }) })).toBe(100);
  });
  it("sem API, sem usage ou lancando devolve null", async () => {
    expect(await readUsage(undefined)).toBeNull();
    expect(await readUsage({ estimate: async () => ({}) })).toBeNull();
    expect(
      await readUsage({
        estimate: async () => {
          throw new Error("x");
        },
      }),
    ).toBeNull();
  });
});
