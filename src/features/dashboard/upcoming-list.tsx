import {
  INVOICE_WARNING_PERCENT,
  type UpcomingInvoice,
} from "../../domain/cards/upcoming-invoices";
import type { AppState } from "../../domain/model/app-state";
import { daysBetween, monthLabelShort, shortDate } from "../../domain/projections/periods";
import type { UpcomingOccurrence } from "../../domain/recurrence/upcoming";
import { brl, signedBRL } from "../ui/money";

/** Quantas saídas o bloco mostra antes do "Ver todas". */
export const UPCOMING_PREVIEW = 3;

export interface UpcomingListProps {
  /** Faturas a vencer: vêm antes das recorrentes (costumam ser a maior saída do mês). */
  invoices?: UpcomingInvoice[];
  items: UpcomingOccurrence[];
  state: AppState;
  today: string;
}

function inDaysText(today: string, date: string): string {
  const days = daysBetween(today, date);
  return days === 0 ? "hoje" : `em ${days} ${days === 1 ? "dia" : "dias"}`;
}

/** Pílula de data 44x48: a próxima saída em destaque (accent), as demais neutras. */
function DatePill({ date, next }: { date: string; next: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-xl ${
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
      <span aria-hidden="true">~</span>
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
}: {
  invoice: UpcomingInvoice;
  today: string;
  ruled: boolean;
  next: boolean;
}) {
  const open = invoice.status === "open";
  const heavy = invoice.incomePercent !== null && invoice.incomePercent > INVOICE_WARNING_PERCENT;
  return (
    <li data-testid="upcoming-invoice" class="relative min-h-16 py-3">
      {ruled && <span aria-hidden="true" class="hf-rule absolute top-0 right-0 left-14" />}
      <div class="flex items-center gap-3">
        <DatePill date={invoice.dueOn} next={next} />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[15px] font-medium">Fatura {invoice.cardName}</span>
          <span data-testid="invoice-when" class="block text-[13px] text-muted">
            vence {shortDate(invoice.dueOn, today)} · {inDaysText(today, invoice.dueOn)} ·{" "}
            {open ? "fatura aberta" : "fatura fechada"}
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
export function UpcomingList({ invoices = [], items, today }: UpcomingListProps) {
  return (
    <ul>
      {invoices.map((invoice, index) => (
        <InvoiceRow
          key={`${invoice.cardId}-${invoice.month}`}
          invoice={invoice}
          today={today}
          ruled={index > 0}
          next={index === 0}
        />
      ))}
      {items.map((item, index) => {
        const income = item.kind === "income";
        return (
          <li
            key={`${item.recurrenceId}-${item.date}`}
            class="relative flex min-h-16 items-center gap-3"
          >
            {index + invoices.length > 0 && (
              <span aria-hidden="true" class="hf-rule absolute top-0 right-0 left-14" />
            )}
            <DatePill date={item.date} next={index + invoices.length === 0} />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[15px] font-medium">{item.description}</span>
              <span class="block text-[13px] text-muted">
                {shortDate(item.date, today)}
                {item.estimated && (
                  <>
                    {" · "}
                    <span class="font-semibold text-warning">a confirmar</span>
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
        );
      })}
    </ul>
  );
}
