import { describe, expect, it } from "vitest";
import { ACCOUNT_IDS } from "./accounts.fake";
import {
  HELP_CHIPS,
  HELP_STRUCTURE,
  HELP_SUGGESTIONS,
  HELP_TEXT_PT,
  HELP_TOPIC_LABELS_PT,
  HELP_TOPICS,
} from "./content";
import { PHASE_3_IDS } from "./phase-3.fake";

describe("conteúdo da ajuda", () => {
  it("todo id da estrutura tem texto, e nenhum texto está órfão", () => {
    const ids = HELP_STRUCTURE.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(HELP_TEXT_PT).sort()).toEqual([...ids].sort());
  });

  it("todo id de chip e de sugestão existe, e os chips apontam para temas reais", () => {
    const ids = new Set(HELP_STRUCTURE.map((entry) => entry.id));
    for (const chip of HELP_CHIPS) {
      expect(HELP_TOPICS).toContain(chip.topic);
      for (const id of chip.ids ?? []) expect(ids.has(id), id).toBe(true);
    }
    expect(HELP_SUGGESTIONS.length).toBeGreaterThanOrEqual(2);
    expect(HELP_SUGGESTIONS.length).toBeLessThanOrEqual(3);
    for (const id of HELP_SUGGESTIONS) expect(ids.has(id), id).toBe(true);
  });

  it("Backup aponta para exportar e importar", () => {
    const backup = HELP_CHIPS.find((chip) => chip.label === "Backup");
    expect(backup?.ids).toEqual(["privacy-export", "privacy-import"]);
  });

  it("steps só existem onde declarado: os artigos que são passo a passo", () => {
    const withSteps = Object.entries(HELP_TEXT_PT)
      .filter(([, text]) => text.steps !== undefined || text.variants !== undefined)
      .map(([id]) => id);
    expect(withSteps.sort()).toEqual([
      "accounts-pro-labore",
      "cards-pay-invoice",
      "import-how",
      "recurrence-adjust",
      "recurrence-installments",
      "reserves-move",
      "sync-pair",
    ]);
  });

  it("todo tema tem ao menos uma pergunta", () => {
    for (const topic of HELP_TOPICS) {
      expect(HELP_STRUCTURE.some((entry) => entry.topic === topic)).toBe(true);
    }
  });

  it("as perguntas da Fase 3 existem, cada uma no tema certo", () => {
    const topicOf = new Map(HELP_STRUCTURE.map((entry) => [entry.id, entry.topic]));
    expect(PHASE_3_IDS.map((id) => topicOf.get(id))).toEqual([
      "privacy",
      "privacy",
      "dashboard",
      "cards",
      "cards",
      "cards",
      "cards",
      "cards",
      "start",
      "start",
      "import",
    ]);
  });

  it("o tema da conta comercial cobre o que é, como criar, como trocar, o isolamento e a atualização", () => {
    expect(HELP_TOPIC_LABELS_PT.accounts).toBe("Conta comercial");
    const entries = HELP_STRUCTURE.filter((entry) => entry.topic === "accounts");
    expect(entries.map((entry) => entry.id)).toEqual([...ACCOUNT_IDS]);

    const text = (id: string) => (HELP_TEXT_PT[id]?.answer ?? []).join(" ");
    expect(text("accounts-create")).toContain("Criar conta comercial");
    expect(text("accounts-switch")).toContain("Trocar de conta");
    expect(text("accounts-separate")).toContain("nunca somam");
    expect(text("accounts-update-first")).toContain("todos os aparelhos e o hub");
  });

  it("os recursos da fase 8 citam os rótulos que o app mostra", () => {
    const all = (id: string) => {
      const text = HELP_TEXT_PT[id];
      const steps = (text?.steps ?? []).map((step) => `${step.title} ${step.detail ?? ""}`);
      return [...(text?.answer ?? []), ...steps].join(" ");
    };
    expect(all("recurrence-adjust")).toContain("Ajustar recorrência");
    expect(all("recurrence-adjust")).toContain("Reajustar por percentual");
    expect(all("recurrence-adjust")).not.toContain("Reajustar série");
    expect(all("recurrence-installments")).toContain("passo Pagamento");
    expect(all("cards-pay-invoice")).toContain("Pagar fatura");
    expect(all("cards-pay-invoice")).toContain("desfazer o pagamento");
    expect(all("reserves-move")).toContain("Lançar também como despesa");
    expect(all("reserves-move")).toContain("Virou despesa");
    expect(all("dashboard-pace")).toContain("mês anterior");
    expect(all("sync-pair")).toContain("QR code");
    expect(all("privacy-export")).toContain("Exportar dados");
    expect(all("privacy-import")).toContain("Importar backup");
    expect(all("import-how")).toContain("Seus dados");
  });

  it("o tema da conta comercial explica bens, dívidas, capital, o bloco Negócio e que não são receita nem despesa", () => {
    const text = (id: string) => (HELP_TEXT_PT[id]?.answer ?? []).join(" ");
    expect(text("accounts-assets")).toContain("Novo bem");
    expect(text("accounts-assets")).toContain("Investimento, Estoque ou Equipamento");
    expect(text("accounts-debts")).toContain("Nova dívida");
    expect(text("accounts-debts")).toContain("não pode ser maior");
    expect(text("accounts-capital")).toContain("capital em estoque");
    expect(text("accounts-capital")).toContain("dívidas totais");
    expect(text("accounts-capital")).toContain("Livre de dívidas");
    expect(text("accounts-panel")).toContain("capital total aplicado");
    expect(text("accounts-not-spending")).toContain("nunca entram em receitas, despesas");
  });
});
