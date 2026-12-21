import { describe, expect, it } from "vitest";
import { category } from "../model/books.fake";
import { stateOf, tx } from "../reserves/fixtures.fake";
import { findSimilar, similarityKey } from "./similar";

const FOOD = "cat-alimentacao";
const TRANSPORT = "cat-transporte";

const state = stateOf({
  transactions: [
    tx("src", "expense", 1_000, "2026-09-01", FOOD, { description: "Uber Trip" }),
    tx("caixa", "expense", 1_000, "2026-08-01", null, { description: "UBER TRIP" }),
    tx("acento", "expense", 1_000, "2026-08-05", TRANSPORT, { description: "Úber  Trip!" }),
    tx("loja", "expense", 1_000, "2026-08-09", null, { description: "uber trip 1234" }),
    tx("outra", "expense", 1_000, "2026-08-03", null, { description: "Uber Eats" }),
    tx("receita", "income", 1_000, "2026-08-04", null, { description: "Uber Trip" }),
    tx("ja", "expense", 1_000, "2026-08-06", FOOD, { description: "Uber Trip" }),
    tx("numeros", "expense", 1_000, "2026-08-07", null, { description: "12345" }),
  ],
});

const base = {
  sourceId: "src",
  description: "Uber Trip",
  kind: "expense",
  categoryId: FOOD,
} as const;

describe("findSimilar", () => {
  it("casa a mesma loja escrita com caixa, acento, pontuação e número de loja", () => {
    const ids = findSimilar(state, base).map((row) => row.id);
    expect(ids).toEqual(["loja", "acento", "caixa"]);
  });

  it("não inclui o próprio, outro tipo, outra loja nem quem já está na categoria", () => {
    const ids = findSimilar(state, base).map((row) => row.id);
    for (const out of ["src", "receita", "outra", "ja"]) expect(ids).not.toContain(out);
  });

  it("deixa de fora a linha cuja descrição é o nome de uma categoria viva", () => {
    const withName = {
      ...stateOf({
        transactions: [
          tx("src", "expense", 1_000, "2026-09-01", FOOD, { description: "Casa Lar Centro" }),
          tx("nome", "expense", 1_000, "2026-08-01", null, { description: "Casa Lar" }),
          tx("loja", "expense", 1_000, "2026-08-02", null, { description: "Casa Lar Sul" }),
        ],
      }),
      categories: { M: category("M", { name: "Casa & Lar" }) },
    };
    const query = { ...base, description: "Casa Lar Centro" };
    expect(findSimilar(withName, query).map((row) => row.id)).toEqual(["loja"]);
  });

  it("ignora lançamentos apagados", () => {
    const deleted = stateOf({
      transactions: [tx("x", "expense", 1, "2026-08-01", null, { description: "Uber Trip" })],
    });
    const row = deleted.transactions.x;
    if (row === undefined) throw new Error("fixture");
    deleted.transactions.x = { ...row, deletedAt: "2026-08-02T00:00:00.000Z-0000-X" };
    expect(findSimilar(deleted, base)).toEqual([]);
  });

  it("descrição só de números não casa com nada", () => {
    expect(findSimilar(state, { ...base, description: "12345" })).toEqual([]);
  });

  it("casa pelas duas primeiras palavras: 'Uber viagem centro' e 'Uber viagem casa' são a mesma loja", () => {
    const viagens = stateOf({
      transactions: [
        tx("src", "expense", 1_000, "2026-09-01", FOOD, { description: "Uber viagem centro" }),
        tx("casa", "expense", 1_000, "2026-08-01", null, { description: "Uber viagem casa" }),
        tx("aeroporto", "expense", 1_000, "2026-08-02", null, {
          description: "UBER VIAGEM 77 aeroporto",
        }),
      ],
    });
    const ids = findSimilar(viagens, {
      ...base,
      description: "Uber viagem centro",
    }).map((row) => row.id);

    expect(ids).toEqual(["aeroporto", "casa"]);
  });

  it("'Uber Eats' e 'Uber viagem' não casam: só a primeira palavra igual não basta", () => {
    const outras = stateOf({
      transactions: [
        tx("src", "expense", 1_000, "2026-09-01", FOOD, { description: "Uber viagem" }),
        tx("eats", "expense", 1_000, "2026-08-01", null, { description: "Uber Eats" }),
        tx("so", "expense", 1_000, "2026-08-02", null, { description: "Uber" }),
      ],
    });

    expect(findSimilar(outras, { ...base, description: "Uber viagem" })).toEqual([]);
  });

  it("descrição de uma palavra casa só com outra de uma palavra igual", () => {
    const uma = stateOf({
      transactions: [
        tx("src", "expense", 1_000, "2026-09-01", FOOD, { description: "Netflix" }),
        tx("igual", "expense", 1_000, "2026-08-01", null, { description: "NETFLIX 12" }),
        tx("mais", "expense", 1_000, "2026-08-02", null, { description: "Netflix família" }),
      ],
    });

    expect(findSimilar(uma, { ...base, description: "Netflix" }).map((row) => row.id)).toEqual([
      "igual",
    ]);
  });
});

describe("similarityKey", () => {
  it("normaliza acento, caixa, pontuação e número e guarda no máximo duas palavras", () => {
    expect(similarityKey("Úber  viagem, centro 123")).toBe("UBER VIAGEM");
    expect(similarityKey("Padaria Pão Quente 12")).toBe("PADARIA PAO");
    expect(similarityKey("Netflix")).toBe("NETFLIX");
    expect(similarityKey("12345")).toBe("");
  });
});
