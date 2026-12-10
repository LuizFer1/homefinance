import { describe, expect, it } from "vitest";
import { onTokenColor } from "./color-token";

describe("onTokenColor", () => {
  it("aponta para a letra medida do token", () => {
    expect(onTokenColor("indigo")).toBe("var(--color-on-tag-indigo)");
  });

  it("token desconhecido (versão futura) cai no neutro, como a cor do fundo", () => {
    expect(onTokenColor("turquesa-do-futuro")).toBe("var(--color-on-tag-slate)");
  });
});
