import { isCompleteCard } from "../../domain/cards/card";
import { invoiceMonthOf } from "../../domain/cards/invoice";
import {
  INVOICE_WARNING_PERCENT,
  type UpcomingInvoice,
} from "../../domain/cards/upcoming-invoices";
import type { AppState } from "../../domain/model/app-state";
import { FREQUENCY_LABELS } from "../../domain/model/recurrence";
import { daysBetween, monthLabelShort, shortDate } from "../../domain/projections/periods";
import { installmentOf } from "../../domain/recurrence/installments";
import type { UpcomingOccurrence } from "../../domain/recurrence/upcoming";
import { brl, signedBRL } from "../ui/money";
import { monthWord } from "./parts";

/** Quantas saídas o bloco mostra antes do "Ver todas". */
export const UPCOMING_PREVIEW = 3;

export interface UpcomingListProps {
  /** Faturas a vencer: vêm antes das recorrentes (costumam ser a maior saída do mês). */
  invoices?: UpcomingInvoice[];
  items: UpcomingOccurrence[];
  state: AppState;
  today: string;
  /** No sheet da lista inteira: agrupa por mês e usa a pílula e a linha mais baixas. */
  sheet?: boolean;
}

function inDaysText(today: string, date: string): string {
  const days = daysBetween(today, date);
  return days === 0 ? "hoje" : `em ${days} ${days === 1 ? "dia" : "dias"}`;
}

/** Pílula de data 44x48: a próxima saída em destaque (accent), as demais neutras. */
function DatePill({ date, next, sheet }: { date: string; next: boolean; sheet: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`flex ${sheet ? "h-11" : "h-12"} w-11 shrink-0 flex-col items-center justify-center rounded-xl ${
        next ? "bg-accent-900 text-accent-200" : "bg-surface-2"
      }`}
    >
      <span class="hf-num text-base leading-none font-bold">{date.slice(8, 10)}</span>
      <span class="mt-0.5 text-[11px] leading-none font-semibold">
        {monthLabelShort(date.slice(0, 7))}
      </span>
    </span>
  );
}

function Approx() {
  return (
    <>
      <span class="sr-only">aproximadamente </span>
      <span aria-hidden="true" class="text-xs text-muted">
        ~
      </span>
    </>
  );
}

/**
 * Fatura a vencer. A aberta ainda recebe compras: o valor leva "~"; a fechada é o
 * número certo. A frase final repete que a fatura **já está nas despesas** — é o
 * dinheiro que precisa estar na conta, não um gasto novo — e a parte da renda passa
 * a atenção acima de 30%.
 */
function InvoiceRow({
  invoice,
  today,
  ruled,
  next,
  sheet,
}: {
  invoice: UpcomingInvoice;
  today: string;
  ruled: boolean;
  next: boolean;
  sheet: boolean;
}) {
  const open = invoice.status === "open";
  const heavy = invoice.incomePercent !== null && invoice.incomePercent > INVOICE_WARNING_PERCENT;
  return (
    <li
      data-testid="upcoming-invoice"
      class={`relative py-3 ${sheet ? "min-h-[54px]" : "min-h-16"}`}
    >
      {ruled && <span aria-hidden="true" class="hf-rule absolute top-0 right-0 left-14" />}
      <div class="flex items-center gap-3">
        <DatePill date={invoice.dueOn} next={next} sheet={sheet} />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[15px] font-medium">Fatura {invoice.cardName}</span>
          <span data-testid="invoice-when" class="block text-[13px] text-muted">
            vence {shortDate(invoice.dueOn, today)} · {inDaysText(today, invoice.dueOn)} ·{" "}
            {/* O resto é dito aqui: no título ele cortaria o nome do cartão. */}
            {invoice.rest ? "resto a pagar" : open ? "fatura aberta" : "fatura fechada"}
          </span>
        </span>
        <span data-testid="invoice-amount" class="hf-num text-[15px] font-semibold">
          {open && <Approx />}
          {brl(invoice.totalMinor)}
        </span>
      </div>
      <p data-testid="invoice-note" class="mt-1 ml-14 text-xs text-muted text-pretty">
        {invoice.incomePercent !== null && (
          <>
            <span class={heavy ? "font-medium text-warning" : ""}>
              {invoice.incomePercent}% da renda.
            </span>{" "}
          </>
        )}
        Já está nas despesas: é o dinheiro que precisa estar na conta no vencimento.
      </p>
    </li>
  );
}

/**
 * Próximas saídas: faturas a vencer e recorrentes a caminho, uma por linha.
 *
 * Despesa vai **sem sinal** e receita com "+" e verde: numa lista em que quase
 * tudo é saída, o menos em toda linha não informava nada, e junto do til da
 * estimativa (`~−R$`) era lido como dois tis.
 */
export function UpcomingList({
  invoices = [],
  items,
  state,
  today,
  sheet = false,
}: UpcomingListProps) {
  type Entry =
    | { kind: "invoice"; date: string; invoice: UpcomingInvoice }
    | { kind: "item"; date: string; item: UpcomingOccurrence };
  const entries: Entry[] = [
    ...invoices.map((invoice): Entry => ({ kind: "invoice", date: invoice.dueOn, invoice })),
    ...items.map((item): Entry => ({ kind: "item", date: item.date, item })),
  ];
  // No card as faturas vêm primeiro; no sheet a lista segue a data, para os grupos de mês.
  if (sheet) entries.sort((a, b) => a.date.localeCompare(b.date));

  return (
    <ul>
      {entries.map((entry, index) => {
        const month = entry.date.slice(0, 7);
        const header = sheet && month !== entries[index - 1]?.date.slice(0, 7);
        const heading = header && (
          <li
            role="presentation"
            class={`text-[13px] font-semibold text-muted ${index > 0 ? "pt-4" : ""} pb-1`}
          >
            {monthWord(month).replace(/^./u, (letter) => letter.toLocaleUpperCase("pt-BR"))}
          </li>
        );
        if (entry.kind === "invoice") {
          return (
            <>
              {heading}
              <InvoiceRow
                key={`${entry.invoice.cardId}-${entry.invoice.month}`}
                invoice={entry.invoice}
                today={today}
                ruled={index > 0 && !header}
                next={index === 0}
                sheet={sheet}
              />
            </>
          );
        }
        const item = entry.item;
        const income = item.kind === "income";
        const series = state.recurrences[item.recurrenceId];
        const methodRow = series?.paymentMethodId
          ? state.paymentMethods[series.paymentMethodId]
          : null;
        const method = methodRow && methodRow.deletedAt === null ? methodRow.name : null;
        const installment = series ? installmentOf(series, item.date) : null;
        // Parcela no crédito: o dinheiro sai no vencimento da fatura, não neste dia. A lista
        // segue por data de compra (o painel do hub faz o mesmo), e a linha diz de que fatura é.
        const invoiceMonth =
          installment !== null &&
          methodRow &&
          methodRow.deletedAt === null &&
          isCompleteCard(methodRow)
            ? invoiceMonthOf(item.date, methodRow.closingDay as number)
            : null;
        const frequency = series
          ? (FREQUENCY_LABELS[series.frequency]?.toLowerCase() ?? null)
          : null;
        return (
          <>
            {heading}
            <li
              key={`${item.recurrenceId}-${item.date}`}
              class={`relative flex items-center gap-3 ${sheet ? "min-h-[54px]" : "min-h-16"}`}
            >
              {index > 0 && !header && (
                <span aria-hidden="true" class="hf-rule absolute top-0 right-0 left-14" />
              )}
              <DatePill date={item.date} next={index === 0} sheet={sheet} />
              <span class="min-w-0 flex-1">
                <span class="line-clamp-2 text-[15px] font-medium break-words">
                  {item.description}
                </span>
                <span class="block text-[13px] text-muted">
                  {method === null ? shortDate(item.date, today) : method}
                  {item.estimated ? (
                    <>
                      {" · "}
                      <span class="font-semibold text-warning">a confirmar</span>
                    </>
                  ) : (
                    <>
                      {method === null && installment !== null && ` · `}
                      {installment !== null
                        ? `${method === null ? "" : " · "}parcela ${installment.k} de ${installment.n}`
                        : method !== null && frequency !== null && ` · ↻ ${frequency}`}
                      {invoiceMonth !== null && (
                        <span data-testid="upcoming-invoice-month">
                          {" · "}entra na fatura de {monthLabelShort(invoiceMonth)}
                        </span>
                      )}
                    </>
                  )}
                </span>
              </span>
              <span class="text-right">
                <span
                  data-testid="upcoming-amount"
                  class={`hf-num block text-[15px] font-semibold ${income ? "text-income-fg" : ""}`}
                >
                  {item.estimated && <Approx />}
                  {income ? signedBRL(item.amountMinor, "always") : brl(item.amountMinor)}
                </span>
                <span class="block text-xs text-muted">{inDaysText(today, item.date)}</span>
              </span>
            </li>
          </>
        );
      })}
    </ul>
  );
}
