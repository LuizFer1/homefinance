import { describe, expect, it } from "vitest";
import { ACCOUNT_IDS } from "./accounts.fake";
import {
  HELP_CHIPS,
  HELP_STRUCTURE,
  HELP_SUGGESTIONS,
  HELP_TARGETS,
  HELP_TEXT_PT,
  HELP_TOPIC_LABELS_PT,
  HELP_TOPICS,
  type HelpLink,
} from "./content";
import { PHASE_3_IDS } from "./phase-3.fake";
import { plainText } from "./plain-text";

describe("conteúdo da ajuda", () => {
  it("todo botão Abrir … aponta para uma tela que o app sabe abrir", () => {
    for (const [id, text] of Object.entries(HELP_TEXT_PT)) {
      if (text.link === undefined) continue;
      expect(Object.hasOwn(HELP_TARGETS, text.link.target), id).toBe(true);
    }
  });

  it("todo id da estrutura tem texto, e nenhum texto está órfão", () => {
    const ids = HELP_STRUCTURE.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(HELP_TEXT_PT).sort()).toEqual([...ids].sort());
  });

  it("todo id de chip e de sugestão existe, e os chips apontam para temas reais", () => {
    const ids = new Set(HELP_STRUCTURE.map((entry) => entry.id));
    for (const chip of HELP_CHIPS) {
      expect(HELP_TOPICS).toContain(chip.topic);
    }
    expect(HELP_SUGGESTIONS.length).toBeGreaterThanOrEqual(2);
    expect(HELP_SUGGESTIONS.length).toBeLessThanOrEqual(3);
    for (const id of HELP_SUGGESTIONS) expect(ids.has(id), id).toBe(true);
  });

  it("há um chip por seção, na ordem delas e com o mesmo nome", () => {
    expect(HELP_CHIPS.map((chip) => chip.topic)).toEqual([...HELP_TOPICS]);
    for (const chip of HELP_CHIPS) expect(chip.label).toBe(HELP_TOPIC_LABELS_PT[chip.topic]);
  });

  /** Todo texto que a pessoa lê: pergunta, resposta, passos (com variantes) e botão de destino. */
  function allTexts(): { id: string; text: string }[] {
    return Object.entries(HELP_TEXT_PT).flatMap(([id, copy]) => {
      const steps = [...(copy.steps ?? []), ...Object.values(copy.variants ?? {}).flat()];
      const link: HelpLink[] = copy.link === undefined ? [] : [copy.link];
      return [
        copy.question,
        ...copy.answer,
        ...steps.flatMap((step) => [step.title, step.detail ?? ""]),
        ...link.map((item) => item.label),
      ].map((text) => ({ id, text }));
    });
  }

  it("nenhum texto tem < ou > literais (marcador de código vazando para a tela)", () => {
    for (const { id, text } of allTexts()) {
      expect(text, id).not.toMatch(/[<>]/);
    }
  });

  it("os negritos estão fechados e sobra texto sem asterisco depois de tirá-los", () => {
    for (const { id, text } of allTexts()) {
      expect(text.split("**").length % 2, id).toBe(1);
      expect(plainText(text), id).not.toContain("*");
    }
  });

  it("todo botão Abrir … tem destino conhecido e rótulo que começa com Abrir", () => {
    const targets = new Set([
      "inicio",
      "extrato",
      "dashboard",
      "reserves",
      "config",
      "category",
      "paymentMethod",
      "budget",
      "invoices",
      "hub",
    ]);
    const links = Object.entries(HELP_TEXT_PT).filter(([, copy]) => copy.link !== undefined);
    expect(links.length).toBeGreaterThan(10);
    for (const [id, copy] of links) {
      expect(targets.has(copy.link?.target ?? ""), id).toBe(true);
      expect(copy.link?.label, id).toMatch(/^Abrir /);
    }
  });

  it("o artigo do ícone antigo manda exportar antes de remover o atalho, nos dois sistemas", () => {
    const copy = HELP_TEXT_PT["start-app-icon"];
    expect(copy?.question).toBe("O ícone do app continua o antigo?");
    const steps = (list: readonly { title: string; detail?: string }[] = []) =>
      plainText(list.map((step) => `${step.title} ${step.detail ?? ""}`).join(" "));
    const answer = plainText((copy?.answer ?? []).join(" "));
    // Nunca afirma que remover é seguro: o aviso de perda de dados vem antes.
    expect(answer).toContain("remover o atalho pode apagar os dados");
    for (const platform of ["android", "iphone"] as const) {
      const text = steps(copy?.variants?.[platform]);
      expect(text, platform).toContain("Exportar uma cópia");
      expect(text.indexOf("Exportar uma cópia"), platform).toBeLessThan(text.indexOf("Remova"));
      expect(text, platform).toContain("Restaurar backup");
    }
    expect(steps(copy?.variants?.iphone)).toContain("apaga os dados do app");
    expect(steps(copy?.variants?.android)).toContain("algumas vezes");
  });

  it("o tema das abas descreve as quatro abas e onde abrem os Ajustes", () => {
    const text = plainText((HELP_TEXT_PT["start-tabs"]?.answer ?? []).join(" "));
    expect(text).toContain("Início mostra quanto vocês podem gastar");
    expect(text).not.toContain("saldo do mês");
    for (const tab of ["Extrato tem", "Planejar reúne", "Resumo mostra"])
      expect(text).toContain(tab);
    expect(text).toContain("Ajustes: toque na sua foto");
  });

  it("só o artigo do que mudou cita os lugares antigos", () => {
    const old =
      /aba (Início|Resumo|Reservas|Ajustes|Negócio)|Seus dados\b.*toque|Zona de risco|Exportar dados|Ajustar cartões|A confirmar|Próximas saídas|botão Lançamento|toque em Lançamento|Casa · Pessoal/i;
    for (const { id, text } of allTexts()) {
      if (id !== "start-moved") expect(plainText(text), id).not.toMatch(old);
    }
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
      "start-app-icon",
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

    const text = (id: string) => plainText((HELP_TEXT_PT[id]?.answer ?? []).join(" "));
    expect(text("accounts-create")).toContain("Criar conta comercial");
    expect(text("accounts-switch")).toContain("Trocar de conta");
    expect(text("accounts-separate")).toContain("nunca somam");
    expect(text("accounts-update-first")).toContain("todos os aparelhos e o hub");
  });

  it("os recursos da fase 8 citam os rótulos que o app mostra", () => {
    const all = (id: string) => {
      const text = HELP_TEXT_PT[id];
      const steps = (text?.steps ?? []).map((step) => `${step.title} ${step.detail ?? ""}`);
      return plainText([...(text?.answer ?? []), ...steps].join(" "));
    };
    expect(all("recurrence-adjust")).toContain("Ajustar repetição");
    expect(all("recurrence-adjust")).toContain("Reajustar");
    expect(all("recurrence-adjust")).toContain("Ajustar parcelas");
    expect(all("recurrence-adjust")).not.toContain("Reajustar por percentual");
    expect(all("recurrence-adjust")).not.toContain("Reajustar série");
    expect(all("recurrence-installments")).toContain("linha Parcelas");
    expect(all("cards-pay-invoice")).toContain("Marcar como paga");
    expect(all("cards-pay-invoice")).not.toContain("Pagar fatura");
    expect(all("budgets-set")).toContain("Salvar limite");
    expect(all("budgets-set")).toContain("Remover limite");
    expect(all("start-tabs")).toContain("Quem lançou");
    expect(all("cards-pay-invoice")).toContain("desfazer o pagamento");
    expect(all("reserves-move")).toContain("Lançar também como despesa");
    expect(all("reserves-move")).toContain("Virou despesa");
    expect(all("dashboard-pace")).toContain("mês anterior");
    expect(all("sync-pair")).toContain("QR code");
    expect(all("privacy-export")).toContain("Exportar uma cópia");
    expect(all("privacy-import")).toContain("Restaurar backup");
    expect(all("import-how")).toContain("alto do Extrato");
    expect(all("cards-migration")).toContain("Migrar cartões");
  });

  it("o tema da conta comercial explica bens, dívidas, capital, o bloco Negócio e que não são receita nem despesa", () => {
    const text = (id: string) => plainText((HELP_TEXT_PT[id]?.answer ?? []).join(" "));
    expect(text("accounts-assets")).toContain("Novo bem");
    expect(text("accounts-assets")).toContain("Investimento, Estoque ou Equipamento");
    expect(text("accounts-debts")).toContain("Nova dívida");
    expect(text("accounts-debts")).toContain("não pode ser maior");
    expect(text("accounts-capital")).toContain("O que o negócio tem");
    expect(text("accounts-capital")).toContain("O que deve");
    expect(text("accounts-capital")).toContain("Sobra (tem − deve)");
    // O painel do hub trocou Capital aplicado e Livre de dívidas por Sobra (tem − deve).
    expect(text("accounts-capital")).not.toContain("Livre de dívidas");
    expect(text("accounts-capital")).toContain("o mesmo número com o nome Sobra (tem − deve)");
    expect(text("accounts-debts")).toContain("Já quitada");
    expect(text("accounts-panel")).toContain("o que o negócio tem");
    expect(text("accounts-not-spending")).toContain("nunca entram em receitas, despesas");
  });
});
