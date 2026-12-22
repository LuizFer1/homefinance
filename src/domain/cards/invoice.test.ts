import { describe, expect, it } from "vitest";
import { DELETED_AT } from "../model/row.fake";
import { card, legacyCard, payment, purchase, world } from "./fixtures.fake";
import { cardInvoices, invoiceDates, invoiceMonthOf, invoiceToOpen, owedMinor } from "./invoice";

describe("invoiceMonthOf", () => {
  it("compra antes do fechamento fica na fatura que fecha no mês", () => {
    expect(invoiceMonthOf("2026-10-03", 5)).toBe("2026-10");
  });

  it("compra no dia do fechamento fica na fatura que fecha naquele dia", () => {
    expect(invoiceMonthOf("2026-10-05", 5)).toBe("2026-10");
  });

  it("compra depois do fechamento vai para a fatura do mês seguinte", () => {
    expect(invoiceMonthOf("2026-10-06", 5)).toBe("2026-11");
  });

  it("virada de ano: depois do fechamento de dezembro cai em janeiro do ano seguinte", () => {
    expect(invoiceMonthOf("2026-12-20", 10)).toBe("2027-01");
    expect(invoiceMonthOf("2026-12-10", 10)).toBe("2026-12");
    expect(invoiceMonthOf("2027-01-02", 10)).toBe("2027-01");
  });

  it("fechamento no 31 em mês curto vale o último dia", () => {
    // Fevereiro de 2027 tem 28 dias: o dia 28 já é o fechamento.
    expect(invoiceMonthOf("2027-02-28", 31)).toBe("2027-02");
    expect(invoiceMonthOf("2027-03-01", 31)).toBe("2027-03");
    // Ano bissexto: o dia 29 fecha, e o 28 ainda é antes.
    expect(invoiceMonthOf("2028-02-28", 31)).toBe("2028-02");
    expect(invoiceMonthOf("2028-02-29", 31)).toBe("2028-02");
    expect(invoiceMonthOf("2028-03-01", 31)).toBe("2028-03");
  });

  it("fechamento no 30 em fevereiro também usa o último dia", () => {
    expect(invoiceMonthOf("2027-02-28", 30)).toBe("2027-02");
  });
});

describe("invoiceDates", () => {
  it("vencimento depois do fechamento fica no mesmo mês", () => {
    expect(invoiceDates("2026-10", 5, 12)).toEqual({ closesOn: "2026-10-05", dueOn: "2026-10-12" });
  });

  it("vencimento menor que o fechamento cai no mês seguinte", () => {
    expect(invoiceDates("2026-10", 25, 5)).toEqual({ closesOn: "2026-10-25", dueOn: "2026-11-05" });
  });

  it("vencimento no mesmo dia do fechamento também vai para o mês seguinte", () => {
    expect(invoiceDates("2026-10", 10, 10)).toEqual({
      closesOn: "2026-10-10",
      dueOn: "2026-11-10",
    });
  });

  it("virada de ano: fatura de dezembro vence em janeiro", () => {
    expect(invoiceDates("2026-12", 25, 5)).toEqual({ closesOn: "2026-12-25", dueOn: "2027-01-05" });
  });

  it("mês curto limita fechamento e vencimento ao último dia", () => {
    expect(invoiceDates("2027-02", 31, 30)).toEqual({
      closesOn: "2027-02-28",
      dueOn: "2027-03-30",
    });
    expect(invoiceDates("2027-01", 20, 31)).toEqual({
      closesOn: "2027-01-20",
      dueOn: "2027-01-31",
    });
    // Vencimento 30 num mês de 30 dias, e 31 num mês de 30 dias.
    expect(invoiceDates("2026-04", 10, 31)).toEqual({
      closesOn: "2026-04-10",
      dueOn: "2026-04-30",
    });
  });
});

describe("cardInvoices", () => {
  const nu = card("nu", { closingDay: 5, dueDay: 12 });

  it("separa a fatura aberta das anteriores", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("a", "nu", "2026-09-20", 10_000),
        purchase("b", "nu", "2026-10-02", 2_500),
        purchase("c", "nu", "2026-10-06", 4_000),
      ],
    });

    const invoices = cardInvoices(state, nu, "2026-10-10");

    // Hoje (dia 10, depois do fechamento do dia 5) está na fatura que fecha em novembro.
    expect(invoices.map((i) => [i.month, i.status, i.totalMinor])).toEqual([
      ["2026-11", "open", 4_000],
      ["2026-10", "closed", 12_500],
    ]);
    expect(invoices[0]).toMatchObject({ closesOn: "2026-11-05", dueOn: "2026-11-12" });
  });

  it("antes do fechamento a fatura aberta é a que fecha neste mês", () => {
    const state = world({ methods: [nu], transactions: [purchase("a", "nu", "2026-10-02")] });

    const [open] = cardInvoices(state, nu, "2026-10-04");

    expect(open).toMatchObject({ month: "2026-10", status: "open", totalMinor: 1_000 });
  });

  it("no próprio dia do fechamento a fatura ainda está aberta", () => {
    const [open] = cardInvoices(world({ methods: [nu] }), nu, "2026-10-05");
    expect(open).toMatchObject({ month: "2026-10", status: "open" });
  });

  it("a fatura aberta aparece mesmo sem compra", () => {
    const invoices = cardInvoices(world({ methods: [nu] }), nu, "2026-10-10");
    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({ status: "open", totalMinor: 0, items: [] });
  });

  it("só soma o que é do cartão e conta nos totais", () => {
    const state = world({
      methods: [nu, card("outro")],
      transactions: [
        purchase("a", "nu", "2026-10-02", 1_000),
        purchase("outro", "outro", "2026-10-02", 9_000),
        purchase("transf", "nu", "2026-10-02", 7_000, { reportState: "transfer" }),
        purchase("oculta", "nu", "2026-10-02", 6_000, { reportState: "hidden" }),
        purchase("apagada", "nu", "2026-10-02", 5_000, { deletedAt: DELETED_AT }),
        purchase("sem", null, "2026-10-02", 4_000),
      ],
    });

    const [open] = cardInvoices(state, nu, "2026-10-04");

    expect(open?.items.map((i) => i.id)).toEqual(["a"]);
    expect(open?.totalMinor).toBe(1_000);
  });

  it("estorno no cartão abate a fatura", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("a", "nu", "2026-10-02", 10_000),
        purchase("estorno", "nu", "2026-10-03", 2_500, { kind: "income" }),
      ],
    });

    const [open] = cardInvoices(state, nu, "2026-10-04");

    expect(open?.totalMinor).toBe(7_500);
  });

  it("virada de ano: compra de dezembro depois do fechamento entra na fatura de janeiro", () => {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-12-28", 3_000), purchase("b", "nu", "2027-01-03")],
    });

    const invoices = cardInvoices(state, nu, "2027-01-04");

    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({ month: "2027-01", totalMinor: 4_000 });
    expect(invoices[0]?.dueOn).toBe("2027-01-12");
  });

  it("lista os lançamentos do mais recente para o mais antigo", () => {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-10-01"), purchase("b", "nu", "2026-10-03")],
    });

    const [open] = cardInvoices(state, nu, "2026-10-04");

    expect(open?.items.map((i) => i.id)).toEqual(["b", "a"]);
  });

  it("status: aberta, fechada, vencida e paga", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("set", "nu", "2026-09-02", 1_000),
        purchase("out", "nu", "2026-10-02", 2_000),
        purchase("nov", "nu", "2026-11-02", 3_000),
        purchase("dez", "nu", "2026-11-20", 4_000),
      ],
      payments: [payment("p", "nu", "2026-10")],
    });

    const invoices = cardInvoices(state, nu, "2026-11-20");

    // Set venceu dia 12/09 sem pagamento; out está paga; nov fechou dia 5 e vence
    // dia 12 de nov (já passou, sem pagamento); a de dez ainda recebe compras.
    expect(invoices.map((i) => [i.month, i.status])).toEqual([
      ["2026-12", "open"],
      ["2026-11", "overdue"],
      ["2026-10", "paid"],
      ["2026-09", "overdue"],
    ]);
  });

  it("fechada e ainda no prazo continua fechada; no dia do vencimento ainda não venceu", () => {
    const state = world({ methods: [nu], transactions: [purchase("a", "nu", "2026-10-02")] });
    expect(cardInvoices(state, nu, "2026-10-06")[1]).toMatchObject({ status: "closed" });
    expect(cardInvoices(state, nu, "2026-10-12")[1]).toMatchObject({ status: "closed" });
    expect(cardInvoices(state, nu, "2026-10-13")[1]).toMatchObject({ status: "overdue" });
  });

  it("fatura só de estorno (total <= 0) não vence", () => {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-10-02", 500, { kind: "income" })],
    });
    const fatura = cardInvoices(state, nu, "2026-10-20")[1];
    expect(fatura?.totalMinor).toBe(-500);
    expect(fatura?.status).toBe("closed");
  });

  it("o pagamento vence qualquer outro status, inclusive da fatura aberta", () => {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-10-02")],
      payments: [payment("p", "nu", "2026-10")],
    });
    expect(cardInvoices(state, nu, "2026-10-04")[0]).toMatchObject({
      month: "2026-10",
      status: "paid",
    });
  });

  it("pagamento apagado volta a fechada ou vencida", () => {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-10-02")],
      payments: [payment("p", "nu", "2026-10", { deletedAt: DELETED_AT })],
    });
    expect(cardInvoices(state, nu, "2026-10-08")[1]).toMatchObject({ status: "closed" });
    expect(cardInvoices(state, nu, "2026-10-20")[1]).toMatchObject({ status: "overdue" });
  });

  it("pagamento do mesmo mês em outro cartão não conta", () => {
    const state = world({
      methods: [nu, card("outro")],
      transactions: [purchase("a", "nu", "2026-10-02")],
      payments: [payment("p", "outro", "2026-10")],
    });
    expect(cardInvoices(state, nu, "2026-10-20")[1]).toMatchObject({ status: "overdue" });
  });

  it("duplicata da chave: a viva vale mesmo com uma apagada mais nova (regra R)", () => {
    const viva = payment("A", "nu", "2026-10", {
      updatedAt: "1754568000000-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
    });
    const apagadaNova = payment("B", "nu", "2026-10", {
      updatedAt: "1754568000009-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
      deletedAt: "1754568000009-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
    });
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-10-02")],
      payments: [viva, apagadaNova],
    });
    // Só linhas vivas contam como pagamento; a viva A segue valendo.
    expect(cardInvoices(state, nu, "2026-10-20")[1]).toMatchObject({ status: "paid" });
  });

  it("devolve o pagamento vivo na fatura paga", () => {
    const state = world({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-10-02")],
      payments: [payment("p", "nu", "2026-10", { paidOn: "2026-10-10", amountMinor: 900 })],
    });
    expect(cardInvoices(state, nu, "2026-10-20")[1]?.payment).toMatchObject({
      paidOn: "2026-10-10",
      amountMinor: 900,
    });
    expect(cardInvoices(state, nu, "2026-10-20")[0]?.payment).toBeNull();
  });

  it("cartão por completar não tem fatura", () => {
    const old = legacyCard("velho");
    const state = world({ methods: [old], transactions: [purchase("a", "velho", "2026-10-02")] });
    expect(cardInvoices(state, old, "2026-10-04")).toEqual([]);
  });

  it("dia inválido vindo de outra versão degrada para cartão por completar", () => {
    const strange = card("estranho", { closingDay: 45 });
    expect(cardInvoices(world({ methods: [strange] }), strange, "2026-10-04")).toEqual([]);
  });
});

describe("owedMinor", () => {
  const c = card("C", { closingDay: 15, dueDay: 23 });
  const falta = (
    today: string,
    payments = [payment("p", "C", "2026-12", { amountMinor: 700 })],
  ) => {
    const state = world({
      methods: [c],
      transactions: [purchase("a", "C", "2026-12-10", 1_000)],
      payments,
    });
    const invoice = cardInvoices(state, c, today).find((item) => item.month === "2026-12");
    return invoice === undefined ? undefined : owedMinor(invoice, today);
  };

  it("o resto de uma fatura com pagamento vale até o dia do vencimento", () => {
    expect(falta("2026-12-22")).toBe(300);
    expect(falta("2026-12-23")).toBe(300);
    expect(falta("2026-12-24")).toBe(0);
  });

  it("sem pagamento, o vencimento não muda nada", () => {
    expect(falta("2026-12-24", [])).toBe(1_000);
  });
});

describe("invoiceToOpen", () => {
  const c = card("C", { closingDay: 15, dueDay: 23 });
  const today = "2026-12-21";
  const abre = (parts: Omit<Parameters<typeof world>[0], "methods">, day = today) =>
    invoiceToOpen(cardInvoices(world({ methods: [c], ...parts }), c, day), 15, day)?.month;

  it("a fechada a vencer vem antes da aberta", () => {
    const transactions = [purchase("a", "C", "2026-12-10"), purchase("b", "C", "2026-12-18")];
    expect(abre({ transactions })).toBe("2026-12");
    // Paga, a vez é da aberta.
    expect(abre({ transactions, payments: [payment("p", "C", "2026-12")] })).toBe("2027-01");
    // No dia do vencimento ainda é ela; no seguinte, não.
    expect(abre({ transactions }, "2026-12-23")).toBe("2026-12");
    expect(abre({ transactions }, "2026-12-24")).toBe("2027-01");
  });

  it("paga com compra depois do pagamento abre nela enquanto falta algo", () => {
    const transactions = [
      purchase("a", "C", "2026-12-10"),
      purchase("n", "C", "2026-12-15"),
      purchase("b", "C", "2026-12-18"),
    ];
    const pago = (amountMinor: number) => [
      payment("p", "C", "2026-12", { amountMinor, paidOn: "2026-12-14" }),
    ];
    expect(abre({ transactions, payments: pago(1_000) })).toBe("2026-12");
    expect(abre({ transactions, payments: pago(2_000) })).toBe("2027-01");
    expect(abre({ transactions, payments: pago(1_000) }, "2026-12-24")).toBe("2027-01");
  });

  it("parcela futura não abre a última fatura", () => {
    const transactions = ["2026-12-20", "2027-01-20", "2027-02-20"].map((on, k) =>
      purchase(`p${k}`, "C", on),
    );
    expect(abre({ transactions })).toBe("2027-01");
  });

  it("sem nada a pagar abre a do ciclo de hoje, mesmo com faturas futuras", () => {
    expect(abre({})).toBe("2027-01");
    expect(abre({ transactions: [purchase("f", "C", "2027-02-20")] })).toBe("2027-01");
  });

  it("fatura que o estorno zerou não conta como a pagar", () => {
    const transactions = [
      purchase("a", "C", "2026-12-10"),
      purchase("e", "C", "2026-12-11", 1_000, { kind: "income" }),
      purchase("b", "C", "2026-12-18"),
    ];
    expect(abre({ transactions })).toBe("2027-01");
  });
});
