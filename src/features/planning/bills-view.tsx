import type { ComponentChildren } from "preact";
import { isCompleteCard, listCreditCards } from "../../domain/cards/card";
import { shiftDay } from "../../domain/dates/calendar";
import type { AppState } from "../../domain/model/app-state";
import type { PaymentMethod } from "../../domain/model/payment-method";
import type { Transaction } from "../../domain/model/transaction";
import {
  BILLS_DAYS,
  type Bill,
  type CardBill,
  cardBill,
  upcomingBills,
} from "../../domain/projections/bills";
import { nextMonthFreeMoney } from "../../domain/projections/free-money";
import { dayMonth } from "../../domain/projections/periods";
import { FreeMoneyCard } from "../dashboard/free-money";
import { Icon } from "../icons/icon";
import { signedBRL } from "../ui/money";
import { IconTile } from "../ui/tile";
import { BillRow } from "./bill-row";

export interface BillsViewProps {
  state: AppState;
  /** Já filtrados por `listTransactions`. */
  items: Transaction[];
  today: string;
  /** Conta comercial: só muda o texto do convite para cadastrar a receita. */
  business?: boolean;
  /** Faturas naquele cartão e mês; `null` abre a página sem escolher (cartão por completar). */
  onOpenInvoices: (cardId: string | null, month?: string) => void;
  onAddCard: () => void;
  onRegisterIncome: () => void;
  onEdit: (record: Transaction) => void;
}

const LIST = "divide-y divide-divider rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]";
const ROW = "hf-press flex min-h-16 w-full items-center gap-3 py-2.5 text-left";

/** O "~" da estimativa; o leitor de tela ouve "aproximadamente". */
function Approx() {
  return (
    <>
      <span class="sr-only">aproximadamente </span>
      <span aria-hidden="true" class="mr-px text-xs text-muted">
        ~
      </span>
    </>
  );
}

function Group({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section aria-label={title}>
      <h2 class="mb-2 text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
      {children}
    </section>
  );
}

/** "Vence 5 jan · fechada · 1 vencida não marcada", "Venceu 12 dez 2025", "Paga em 3 jan". */
function cardSupport(
  { invoice, status, amountMinor, otherOverdue }: CardBill,
  today: string,
): string {
  const others = `${otherOverdue} ${otherOverdue === 1 ? "vencida não marcada" : "vencidas não marcadas"}`;
  if (status === "overdue") {
    const year = invoice.dueOn.slice(0, 4);
    const due = `${dayMonth(invoice.dueOn)}${year === today.slice(0, 4) ? "" : ` ${year}`}`;
    return `Venceu ${due}${otherOverdue === 0 ? "" : ` · mais ${others}`}`;
  }
  if (status === "paid" && invoice.payment !== null) {
    return `Paga em ${dayMonth(invoice.payment.paidOn)}`;
  }
  const due = invoice.dueOn === today ? "Vence hoje" : `Vence ${dayMonth(invoice.dueOn)}`;
  const parts = [
    due,
    status === "rest" ? "falta pagar" : status === "open" ? "aberta" : "fechada",
    // Mais estorno que compra: sem a palavra, o valor com menos pareceria dívida.
    amountMinor < 0 && "crédito",
    otherOverdue > 0 && others,
  ];
  return parts.filter(Boolean).join(" · ");
}

function CardRow({
  card,
  bill,
  today,
  onOpen,
}: {
  card: PaymentMethod;
  bill: CardBill;
  today: string;
  onOpen: () => void;
}) {
  const paid = bill.status === "paid";
  return (
    <li>
      <button type="button" data-status={bill.status} onClick={onOpen} class={ROW}>
        <IconTile icon={card.icon} color={card.color} size={38} iconSize={20} />
        <span class="min-w-0 flex-1">
          <span class="line-clamp-2 text-[15px] font-medium break-words">{card.name}</span>
          <span class="block text-[13px] text-muted">{cardSupport(bill, today)}</span>
        </span>
        <span class="shrink-0 text-right">
          <span
            data-testid="card-amount"
            class={`hf-num block text-[15px] font-semibold whitespace-nowrap ${
              paid ? "text-income-fg" : ""
            }`}
          >
            {/* Aberta ainda recebe compras: o valor é estimativa. Vazia, o zero é
                exato; no crédito o "~" colaria no menos. */}
            {bill.status === "open" && bill.amountMinor > 0 && <Approx />}
            {paid ? "Paga" : signedBRL(bill.amountMinor)}
          </span>
          {bill.status === "overdue" && (
            <span class="block text-[13px] font-semibold text-expense-fg">Vencida</span>
          )}
        </span>
      </button>
    </li>
  );
}

/**
 * Planejar, Contas: o que sobra no mês que vem, os cartões e o que vence pela frente.
 *
 * Sem soma da lista de propósito: a compra futura no cartão está nela e também na fatura.
 */
export function BillsView({
  state,
  items,
  today,
  business,
  onOpenInvoices,
  onAddCard,
  onRegisterIncome,
  onEdit,
}: BillsViewProps) {
  const free = nextMonthFreeMoney(state, today);
  const showFree = free.incomeMinor > 0 || free.expenseMinor > 0;
  const cards = listCreditCards(state);
  const incomplete = cards.filter((card) => !isCompleteCard(card));
  const bills = upcomingBills(state, items, today);
  const limit = shiftDay(today, BILLS_DAYS);
  const near = bills.filter((bill) => bill.date <= limit);
  const later = bills.filter((bill) => bill.date > limit);

  function open(bill: Bill) {
    if (bill.kind === "invoice") onOpenInvoices(bill.invoice.cardId, bill.invoice.month);
    else if (bill.kind === "entry") onEdit(bill.item);
  }

  const list = (shown: Bill[]) => (
    <ul class={LIST}>
      {shown.map((bill) => (
        <BillRow
          key={
            bill.kind === "invoice"
              ? `${bill.invoice.cardId}-${bill.invoice.month}`
              : bill.kind === "entry"
                ? bill.item.id
                : `${bill.item.recurrenceId}-${bill.date}`
          }
          bill={bill}
          state={state}
          today={today}
          // A repetição ainda não foi gravada: não há lançamento para abrir.
          onOpen={bill.kind === "series" ? undefined : open}
        />
      ))}
    </ul>
  );

  return (
    <div class="mt-4 flex flex-col gap-6">
      {showFree && (
        <section>
          {/* O card tem título de nível 3; sem este, ele pularia direto do título da página. */}
          <h2 class="sr-only">Mês que vem</h2>
          <FreeMoneyCard free={free} business={business} onRegisterIncome={onRegisterIncome} />
        </section>
      )}

      <Group title="Cartões">
        <ul class={LIST}>
          {cards.map((card) => {
            const bill = cardBill(state, card, today);
            return (
              bill !== null && (
                <CardRow
                  key={card.id}
                  card={card}
                  bill={bill}
                  today={today}
                  onOpen={() => onOpenInvoices(card.id, bill.invoice.month)}
                />
              )
            );
          })}
          {incomplete.map((card) => (
            <li key={card.id}>
              <button type="button" onClick={() => onOpenInvoices(null)} class={ROW}>
                <IconTile icon={card.icon} color={card.color} size={38} iconSize={20} />
                <span class="min-w-0 flex-1">
                  <span class="line-clamp-2 text-[15px] font-medium break-words">{card.name}</span>
                  <span class="block text-[13px] text-muted">
                    Faltam dados para calcular a fatura
                  </span>
                </span>
                <Icon name="caret-right" size={16} class="shrink-0 text-muted" />
              </button>
            </li>
          ))}
          {incomplete.length === cards.length && (
            <li>
              <button type="button" onClick={onAddCard} class={ROW}>
                <IconTile icon="plus" color={null} size={38} iconSize={20} />
                <span class="min-w-0 flex-1">
                  <span class="block text-[15px] font-medium">Cadastrar cartão</span>
                  <span class="block text-[13px] text-muted">Para acompanhar as faturas aqui</span>
                </span>
                <Icon name="caret-right" size={16} class="shrink-0 text-muted" />
              </button>
            </li>
          )}
        </ul>
      </Group>

      <Group title={`Próximos ${BILLS_DAYS} dias`}>
        {near.length > 0 ? (
          list(near)
        ) : (
          <p data-testid="bills-empty" class="text-sm text-muted text-pretty">
            {later.length > 0
              ? `Nada nos próximos ${BILLS_DAYS} dias.`
              : "Nada por vir. Faturas, contas que se repetem e lançamentos com data futura aparecem aqui."}
          </p>
        )}
      </Group>

      {later.length > 0 && <Group title="Mais adiante">{list(later)}</Group>}
    </div>
  );
}
