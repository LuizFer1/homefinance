import { cardInvoices, type Invoice, invoiceToOpen, owedMinor } from "../cards/invoice";
import { type UpcomingInvoice, upcomingInvoices } from "../cards/upcoming-invoices";
import type { AppState } from "../model/app-state";
import type { PaymentMethod } from "../model/payment-method";
import type { Transaction } from "../model/transaction";
import { type UpcomingOccurrence, upcomingRecurrences } from "../recurrence/upcoming";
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

/** Falso só para receita: fatura, despesa e tipo de versão futura contam como saída. */
export function isOutgoing(bill: Bill): boolean {
  return bill.kind === "invoice" || bill.item.kind !== "income";
}

export interface CardBill {
  invoice: Invoice;
  /** `rest`: marcada como paga, com compras depois disso. */
  status: Invoice["status"] | "rest";
  /** Quanto falta pagar; numa já paga, zero. */
  amountMinor: number;
  /** Outras faturas vencidas do mesmo cartão, além desta. */
  otherOverdue: number;
}

/**
 * A fatura que representa o cartão em Planejar, ou `null` se ele não tem os dados completos.
 *
 * A vencida e não marcada passa na frente da próxima: `upcomingBills` e `invoiceToOpen` só olham
 * de hoje em diante, e sem esta linha ela não apareceria em lugar nenhum da tela. Com várias
 * vencidas vale a mais recente, e a linha conta as outras.
 *
 * O valor segue a mesma conta de `upcomingInvoices`, para a linha do cartão e a da lista não
 * discordarem sobre a mesma fatura.
 */
export function cardBill(state: AppState, card: PaymentMethod, today: string): CardBill | null {
  const invoices = cardInvoices(state, card, today);
  // `cardInvoices` vem da mais recente para a mais antiga.
  const overdue = invoices.filter((invoice) => invoice.status === "overdue");
  const invoice = overdue[0] ?? invoiceToOpen(invoices, card.closingDay as number, today);
  if (invoice === undefined) return null;
  const amountMinor = invoice.payment === null ? invoice.totalMinor : owedMinor(invoice, today);
  return {
    invoice,
    status: invoice.payment !== null && amountMinor > 0 ? "rest" : invoice.status,
    amountMinor,
    otherOverdue: Math.max(0, overdue.length - 1),
  };
}
