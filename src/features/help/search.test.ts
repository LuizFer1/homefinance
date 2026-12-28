import { describe, expect, it } from "vitest";
import { ACCOUNT_IDS } from "./accounts.fake";
import { HELP_EMPTY_HINTS, HELP_SUGGESTIONS } from "./content";
import { buildHelpEntries, readMinutes, relatedEntries, searchHelp } from "./search";

const entries = buildHelpEntries();
const ids = (query: string) => searchHelp(entries, query).map((entry) => entry.id);

describe("searchHelp", () => {
  it("consulta vazia devolve tudo, na ordem do conteúdo", () => {
    expect(ids("  ")).toEqual(entries.map((entry) => entry.id));
  });

  it("ignora acento e caixa", () => {
    expect(ids("ORCAMENTO")).toEqual(ids("orçamento"));
    expect(ids("orçamento")).toContain("budgets-set");
  });

  it("acha pelo texto do corpo, não só pela pergunta", () => {
    // "dia útil" só aparece na resposta da recorrência.
    expect(ids("dia util")).toContain("recurrence-create");
    expect(ids("CPF")).toContain("import-password");
  });

  it("exige todas as palavras, em qualquer ordem", () => {
    expect(ids("retirar reserva")).toContain("reserves-move");
    expect(ids("retirar zzzxyz")).toEqual([]);
  });

  it("pergunta que casa no título vem antes da que casa só no corpo", () => {
    const inTitle = searchHelp(entries, "hub").map((entry) => entry.title.includes("HUB"));
    expect(inTitle).toContain(true);
    expect(inTitle).toContain(false);
    expect(inTitle).toEqual([...inTitle].sort((a, b) => Number(b) - Number(a)));
  });

  it("acha as respostas da Fase 3 pelo texto do corpo", () => {
    expect(ids("homefinance json")).toContain("privacy-export");
    expect(ids("restaurar itens previa")).toContain("privacy-import");
    expect(ids("restaurar arquivo json")).toContain("privacy-import");
    expect(ids("quatro degraus")).toContain("dashboard-heatmap");
    expect(ids("diferente do saldo do banco")).toContain("cards-home-bar");
    expect(ids("novo cartao de credito")).toContain("cards-register");
    expect(ids("reconhecido so pela cor")).toContain("cards-register");
    expect(ids("estimativa fechamento")).toContain("cards-invoices");
    expect(ids("exportar uma copia antes")).toContain("cards-migration");
    expect(ids("desfazer pagamento")).toContain("cards-pay-invoice");
    expect(ids("marcar como paga")).toContain("cards-pay-invoice");
    expect(ids("filtrar a lista")).toContain("start-tabs");
    expect(ids("mercado livre")).toContain("start-category-suggestion");
    expect(ids("uber trip")).toContain("start-apply-similar");
    expect(ids("formato desconhecido")).toContain("import-summary");
    expect(ids("ver resumo")).toContain("import-summary");
  });

  it("os nomes antigos levam ao artigo do que mudou de lugar", () => {
    for (const query of [
      "aba Reservas",
      "Orçamento",
      "Faturas",
      "Importar PDF",
      "Editar perfil",
      "tema",
      "aba Negócio",
      "Ajustes",
      "Próximas saídas",
    ]) {
      expect(ids(query), query).toContain("start-moved");
    }
    expect(ids("buscar em todos os meses")).toContain("start-search-all");
    expect(ids("de onde vem este valor")).toContain("start-available");
  });

  it("o artigo do que mudou de lugar vem depois dos que explicam o assunto", () => {
    for (const query of ["exportar", "importar", "reservas", "faturas"]) {
      expect(ids(query).at(-1), query).toBe("start-moved");
    }
    expect(ids("mudou de lugar")[0]).toBe("start-moved");
  });

  it("a palavra do assunto traz primeiro o artigo que o explica", () => {
    expect(ids("exportar")[0]).toBe("privacy-export");
    expect(ids("importar")[0]).toBe("import-how");
    expect(ids("apagar").slice(0, 4)).toContain("privacy-reset");
    expect(ids("perfil")).toContain("start-tabs");
    // O plural digitado acha a pergunta no singular.
    const bill = buildHelpEntries().find((entry) => entry.id === ids("faturas")[0]);
    expect(bill?.title).toContain("FATURA");
  });

  it("pula chave sem texto em vez de quebrar", () => {
    const partial = buildHelpEntries([{ id: "x", topic: "start" }], {});
    expect(partial).toEqual([]);
  });

  it("acha as respostas da conta comercial", () => {
    expect(ids("conta comercial")).toEqual(expect.arrayContaining([...ACCOUNT_IDS]));
    expect(ids("escolha criar conta comercial")).toEqual(["accounts-create"]);
    expect(ids("atualize hub aparelhos")).toContain("accounts-update-first");
    expect(ids("somam")).toContain("accounts-separate");
    expect(ids("bem equipamento")).toContain("accounts-assets");
    expect(ids("divida saldo quitada")).toContain("accounts-debts");
    expect(ids("capital aplicado")).toContain("accounts-capital");
    expect(ids("bloco negocio resumo")).toContain("accounts-panel");
    expect(ids("bens dividas receita despesa")).toContain("accounts-not-spending");
  });
});

describe("readMinutes", () => {
  const base = { id: "x", topic: "start", question: "q", haystack: "", title: "" } as const;
  const words = (n: number) => Array.from({ length: n }, () => "a").join(" ");

  it("palavras ÷ 200 para cima, no mínimo 1", () => {
    expect(readMinutes({ ...base, answer: [words(3)] })).toBe(1);
    expect(readMinutes({ ...base, answer: [words(200)] })).toBe(1);
    expect(readMinutes({ ...base, answer: [words(201)] })).toBe(2);
  });

  it("soma os passos e, com variantes, conta a maior", () => {
    const steps = [{ title: words(150) }];
    expect(readMinutes({ ...base, answer: [words(60)], steps })).toBe(2);
    const variants = { android: [{ title: words(10) }], iphone: [{ title: words(300) }] };
    expect(readMinutes({ ...base, answer: [words(10)], variants })).toBe(2);
  });

  it("os passos entram na busca", () => {
    expect(searchHelp(entries, "mesma rede wi-fi").map((e) => e.id)).toContain("sync-pair");
  });
});

describe("relatedEntries", () => {
  it("até 3 do mesmo tema, sem o próprio", () => {
    const entry = entries.find((e) => e.id === "privacy-hide");
    if (!entry) throw new Error("fixture");
    const related = relatedEntries(entries, entry);
    expect(related.length).toBe(3);
    expect(related.every((e) => e.topic === "privacy" && e.id !== entry.id)).toBe(true);
  });
});

describe("busca vazia e Talvez ajude", () => {
  it("cada termo da dica devolve ao menos um resultado", () => {
    for (const term of HELP_EMPTY_HINTS) {
      expect(searchHelp(entries, term).length, term).toBeGreaterThanOrEqual(1);
    }
  });

  it("tema de um artigo só completa até 3 com sugestões e outros temas", () => {
    const entry = entries.find((e) => e.id === "dashboard-heatmap");
    if (!entry) throw new Error("fixture");
    const related = relatedEntries(entries, entry, HELP_SUGGESTIONS);
    expect(related.length).toBe(3);
    expect(related.map((e) => e.id)).toContain(HELP_SUGGESTIONS[0]);
    expect(related.some((e) => e.id === entry.id)).toBe(false);
    expect(new Set(related.map((e) => e.id)).size).toBe(3);
  });
});
