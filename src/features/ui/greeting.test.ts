import { describe, expect, it } from "vitest";
import { greetingParts } from "./greeting";

/** "Período, nome" como o cabeçalho junta as duas partes. */
function saudacao(hour: number, name?: string): string {
  const { period, name: person } = greetingParts(hour, name);
  return person === null ? period : `${period}, ${person}`;
}

describe("greetingParts", () => {
  it("cobre os quatro períodos do dia", () => {
    expect(saudacao(3)).toBe("Boa madrugada");
    expect(saudacao(9)).toBe("Bom dia");
    expect(saudacao(15)).toBe("Boa tarde");
    expect(saudacao(21)).toBe("Boa noite");
  });

  it("trata as bordas de cada período", () => {
    expect(saudacao(0)).toBe("Boa madrugada");
    expect(saudacao(5)).toBe("Boa madrugada");
    expect(saudacao(6)).toBe("Bom dia");
    expect(saudacao(11)).toBe("Bom dia");
    expect(saudacao(12)).toBe("Boa tarde");
    expect(saudacao(17)).toBe("Boa tarde");
    expect(saudacao(18)).toBe("Boa noite");
    expect(saudacao(23)).toBe("Boa noite");
  });

  it("cai num neutro para hora impossível", () => {
    // A hora vem de fora. Um valor fora de faixa não pode produzir saudação
    // errada nem quebrar o cabeçalho inteiro.
    expect(saudacao(-1)).toBe("Olá");
    expect(saudacao(24)).toBe("Olá");
    expect(saudacao(Number.NaN)).toBe("Olá");
  });

  it("acrescenta o nome quando ele existe", () => {
    expect(saudacao(9, "Luiz")).toBe("Bom dia, Luiz");
    expect(saudacao(20, "Luiz")).toBe("Boa noite, Luiz");
  });

  it("continua sem nome quando ele não foi passado", () => {
    // Aparelho sem perfil local é estado legítimo: enquanto o wizard não
    // conclui, o cabeçalho já precisa renderizar.
    expect(saudacao(9)).toBe("Bom dia");
  });

  it("ignora nome vazio ou só com espaços", () => {
    expect(saudacao(9, "")).toBe("Bom dia");
    expect(saudacao(9, "   ")).toBe("Bom dia");
  });

  it("apara espaços do nome", () => {
    expect(saudacao(9, "  Luiz  ")).toBe("Bom dia, Luiz");
  });

  it("separa o periodo do nome para o cabecalho quebrar a linha", () => {
    expect(greetingParts(15, "  Luiz Fernando ")).toEqual({
      period: "Boa tarde",
      name: "Luiz Fernando",
    });
    expect(greetingParts(15)).toEqual({ period: "Boa tarde", name: null });
    expect(greetingParts(15, "   ")).toEqual({ period: "Boa tarde", name: null });
  });
});
