import { describe, expect, it } from "vitest";
import { maskDigits } from "../../domain/money/mask";
import { amountFontClass } from "./amount-size";

describe("amountFontClass", () => {
  it("mantém 48px até R$ 9.999,99 (8 caracteres)", () => {
    expect(amountFontClass("0,00")).toBe("text-[48px]");
    expect(amountFontClass(maskDigits("999999"))).toBe("text-[48px]");
  });

  it("desce por degraus conforme o comprimento do texto mostrado", () => {
    expect(amountFontClass(maskDigits("9999999"))).toBe("text-[42px]"); // 99.999,99
    expect(amountFontClass(maskDigits("123456789"))).toBe("text-[36px]"); // 1.234.567,89
    expect(amountFontClass(maskDigits("99999999999"))).toBe("text-[32px]"); // 999.999.999,99
  });

  it("nunca cresce quando o texto cresce", () => {
    const sizes = Array.from({ length: 11 }, (_, i) =>
      Number(amountFontClass(maskDigits("9".repeat(i + 1))).match(/\d+/)?.[0]),
    );
    for (let i = 1; i < sizes.length; i += 1) {
      expect(sizes[i] ?? 0).toBeLessThanOrEqual(sizes[i - 1] ?? 0);
    }
  });
});
