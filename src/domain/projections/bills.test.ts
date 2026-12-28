import { describe, expect, it } from "vitest";
import { card, legacyCard, payment, purchase, series, world } from "../cards/fixtures.fake";
import { occurrenceKey } from "../recurrence/schedule";
import { type Bill, cardBill, isOutgoing, upcomingBills } from "./bills";
import { listTransactions } from "./selectors";

const TODAY = "2026-12-27";
const nu = card("nu", { closingDay: 28, dueDay: 5 });

const label = (bill: Bill) =>
  `${bill.kind}:${bill.kind === "invoice" ? bill.invoice.cardId : bill.kind === "entry" ? bill.item.id : bill.item.recurrenceId}:${bill.date}`;

function billsOf(parts: Parameters<typeof world>[0], days?: number) {
  const state = world(parts);
  return upcomingBills(state, listTransactions(state), TODAY, days).map(label);
}

describe("upcomingBills", () => {
  it("junta tudo por data; no empate, fatura, lançamento e repetição", () => {
    expect(
      billsOf({
        methods: [nu],
        transactions: [
          purchase("mercado", "nu", "2026-12-10"),
          purchase("seguro", null, "2027-01-05"),
          purchase("antes", null, "2026-12-30"),
          purchase("hoje", null, TODAY),
        ],
        recurrences: [series("luz", null, { scheduleN: 5, startOn: "2027-01-05" })],
      }),
    ).toEqual([
      "entry:antes:2026-12-30",
      "invoice:nu:2027-01-05",
      "entry:seguro:2027-01-05",
      "series:luz:2027-01-05",
    ]);
  });

  it("a janela corta a repetição projetada, não o lançamento gravado", () => {
    // 10/02 está a 45 dias.
    expect(
      billsOf({
        transactions: [purchase("ipva", null, "2027-02-10")],
        recurrences: [series("anuidade", null, { startOn: "2027-02-10", frequency: "annual" })],
      }),
    ).toEqual(["entry:ipva:2027-02-10"]);
  });

  it("o 30º dia ainda entra e o 31º não", () => {
    const at = (startOn: string) =>
      billsOf({
        recurrences: [
          series("s", null, { startOn, scheduleN: Number(startOn.slice(8)), frequency: "annual" }),
        ],
      });
    expect(at("2027-01-26")).toEqual(["series:s:2027-01-26"]);
    expect(at("2027-01-27")).toEqual([]);
  });

  it("a ocorrência já gravada não se repete na projeção", () => {
    expect(
      billsOf({
        transactions: [
          purchase("gravada", null, "2027-01-10", 5_000, {
            recurrenceId: "s",
            occurrenceKey: occurrenceKey("s", "2027-01"),
          }),
        ],
        recurrences: [series("s", null, { startOn: "2027-01-10" })],
      }),
    ).toEqual(["entry:gravada:2027-01-10"]);
  });

  it("fatura paga fica fora", () => {
    const transactions = [purchase("mercado", "nu", "2026-12-10")];
    expect(billsOf({ methods: [nu], transactions })).toHaveLength(1);
    expect(
      billsOf({ methods: [nu], transactions, payments: [payment("p", "nu", "2026-12")] }),
    ).toEqual([]);
  });
});

describe("isOutgoing", () => {
  it("o que não conta nos totais não é saída", () => {
    const state = world({
      transactions: [
        purchase("a", null, "2026-12-28", 1_000, { reportState: "transfer" }),
        purchase("b", null, "2026-12-29", 1_000, { reportState: "hidden" }),
        purchase("c", null, "2026-12-30"),
      ],
    });
    expect(upcomingBills(state, listTransactions(state), TODAY).map(isOutgoing)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("só receita não é saída", () => {
    const state = world({
      methods: [nu],
      transactions: [
        purchase("a", "nu", "2026-12-10"),
        purchase("b", null, "2026-12-29"),
        purchase("c", null, "2026-12-30", 1_000, { kind: "income" }),
      ],
      recurrences: [
        series("salario", null, { kind: "income", scheduleN: 6, startOn: "2027-01-06" }),
        series("luz", null, { scheduleN: 7, startOn: "2027-01-07" }),
      ],
    });
    expect(upcomingBills(state, listTransactions(state), TODAY).map(isOutgoing)).toEqual([
      true,
      false,
      true,
      false,
      true,
    ]);
  });
});

describe("cardBill", () => {
  // Fecha dia 5, vence dia 12.
  const old = card("old");
  const bill = (parts: Parameters<typeof world>[0]) =>
    cardBill(world({ methods: [old], ...parts }), old, TODAY);

  const october = purchase("o", "old", "2026-09-20", 10_000);
  const november = purchase("n", "old", "2026-10-20", 20_000);
  const december = purchase("d", "old", "2026-11-20", 30_000);
  const january = purchase("j", "old", "2026-12-20", 7_000);

  it("quem nunca marcou vê a próxima, sem conta de vencidas", () => {
    expect(bill({ transactions: [october, november, december, january] })).toMatchObject({
      invoice: { month: "2027-01" },
      status: "open",
      amountMinor: 7_000,
      otherOverdue: 0,
    });
    // Sem próxima, o ciclo atual, e não uma "Vencida" que ficaria ali para sempre.
    expect(bill({ transactions: [october, november, december] })).toMatchObject({
      invoice: { month: "2027-01" },
      status: "open",
      amountMinor: 0,
      otherOverdue: 0,
    });
  });

  it("só com compra futura no ciclo a próxima vem na frente da vencida, como na lista", () => {
    const parts = {
      transactions: [october, november, purchase("f", "old", "2026-12-30", 90_000)],
      payments: [payment("p", "old", "2026-10", { amountMinor: 10_000, paidOn: "2026-10-12" })],
    };
    expect(bill(parts)).toMatchObject({
      invoice: { month: "2027-01" },
      status: "open",
      amountMinor: 90_000,
      otherOverdue: 1,
    });
    expect(billsOf({ methods: [old], ...parts })).toContain("invoice:old:2027-01-12");
  });

  it("quem marcou a primeira hoje não herda os meses antigos", () => {
    const payments = [payment("p", "old", "2026-12", { amountMinor: 30_000, paidOn: TODAY })];
    expect(bill({ transactions: [october, november, december, january], payments })).toMatchObject({
      status: "open",
      amountMinor: 7_000,
      otherOverdue: 0,
    });
    expect(bill({ transactions: [october, november, december], payments })).toMatchObject({
      invoice: { month: "2027-01" },
      status: "open",
      otherOverdue: 0,
    });
  });

  it("vencida depois de uma paga: com próxima, só é contada", () => {
    const payments = [payment("p", "old", "2026-10", { amountMinor: 10_000 })];
    expect(bill({ transactions: [october, november, december, january], payments })).toMatchObject({
      invoice: { month: "2027-01" },
      status: "open",
      amountMinor: 7_000,
      otherOverdue: 2,
    });
  });

  it("vencida depois de uma paga, sem próxima: a mais recente aparece e conta as outras", () => {
    const payments = [payment("p", "old", "2026-10", { amountMinor: 10_000 })];
    expect(bill({ transactions: [october, november, december], payments })).toMatchObject({
      invoice: { month: "2026-12", dueOn: "2026-12-12" },
      status: "overdue",
      amountMinor: 30_000,
      otherOverdue: 1,
    });
  });

  it("a paga em parte também marca o começo, e vencida não cobra a diferença", () => {
    const payments = [payment("p", "old", "2026-11", { amountMinor: 5_000 })];
    expect(bill({ transactions: [october, november, january], payments })).toMatchObject({
      status: "open",
      amountMinor: 7_000,
      otherOverdue: 0,
    });
    expect(bill({ transactions: [october, november, december], payments })).toMatchObject({
      invoice: { month: "2026-12" },
      status: "overdue",
      otherOverdue: 0,
    });
  });

  it("paga com compras depois: só o que falta, e o mesmo valor da lista", () => {
    const parts = {
      methods: [old],
      transactions: [
        purchase("a", "old", "2026-12-10", 20_000),
        purchase("b", "old", "2026-12-20", 7_000),
      ],
      payments: [payment("p", "old", "2027-01", { amountMinor: 20_000 })],
    };
    expect(bill(parts)).toMatchObject({ status: "rest", amountMinor: 7_000 });
    const [listed] = upcomingBills(world(parts), [], TODAY);
    expect(listed?.kind === "invoice" && listed.invoice.totalMinor).toBe(7_000);
  });

  it("aberta com compra futura: o total, como na lista", () => {
    const parts = {
      methods: [old],
      transactions: [
        purchase("a", "old", "2026-12-20", 7_000),
        purchase("b", "old", "2026-12-30", 3_000),
      ],
    };
    expect(bill(parts)).toMatchObject({ status: "open", amountMinor: 10_000 });
    const [listed] = upcomingBills(world(parts), [], TODAY);
    expect(listed?.kind === "invoice" && listed.invoice.totalMinor).toBe(10_000);
  });

  it("paga por inteiro e cartão sem dados", () => {
    expect(
      bill({
        transactions: [purchase("a", "old", "2026-12-20", 7_000)],
        payments: [payment("p", "old", "2027-01", { amountMinor: 7_000 })],
      }),
    ).toMatchObject({ status: "paid", amountMinor: 0 });
    const legacy = legacyCard("velho");
    expect(cardBill(world({ methods: [legacy] }), legacy, TODAY)).toBeNull();
  });
});
