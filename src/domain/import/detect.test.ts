import { describe, expect, it } from "vitest";
import { detectDocumentKind, entriesPeriod } from "./detect";

describe("detectDocumentKind", () => {
  it("reconhece fatura de cartão pelas palavras de cabeçalho", () => {
    expect(
      detectDocumentKind(["Fatura Nubank", "Vencimento 10/10/2026", "Limite total R$ 5.000,00"]),
    ).toBe("card");
  });

  it("reconhece extrato de conta", () => {
    expect(
      detectDocumentKind(["Extrato de conta corrente", "Agência 0341", "Saldo anterior 1.000,00"]),
    ).toBe("account");
  });

  it("ignora acento e caixa", () => {
    expect(detectDocumentKind(["AGÊNCIA 12", "SALDO ANTERIOR 10,00"])).toBe("account");
    expect(detectDocumentKind(["Pagamento mínimo 50,00"])).toBe("card");
  });

  it("indeciso: sem palavras ou empate dá null", () => {
    expect(detectDocumentKind(["12/09 IFOOD 45,90"])).toBeNull();
    expect(detectDocumentKind(["Fatura", "Extrato"])).toBeNull();
  });

  it("só olha o cabeçalho: 'pagamento de fatura' no meio de um extrato não vira cartão", () => {
    const body = Array.from({ length: 30 }, () => "01/09 COMPRA 10,00");
    expect(detectDocumentKind(["Extrato", "Agência 1", ...body, "Fatura do cartão"])).toBe(
      "account",
    );
  });
});

describe("entriesPeriod", () => {
  it("vai da menor à maior data", () => {
    expect(
      entriesPeriod([{ date: "2026-11-23" }, { date: "2026-11-01" }, { date: "2026-11-10" }]),
    ).toEqual({ from: "2026-11-01", to: "2026-11-23" });
  });
  it("vazio dá null", () => {
    expect(entriesPeriod([])).toBeNull();
  });
});
