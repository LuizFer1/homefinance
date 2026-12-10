import { describe, expect, it } from "vitest";
import { plainText, splitBold } from "./plain-text";

describe("splitBold", () => {
  it("alterna normal e negrito", () => {
    expect(splitBold("abre **Aplicar às semelhantes** e **Agora não**.")).toEqual([
      { text: "abre ", bold: false },
      { text: "Aplicar às semelhantes", bold: true },
      { text: " e ", bold: false },
      { text: "Agora não", bold: true },
      { text: ".", bold: false },
    ]);
  });

  it("texto sem marcador vem inteiro e normal", () => {
    expect(splitBold("sem destaque")).toEqual([{ text: "sem destaque", bold: false }]);
  });

  it("marcador sem par não engole o resto: vira texto normal", () => {
    expect(splitBold("fim **solto")).toEqual([
      { text: "fim ", bold: false },
      { text: "**solto", bold: false },
    ]);
  });
});

describe("plainText", () => {
  it("tira os marcadores e mantém o texto", () => {
    expect(plainText("Toque em **Lançamento**. Escolha **Despesa**.")).toBe(
      "Toque em Lançamento. Escolha Despesa.",
    );
  });
});
