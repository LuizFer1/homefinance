import type { ComponentChildren } from "preact";
import { isCompleteCard, listCreditCards } from "../../domain/cards/card";
import { invoiceMonthOf } from "../../domain/cards/invoice";
import {
  INVOICE_WARNING_PERCENT,
  type UpcomingInvoice,
} from "../../domain/cards/upcoming-invoices";
import { shiftDay } from "../../domain/dates/calendar";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { FREQUENCY_LABELS } from "../../domain/model/recurrence";
import { REPORT_STATE_LABELS } from "../../domain/model/transaction";
import { BILLS_DAYS, type Bill } from "../../domain/projections/bills";
import { monthLabelShort } from "../../domain/projections/periods";
import { resolveCategoryName } from "../../domain/projections/selectors";
import { type InstallmentPosition, installmentOf } from "../../domain/recurrence/installments";
import { countsInTotals } from "../../domain/transactions/counts-in-totals";
import { installmentFor } from "../transactions/installment-label";
import { brl, signedBRL } from "../ui/money";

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
  /** "Transferência" ou "Oculto": fora dos totais e, por isso, fora da fatura. */
  aside: string | null;
  cashbackMinor: number | null;
}

function movementOf(bill: Exclude<Bill, { kind: "invoice" }>, state: AppState): Movement {
  if (bill.kind === "entry") {
    const { item } = bill;
    const aside =
      !countsInTotals(item) && item.reportState ? REPORT_STATE_LABELS[item.reportState] : null;
    return {
      date: bill.date,
      methodId: item.paymentMethodId,
      installment: installmentFor(state, item),
      estimated: item.estimated === true,
      // Fora dos totais, a falta de categoria não é pendência.
      detail:
        aside !== null && item.categoryId === null
          ? null
          : resolveCategoryName(state, item.categoryId),
      aside,
      cashbackMinor: item.cashbackMinor,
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
    aside: null,
    cashbackMinor: null,
  };
}

function MovementSupport({ movement, state }: { movement: Movement; state: AppState }) {
  const row = movement.methodId === null ? undefined : state.paymentMethods[movement.methodId];
  const method = row !== undefined && row.deletedAt === null ? row : null;
  // No crédito o dinheiro sai no vencimento da fatura, não neste dia: a linha diz em qual entra.
  const invoiceMonth =
    method !== null && movement.aside === null && isCompleteCard(method)
      ? invoiceMonthOf(movement.date, method.closingDay as number)
      : null;
  // Com um cartão só o nome não distingue nada, e empurrava a linha para a segunda.
  const cardName =
    listCreditCards(state).filter(isCompleteCard).length > 1 ? `${method?.name} ` : "";
  const { installment, cashbackMinor } = movement;
  const parts: ComponentChildren[] = [
    movement.aside,
    installment === null ? movement.detail : `parcela ${installment.k} de ${installment.n}`,
    invoiceMonth === null
      ? method?.name
      : `na fatura ${cardName}de ${monthLabelShort(invoiceMonth)}`,
    cashbackMinor !== null && `${brl(cashbackMinor)} de volta`,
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
  // Pelo tipo, e não por `isOutgoing`: a transferência não é saída, mas segue com o sinal dela.
  const income = bill.kind !== "invoice" && bill.item.kind === "income";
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
        <span
          data-testid="bill-support"
          class="block text-[13px] text-muted text-pretty break-words"
        >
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
          movement !== null && movement.aside !== null
            ? "text-muted"
            : income
              ? "text-income-fg"
              : ""
        }`}
      >
        {/* Sem "~": colado ao menos ("~−R$") lia como dois tis. A linha de apoio já diz. */}
        {approx && <span class="sr-only">aproximadamente </span>}
        {signedBRL(income ? minor : -minor, "always")}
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
