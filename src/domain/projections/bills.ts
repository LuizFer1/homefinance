import { cardInvoices, type Invoice, invoiceToOpen, owedMinor } from "../cards/invoice";
import { type UpcomingInvoice, upcomingInvoices } from "../cards/upcoming-invoices";
import type { AppState } from "../model/app-state";
import type { PaymentMethod } from "../model/payment-method";
import type { Transaction } from "../model/transaction";
import { type UpcomingOccurrence, upcomingRecurrences } from "../recurrence/upcoming";
import { countsInTotals } from "../transactions/counts-in-totals";
import { comingUp } from "./future-dated";

/** Janela de faturas e repetições projetadas. Lançamento já gravado não tem janela. */
export const BILLS_DAYS = 30;

export type Bill =
  | { kind: "invoice"; date: string; invoice: UpcomingInvoice }
  | { kind: "entry"; date: string; item: Transaction }
  | { kind: "series"; date: string; item: UpcomingOccurrence };

/**
 * O que vem pela frente numa lista só, por data; no mesmo dia, fatura, lançamento e repetição.
 *
 * Os lançamentos com data futura entram todos, mesmo além de `days`: já estão cadastrados e o
 * saldo ainda não os conta, então cortá-los faria parecer que sumiram.
 *
 * Não some esta lista: a compra futura no cartão está nela e também dentro da fatura.
 */
export function upcomingBills(
  state: AppState,
  items: Transaction[],
  today: string,
  days: number = BILLS_DAYS,
): Bill[] {
  const bills: Bill[] = [
    ...upcomingInvoices(state, today, days).map(
      (invoice): Bill => ({ kind: "invoice", date: invoice.dueOn, invoice }),
    ),
    ...comingUp(items, today).items.map(
      (item): Bill => ({ kind: "entry", date: item.occurredOn, item }),
    ),
    ...upcomingRecurrences(state, today, days).map(
      (item): Bill => ({ kind: "series", date: item.date, item }),
    ),
  ];
  // O `sort` é estável: no empate vale a ordem em que os três grupos foram montados.
  return bills.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Falso para receita e para o que não conta nos totais (transferência e oculto): não é dinheiro
 * que sai. O sinal na tela não sai daqui, e sim do tipo do lançamento.
 */
export function isOutgoing(bill: Bill): boolean {
  if (bill.kind === "invoice") return true;
  if (bill.kind === "entry" && !countsInTotals(bill.item)) return false;
  return bill.item.kind !== "income";
}

export interface CardBill {
  invoice: Invoice;
  /** `rest`: marcada como paga, com compras depois disso. */
  status: Invoice["status"] | "rest";
  /** Quanto falta pagar; numa já paga, zero. */
  amountMinor: number;
  /** Vencidas e não marcadas do cartão que contam (ver `cardBill`), fora a própria `invoice`. */
  otherOverdue: number;
}

/** O total da fatura; na já marcada como paga, só o que falta. */
const shownMinor = (invoice: Invoice, today: string) =>
  invoice.payment === null ? invoice.totalMinor : owedMinor(invoice, today);

/**
 * A fatura que representa o cartão em Planejar, ou `null` se ele não tem os dados completos.
 *
 * É a próxima a pagar, a mesma que Faturas abre (`invoiceToOpen`). Sem próxima, a vencida mais
 * recente que conta; se nenhuma conta, o ciclo atual.
 *
 * Só contam as vencidas de mês posterior à primeira fatura que a pessoa marcou como paga neste
 * cartão: antes dela o app não sabe se foi paga, e quem nunca marca veria "Vencida" para sempre
 * (mesma razão de `cardDebtMinor`).
 *
 * O valor segue a mesma conta de `upcomingInvoices`, para a linha do cartão e a da lista não
 * discordarem sobre a mesma fatura.
 */
export function cardBill(state: AppState, card: PaymentMethod, today: string): CardBill | null {
  // Da mais recente para a mais antiga.
  const invoices = cardInvoices(state, card, today);
  const opened = invoiceToOpen(invoices, card.closingDay as number, today);
  if (opened === undefined) return null;
  const firstPaid = invoices.filter((invoice) => invoice.payment !== null).at(-1)?.month;
  const overdue =
    firstPaid === undefined
      ? []
      : invoices.filter((invoice) => invoice.status === "overdue" && invoice.month > firstPaid);
  // Sem nada a pagar `invoiceToOpen` devolve o ciclo atual: aí a vencida vem na frente.
  // Pelo valor mostrado, e não só pelo que já foi comprado: com uma compra futura no ciclo a lista
  // anuncia a fatura, e o cartão diria "Vencida" ao lado dela.
  const hasNext = opened.dueOn >= today && shownMinor(opened, today) > 0;
  const invoice = hasNext ? opened : (overdue[0] ?? opened);
  const amountMinor = shownMinor(invoice, today);
  return {
    invoice,
    status: invoice.payment !== null && amountMinor > 0 ? "rest" : invoice.status,
    amountMinor,
    otherOverdue: overdue.filter((item) => item !== invoice).length,
  };
}
