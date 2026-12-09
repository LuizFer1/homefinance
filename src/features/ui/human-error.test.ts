import { describe, expect, it } from "vitest";
import { humanError, knownError, stripUrls } from "./human-error";

function named(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

describe("humanError", () => {
  it.each([
    [
      "IndexedDB ausente",
      named("MissingAPIError", "IndexedDB API missing. Please visit https://tinyurl.com/y2uuvskb"),
      /aba privada/,
    ],
    ["IndexedDB ausente já como texto", "MissingAPIError IndexedDB API missing", /aba privada/],
    ["cota cheia", named("QuotaExceededError", "The quota has been exceeded."), /espaço/],
    [
      "PDF inválido",
      named("InvalidPDFException", "Invalid PDF structure."),
      /não parece ser um PDF/,
    ],
    ["PDF com senha", named("PasswordException", "No password given"), /tem senha/],
    ["bloqueio", named("SecurityError", "The operation is insecure."), /bloqueou/],
    ["permissão", named("NotAllowedError", "denied"), /bloqueou/],
    ["rede", new TypeError("Failed to fetch"), /conectar/],
  ])("%s vira texto em português", (_label, cause, expected) => {
    const text = humanError(cause);

    expect(text).toMatch(expected);
    expect(text).not.toMatch(/https?:|tinyurl|API missing|Invalid PDF/i);
  });

  it("erro desconhecido cai no texto padrão, sem a mensagem crua", () => {
    const text = humanError(new Error("e.slice is not a function"));

    expect(text).toMatch(/Algo deu errado/);
    expect(text).not.toContain("slice");
  });

  it("usa o texto do contexto no lugar do padrão, só para o desconhecido", () => {
    expect(humanError(new Error("boom"), "Não foi possível ler o PDF.")).toBe(
      "Não foi possível ler o PDF.",
    );
    expect(humanError(named("InvalidPDFException", "x"), "outro")).not.toBe("outro");
  });

  it("aceita qualquer valor lançado", () => {
    expect(humanError(undefined)).toMatch(/Algo deu errado/);
    expect(humanError({ name: "QuotaExceededError" })).toMatch(/espaço/);
  });
});

describe("knownError", () => {
  it("devolve null para o que não reconhece", () => {
    expect(knownError(new Error("Os dados mudaram em outra aba."))).toBeNull();
  });
});

describe("stripUrls", () => {
  it("troca endereços por um aviso e mantém o resto", () => {
    expect(
      stripUrls("MissingAPIError IndexedDB API missing. Please visit https://tinyurl.com/y2uuvskb"),
    ).toBe("MissingAPIError IndexedDB API missing. Please visit [endereço omitido]");
  });
});
