import { describe, expect, it } from "vitest";
import { tenfoldChange } from "./magnitude";

describe("tenfoldChange", () => {
  it("dez vezes maior ou mais é 'bigger', no limite exato inclusive", () => {
    expect(tenfoldChange(5_000, 50_000)).toBe("bigger");
    expect(tenfoldChange(5_000, 49_999)).toBeNull();
  });

  it("dez vezes menor ou menos é 'smaller', no limite exato inclusive", () => {
    expect(tenfoldChange(500_000, 50_000)).toBe("smaller");
    expect(tenfoldChange(500_000, 50_001)).toBeNull();
  });

  it("o caso do 5000 digitado no lugar de 5000 reais", () => {
    expect(tenfoldChange(500_000, 5_000)).toBe("smaller");
  });

  it("compara módulos: saldo negativo vira positivo sem avisar à toa", () => {
    expect(tenfoldChange(-10_000, 10_000)).toBeNull();
    expect(tenfoldChange(-10_000, 100_000)).toBe("bigger");
  });

  it("sem valor anterior ou novo não há proporção", () => {
    expect(tenfoldChange(0, 10_000)).toBeNull();
    expect(tenfoldChange(10_000, 0)).toBeNull();
  });
});
