import type { ComponentChildren } from "preact";
import { isCompleteCard } from "../../domain/cards/card";
import { invoiceMonthOf } from "../../domain/cards/invoice";
import {
  INVOICE_WARNING_PERCENT,
  type UpcomingInvoice,
} from "../../domain/cards/upcoming-invoices";
import { shiftDay } from "../../domain/dates/calendar";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { FREQUENCY_LABELS } from "../../domain/model/recurrence";
import { BILLS_DAYS, type Bill, isOutgoing } from "../../domain/projections/bills";
import { monthLabelShort } from "../../domain/projections/periods";
import { type InstallmentPosition, installmentOf } from "../../domain/recurrence/installments";
import { installmentFor } from "../transactions/installment-label";
import { signedBRL } from "../ui/money";

export interface BillRowProps {
  bill: Bill;
  state: AppState;
  today: string;
  /** Sem ele a linha só informa: não vira botão (a repetição ainda não gravada não tem o que abrir). */
  onOpen?: (bill: Bill) => void;
}

function InvoiceSupport({ invoice }: { invoice: UpcomingInvoice }) {
  const percent = invoice.incomePercent;
  return (
    <>
      {invoice.rest ? "resto a pagar" : invoice.status === "open" ? "aberta" : "fechada"}
      {percent !== null && (
        <>
          {" · "}
          <span class={percent > INVOICE_WARNING_PERCENT ? "font-medium text-warning-fg" : ""}>
            {percent}% da renda
          </span>
        </>
      )}
      {/* A fatura não é gasto novo: cada compra já contou no dia dela. */}
      {" · já nas despesas"}
    </>
  );
}

/** O que os dois tipos de lançamento têm em comum na linha: gravado ou ainda só previsto. */
interface Movement {
  date: string;
  methodId: Ulid | null;
  installment: InstallmentPosition | null;
  estimated: boolean;
  /** Categoria do lançamento gravado, frequência da repetição. */
  detail: string | null;
}

function movementOf(bill: Exclude<Bill, { kind: "invoice" }>, state: AppState): Movement {
  if (bill.kind === "entry") {
    const { item } = bill;
    const category = item.categoryId === null ? undefined : state.categories[item.categoryId];
    return {
      date: bill.date,
      methodId: item.paymentMethodId,
      installment: installmentFor(state, item),
      estimated: item.estimated === true,
      detail: category?.name ?? "Sem categoria",
    };
  }
  const series = state.recurrences[bill.item.recurrenceId];
  const frequency = series && FREQUENCY_LABELS[series.frequency];
  return {
    date: bill.date,
    methodId: series?.paymentMethodId ?? null,
    installment: series ? installmentOf(series, bill.date) : null,
    estimated: bill.item.estimated,
    detail: frequency ? `↻ ${frequency.toLowerCase()}` : null,
  };
}

function MovementSupport({ movement, state }: { movement: Movement; state: AppState }) {
  const row = movement.methodId === null ? undefined : state.paymentMethods[movement.methodId];
  const method = row !== undefined && row.deletedAt === null ? row : null;
  // No crédito o dinheiro sai no vencimento da fatura, não neste dia: a linha diz em qual entra.
  const invoiceMonth =
    method !== null && isCompleteCard(method)
      ? invoiceMonthOf(movement.date, method.closingDay as number)
      : null;
  const { installment } = movement;
  const parts: ComponentChildren[] = [
    installment === null ? movement.detail : `parcela ${installment.k} de ${installment.n}`,
    invoiceMonth === null
      ? method?.name
      : `na fatura ${method?.name} de ${monthLabelShort(invoiceMonth)}`,
    movement.estimated && <span class="font-semibold text-warning-fg">a confirmar</span>,
  ].filter(Boolean);
  return (
    <>
      {parts.map((part, index) => (
        // A posição é a identidade: a lista é montada inteira a cada render e nunca reordena.
        <span key={index}>
          {index > 0 && " · "}
          {part}
        </span>
      ))}
    </>
  );
}

/**
 * Uma conta por vir: dia, o que é, uma linha de apoio e o valor com sinal. É a mesma linha em
 * Planejar e no Início. Renderiza um `<li>`: quem chama põe a `<ul>`.
 */
export function BillRow({ bill, state, today, onOpen }: BillRowProps) {
  const outgoing = isOutgoing(bill);
  const title = bill.kind === "invoice" ? `Fatura ${bill.invoice.cardName}` : bill.item.description;
  const minor = bill.kind === "invoice" ? bill.invoice.totalMinor : bill.item.amountMinor;
  const movement = bill.kind === "invoice" ? null : movementOf(bill, state);
  const approx = bill.kind === "invoice" ? bill.invoice.status === "open" : movement?.estimated;
  const year = bill.date.slice(0, 4);
  // Perto, dia e mês bastam. Longe, "20 jan" poderia ser o do ano que vem ou o seguinte.
  const showYear = year !== today.slice(0, 4) && bill.date > shiftDay(today, BILLS_DAYS);

  const content = (
    <>
      <span class="w-9 shrink-0 text-center leading-tight">
        <span class="hf-num block text-lg leading-none font-semibold">
          {Number(bill.date.slice(8, 10))}
        </span>{" "}
        <span class="mt-0.5 block text-xs text-muted">{monthLabelShort(bill.date)}</span>
        {showYear && <span class="hf-num block text-xs text-muted">{year}</span>}
      </span>
      <span class="min-w-0 flex-1">
        <span class="line-clamp-2 text-[15px] font-medium break-words">{title}</span>
        <span data-testid="bill-support" class="block text-[13px] text-muted text-pretty">
          {bill.date === today && "hoje · "}
          {bill.kind === "invoice" ? (
            <InvoiceSupport invoice={bill.invoice} />
          ) : (
            movement !== null && <MovementSupport movement={movement} state={state} />
          )}
        </span>
      </span>
      <span
        data-testid="bill-amount"
        class={`hf-num shrink-0 text-[15px] font-semibold whitespace-nowrap ${
          outgoing ? "" : "text-income-fg"
        }`}
      >
        {/* Sem "~": colado ao menos ("~−R$") lia como dois tis. A linha de apoio já diz. */}
        {approx && <span class="sr-only">aproximadamente </span>}
        {signedBRL(outgoing ? -minor : minor, "always")}
      </span>
    </>
  );
  const layout = "flex min-h-16 w-full items-center gap-3 py-2.5 text-left";

  return (
    <li data-kind={bill.kind}>
      {onOpen === undefined ? (
        <div class={layout}>{content}</div>
      ) : (
        <button type="button" onClick={() => onOpen(bill)} class={`hf-press ${layout}`}>
          {content}
        </button>
      )}
    </li>
  );
}
