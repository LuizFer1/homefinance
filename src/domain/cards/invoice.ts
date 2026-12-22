import { rowForKey } from "../ids/stable-slot";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { InvoicePayment } from "../model/invoice-payment";
import type { PaymentMethod } from "../model/payment-method";
import type { Transaction } from "../model/transaction";
import { countsInTotals } from "../transactions/counts-in-totals";
import { isCompleteCard } from "./card";

export interface Invoice {
  cardId: string;
  /** Mês em que a fatura fecha, 'YYYY-MM'. É a identidade dela. */
  month: string;
  /** Data real de fechamento ('YYYY-MM-DD'), já ajustada ao mês curto. */
  closesOn: string;
  /** Data real de vencimento. */
  dueOn: string;
  /**
   * `paid`: há pagamento vivo da fatura, e vence qualquer outro status. Sem ele:
   * `open` ainda não fechou em `today` (valor é estimativa); `closed` fechou e
   * ainda não venceu; `overdue` venceu antes de `today`. No dia do vencimento ela
   * ainda está `closed`: "vence hoje" não é vencida.
   */
  status: "open" | "closed" | "overdue" | "paid";
  /** O pagamento vivo da fatura, ou `null`. A tela mostra "Paga em ..." com ele. */
  payment: InvoicePayment | null;
  totalMinor: number;
  /** Mais recentes primeiro. */
  items: Transaction[];
}

/**
 * Mês como índice absoluto (`ano * 12 + mês`): somar meses no índice resolve a
 * virada de ano, que somar no número do mês (dezembro + 1 = 13) quebraria.
 */
function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1);
}

function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** Último dia do mês, sem `Date` de relógio: 0 do mês seguinte é o último deste. */
function lastDay(month: string): number {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
}

function dateIn(month: string, day: number): string {
  return `${month}-${String(Math.min(day, lastDay(month))).padStart(2, "0")}`;
}

/**
 * Fatura a que uma compra pertence, pelo mês em que ela fecha.
 *
 * Compra até o dia do fechamento (inclusive) cai na fatura que fecha naquele
 * mês; depois dele, na do mês seguinte. O fechamento é limitado ao último dia
 * do mês: com fechamento no 31, fevereiro fecha no 28 ou 29.
 */
export function invoiceMonthOf(occurredOn: string, closingDay: number): string {
  const month = occurredOn.slice(0, 7);
  const day = Number(occurredOn.slice(8, 10));
  return day <= Math.min(closingDay, lastDay(month))
    ? month
    : monthFromIndex(monthIndex(month) + 1);
}

/**
 * Datas de uma fatura que fecha em `month`. Vencimento no mesmo dia do
 * fechamento ou antes dele só pode ser o do mês seguinte (a fatura fecha e
 * depois vence); o dia também é limitado ao último do mês.
 */
export function invoiceDates(
  month: string,
  closingDay: number,
  dueDay: number,
): { closesOn: string; dueOn: string } {
  const dueMonth = dueDay <= closingDay ? monthFromIndex(monthIndex(month) + 1) : month;
  return { closesOn: dateIn(month, closingDay), dueOn: dateIn(dueMonth, dueDay) };
}

/**
 * Quanto da fatura já foi gasto até `today`: a aberta inclui a compra datada para frente, que
 * ainda não saiu do disponível. É o valor de "Marcar como paga" e a dívida que o Início
 * desconta; as duas telas usam esta conta para não discordarem.
 */
export function chargedMinor(invoice: Pick<Invoice, "items">, today: string): number {
  return invoice.items.reduce(
    (sum, item) =>
      item.occurredOn > today
        ? sum
        : sum + (item.kind === "expense" ? item.amountMinor : -item.amountMinor),
    0,
  );
}

/**
 * Quanto da fatura ainda falta pagar ao banco: as compras até `today`, menos o que já foi
 * marcado como pago. É a mesma conta em "Já descontados", em "Próximas saídas" e na tela
 * de Faturas. Paga a mais não vira crédito de outra fatura; estorno sem pagamento, sim.
 *
 * O resto de uma fatura com pagamento só vale até o vencimento, inclusive: depois dele a pessoa
 * já acertou com o banco, e a diferença seria cobrada para sempre.
 */
export function owedMinor(
  invoice: Pick<Invoice, "items" | "payment" | "dueOn">,
  today: string,
): number {
  const charged = chargedMinor(invoice, today);
  if (invoice.payment === null) return charged;
  if (invoice.dueOn < today) return 0;
  return Math.max(0, charged - invoice.payment.amountMinor);
}

/**
 * A fatura que a tela abre: a que vence primeiro, de `today` em diante, entre as que já têm o
 * que pagar, contando o resto de uma já paga. Não é a mais recente: compra parcelada cria faturas lá na frente, e com uma
 * fechada a vencer é ela que a pessoa vai pagar, não a aberta. Sem nenhuma, a do ciclo de hoje.
 */
export function invoiceToOpen(
  invoices: readonly Invoice[],
  closingDay: number,
  today: string,
): Invoice | undefined {
  let next: Invoice | undefined;
  for (const invoice of invoices) {
    if (invoice.dueOn < today || owedMinor(invoice, today) <= 0) continue;
    if (next === undefined || invoice.dueOn < next.dueOn) next = invoice;
  }
  if (next !== undefined) return next;
  const current = invoiceMonthOf(today, closingDay);
  return invoices.find((invoice) => invoice.month === current) ?? invoices[0];
}

/**
 * Faturas de um cartão calculadas dos lançamentos, mais recentes primeiro. A
 * que contém `today` sempre aparece (mesmo vazia); as fechadas só se tiveram
 * compra. Cartão por completar não tem fatura: devolve vazio.
 *
 * Entra o que `countsInTotals` aceita (transferência e oculto ficam de fora) e
 * a receita no cartão, um estorno, abate a fatura.
 *
 * Nada aqui é a fatura "do banco": é a soma do que foi lançado, e a aberta
 * muda a cada compra. Por isso a tela a rotula como estimativa.
 */
export function cardInvoices(state: AppState, card: PaymentMethod, today: string): Invoice[] {
  if (!isCompleteCard(card)) return [];
  const closingDay = card.closingDay as number;
  const dueDay = card.dueDay as number;

  // Um pagamento por mês, pela regra R (`rowForKey`): duplicata da chave (aparelho
  // velho e novo) mostra a mesma linha que o escritor edita. Só a viva é pagamento.
  const paymentRows = new Map<string, InvoicePayment[]>();
  for (const row of Object.values(state.invoicePayments)) {
    if (row.paymentMethodId !== card.id) continue;
    const list = paymentRows.get(row.invoiceMonth);
    if (list === undefined) paymentRows.set(row.invoiceMonth, [row]);
    else list.push(row);
  }
  const paymentOf = (month: string): InvoicePayment | null => {
    const row = rowForKey(paymentRows.get(month) ?? []);
    return row !== null && isAlive(row) ? row : null;
  };

  const byMonth = new Map<string, Transaction[]>();
  const current = invoiceMonthOf(today, closingDay);
  byMonth.set(current, []);

  for (const record of Object.values(state.transactions)) {
    if (!isAlive(record) || record.paymentMethodId !== card.id || !countsInTotals(record)) continue;
    const month = invoiceMonthOf(record.occurredOn, closingDay);
    const list = byMonth.get(month);
    if (list === undefined) byMonth.set(month, [record]);
    else list.push(record);
  }

  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([month, list]) => {
      const dates = invoiceDates(month, closingDay, dueDay);
      const items = [...list].sort((a, b) =>
        a.occurredOn !== b.occurredOn
          ? a.occurredOn < b.occurredOn
            ? 1
            : -1
          : a.id < b.id
            ? 1
            : -1,
      );
      const totalMinor = items.reduce(
        (sum, item) => sum + (item.kind === "expense" ? item.amountMinor : -item.amountMinor),
        0,
      );
      const paid = paymentOf(month);
      const status: Invoice["status"] =
        paid !== null
          ? "paid"
          : dates.closesOn >= today
            ? "open"
            : dates.dueOn < today && totalMinor > 0
              ? "overdue"
              : "closed";
      return { cardId: card.id, month, ...dates, status, payment: paid, totalMinor, items };
    });
}
