import { useEffect, useRef, useState } from "preact/hooks";
import { isCompleteCard, listCreditCards } from "../../domain/cards/card";
import { cardInvoices, chargedMinor, type Invoice } from "../../domain/cards/invoice";
import { pendingCardGroups } from "../../domain/cards/migration";
import type { AppState } from "../../domain/model/app-state";
import {
  dayMonth,
  monthLabelLong,
  monthLabelShort,
  shortDate,
} from "../../domain/projections/periods";
import { cssVarForToken } from "../colors/color-token";
import { Button } from "../ui/button";
import { RadioChip, StatusChip } from "../ui/chip";
import { brl, Money, signedBRL } from "../ui/money";
import { PageHeader } from "../ui/page-header";
import { Segmented } from "../ui/segmented";
import { IconTile } from "../ui/tile";
import type { CardsStore } from "./store";

export interface InvoicesPageProps {
  state: AppState;
  today: string;
  onBack: () => void;
  /** Abre o ajuste dos cartões por completar. Sem ele, o aviso não tem ação. */
  onFixCards?: () => void;
  /** Abre o cadastro de formas de pagamento (criar o primeiro cartão). */
  onOpenPayments?: () => void;
  /** Sem a store não há como registrar nem desfazer o pagamento: a tela só mostra. */
  store?: Pick<CardsStore, "payInvoice" | "unpayInvoice">;
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

const STATUS_TEXT: Record<Invoice["status"], string> = {
  open: "aberta",
  closed: "fechada",
  overdue: "vencida",
  paid: "paga",
};

/** "Dez · aberta", "Nov · paga": o status vem do pagamento registrado, não do calendário. */
function chipLabel(invoice: Invoice): string {
  return `${capitalize(monthLabelShort(invoice.month))} · ${STATUS_TEXT[invoice.status]}`;
}

/**
 * Mês da fatura para o selo ("Novembro"). Mora no selo e não no título: com "✓ Paga" ao lado o
 * título "Nubank · fatura de novembro" cortava justo no mês ("fatura de d…").
 */
function invoiceMonthName(invoice: Invoice): string {
  const [name = ""] = monthLabelLong(invoice.month).split(" de ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Até aqui as abas cabem num segmentado; acima, viram chips com rolagem. */
const MAX_TABS = 3;

/** Janela em que o toque seguinte ainda conta como parte do mesmo toque. */
const DOUBLE_TAP_MS = 350;

const CARD = "rounded-3xl bg-surface shadow-[var(--hf-card-ring)]";

function PurchaseRow({
  item,
  state,
  today,
  first,
}: {
  item: Invoice["items"][number];
  state: AppState;
  today: string;
  first: boolean;
}) {
  const refund = item.kind === "income";
  const category = item.categoryId === null ? undefined : state.categories[item.categoryId];

  return (
    <li class="relative flex min-h-[68px] items-center gap-3 py-3">
      {!first && <span aria-hidden="true" class="absolute inset-x-0 top-0 h-px bg-divider" />}
      <IconTile
        shape="circle"
        icon={category?.icon ?? "tag"}
        color={category?.color ?? null}
        size={40}
        iconSize={20}
      />
      <span class="min-w-0 flex-1">
        {/* Duas linhas, como na lista do Início: o valor com sinal e centavos ao lado cortava a
            descrição em 12 a 15 letras (#162). */}
        <span class="line-clamp-2 text-[15px] font-medium break-words">{item.description}</span>
        {/* A data vem antes: se a linha cortar, corta o nome da categoria, não o dia da compra. */}
        <span class="mt-0.5 line-clamp-2 text-[13px] text-muted">
          {shortDate(item.occurredOn, today)} · {category?.name ?? "Sem categoria"}
        </span>
      </span>
      <span class={`hf-num shrink-0 text-[15px] font-semibold ${refund ? "text-income-fg" : ""}`}>
        {signedBRL(refund ? item.amountMinor : -item.amountMinor, "always")}
      </span>
    </li>
  );
}

/**
 * Faturas dos cartões, calculadas dos lançamentos: uma aba por cartão, um chip por
 * fatura (a aberta, rotulada como estimativa, e as anteriores) e, embaixo, a
 * fatura escolhida com as compras. Cartão por completar não tem fatura — não há
 * fechamento para decidir de qual ela é — e aparece à parte com o caminho
 * para completá-lo.
 *
 * Da prancha ficam de fora o limite, o "ainda entra" e a "prevista no fechamento":
 * o app não guarda limite nem projeta o que ainda vai entrar.
 */
export function InvoicesPage({
  state,
  today,
  onBack,
  onFixCards,
  onOpenPayments,
  store,
}: InvoicesPageProps) {
  const cards = listCreditCards(state);
  const complete = cards.filter(isCompleteCard);
  const incomplete = cards.filter((card) => !isCompleteCard(card));
  const pending = pendingCardGroups(state).reduce(
    (sum, group) => sum + group.transactions.length,
    0,
  );
  const [cardId, setCardId] = useState<string | null>(null);
  // Por cartão: trocar de aba e voltar reabre a fatura que se olhava.
  const [months, setMonths] = useState<Readonly<Record<string, string>>>({});

  const card = complete.find((item) => item.id === cardId) ?? complete[0];
  const invoices = card === undefined ? [] : cardInvoices(state, card, today);
  // A primeira é a aberta (a mais recente): é a que se consulta.
  const invoice = invoices.find((item) => item.month === months[card?.id ?? ""]) ?? invoices[0];
  const charged = invoice === undefined ? 0 : chargedMinor(invoice, today);
  const isPaid = invoice !== undefined && invoice.payment !== null;

  // O selo e a linha "Paga em" só entram com movimento quando a fatura que está na tela muda;
  // abrir a página ou trocar de fatura mostra outra, e não uma mudança.
  const shown = `${card?.id}:${invoice?.month}`;
  const seen = useRef({ shown, isPaid, justPaid: false });
  if (seen.current.shown !== shown) seen.current = { shown, isPaid, justPaid: false };
  else if (seen.current.isPaid !== isPaid) seen.current = { shown, isPaid, justPaid: isPaid };
  const enter = seen.current.justPaid ? "hf-disclose" : "";

  // Ref, e não `disabled`: ignora o segundo toque mesmo no mesmo quadro, sem apagar o botão.
  const busy = useRef(false);
  const payButton = useRef<HTMLDivElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  // O botão tocado sai da tela quando a gravação chega: sem isto o foco cairia no <body>.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    const next = isPaid ? undoButton.current : payButton.current?.querySelector("button");
    next?.focus({ preventScroll: true });
  }, [isPaid]);

  async function change(work: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    refocus.current = true;
    try {
      await work();
      // No fim da página o cartão encolhe e "Desfazer" encosta em onde "Marcar como paga"
      // estava: o segundo toque de um toque duplo desfaria o que o primeiro fez.
      await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
    } catch {
      // Nada mudou na fatura; o motivo já está na faixa de erro do app.
      refocus.current = false;
    } finally {
      busy.current = false;
    }
  }

  return (
    <section aria-label="Faturas">
      <PageHeader title="Faturas" subtitle="Compras por fatura de cada cartão" onBack={onBack} />

      <div class="mt-2 flex flex-col gap-3">
        {pending > 0 && (
          <div
            role="status"
            data-testid="cards-pending"
            class="rounded-[20px] bg-accent-900 px-4 py-3.5 text-accent-200"
          >
            <p class="text-[15px] font-semibold">
              {pending === 1
                ? "1 lançamento em cartão por completar"
                : `${pending} lançamentos em cartões por completar`}
            </p>
            <p class="mt-0.5 text-[13px] opacity-85">
              Escolha a qual cartão eles pertencem para entrarem na fatura certa.
            </p>
            {onFixCards !== undefined && (
              <button
                type="button"
                onClick={onFixCards}
                class="hf-press mt-2 inline-flex h-9 items-center rounded-full bg-highlight px-3.5
                  text-sm font-semibold text-on-highlight"
              >
                Migrar cartões
              </button>
            )}
          </div>
        )}

        {complete.length === 0 && (
          <div class={`${CARD} p-4`}>
            <p class="text-[15px] font-semibold">Nenhum cartão cadastrado</p>
            <p class="mt-1 text-sm text-muted">
              Cadastre um cartão de crédito com banco, fechamento e vencimento para ver as faturas.
            </p>
            {onOpenPayments !== undefined && (
              <button
                type="button"
                onClick={onOpenPayments}
                class="hf-press mt-3 inline-flex h-9 items-center rounded-full bg-surface-2 px-3.5
                  text-sm font-semibold text-fg"
              >
                Cadastrar cartão
              </button>
            )}
          </div>
        )}

        {complete.length > MAX_TABS && card !== undefined && (
          // Quatro cartões ou mais não cabem num segmentado em 390px: fila de chips que rola.
          <fieldset aria-label="Cartão">
            <legend class="sr-only">Cartão</legend>
            <div class="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {complete.map((item) => (
                <RadioChip
                  key={item.id}
                  name="invoice-card"
                  value={item.id}
                  checked={item.id === card.id}
                  onSelect={() => setCardId(item.id)}
                >
                  {item.name}
                </RadioChip>
              ))}
            </div>
          </fieldset>
        )}

        {complete.length > 1 && complete.length <= MAX_TABS && card !== undefined && (
          <Segmented
            name="invoice-card"
            legend="Cartão"
            options={complete.map((item) => ({ value: item.id, label: item.name }))}
            value={card.id}
            onChange={setCardId}
          />
        )}

        {card !== undefined && invoice !== undefined && (
          <>
            <fieldset aria-label="Faturas do cartão">
              <legend class="sr-only">Faturas de {card.name}</legend>
              <div class="flex gap-2 overflow-x-auto pb-1">
                {invoices.map((item) => (
                  <RadioChip
                    key={item.month}
                    name="invoice-month"
                    value={item.month}
                    checked={item.month === invoice.month}
                    onSelect={() => setMonths((now) => ({ ...now, [card.id]: item.month }))}
                  >
                    {chipLabel(item)}
                  </RadioChip>
                ))}
              </div>
            </fieldset>

            <section
              aria-label={card.name}
              data-testid="card-invoices"
              class={`${CARD} flex flex-col gap-3 p-[18px]`}
            >
              <div class="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  data-testid="card-mark"
                  class="size-3 shrink-0 rounded-[4px]"
                  style={{ backgroundColor: cssVarForToken(card.color) }}
                />
                <h2 class="min-h-7 min-w-0 flex-1 truncate text-[15px] leading-7 font-semibold">
                  {card.name}
                </h2>
                <span class="shrink-0">
                  <StatusChip tone="outline">{invoiceMonthName(invoice)}</StatusChip>
                </span>
                {invoice.status === "overdue" && <StatusChip tone="danger">Vencida</StatusChip>}
                {invoice.status === "paid" && (
                  <span class={`shrink-0 ${enter}`.trim()}>
                    <StatusChip tone="ok" icon="check">
                      Paga
                    </StatusChip>
                  </span>
                )}
              </div>
              <div data-testid="invoice" data-status={invoice.status}>
                <Money minor={invoice.totalMinor} size={34} />
              </div>
              {/*
                Junto do valor, e não no lugar do botão: ali o segundo toque de um toque duplo em
                "Marcar como paga" cairia em "Desfazer".
              */}
              {invoice.payment !== null && (
                <div
                  data-testid="invoice-paid"
                  class={`flex items-center gap-3 rounded-[14px] bg-surface-2 py-1.5 pr-1.5 pl-3 ${enter}`.trim()}
                >
                  <div class="min-w-0 flex-1">
                    <p class="text-[15px] font-medium">
                      Paga em {dayMonth(invoice.payment.paidOn)}
                    </p>
                    <p class="text-[13px] text-muted">
                      <span class="hf-num">{brl(invoice.payment.amountMinor)}</span>
                      {charged !== invoice.payment.amountMinor && (
                        <>
                          {" · "}
                          <span class="hf-num">
                            {brl(Math.abs(charged - invoice.payment.amountMinor))}
                          </span>{" "}
                          {charged > invoice.payment.amountMinor ? "a menos" : "a mais"} que o total
                          calculado
                        </>
                      )}
                      {/* A compra futura está no total acima, mas não no que se pagou. */}
                      {invoice.totalMinor > charged && (
                        <>
                          {" · "}
                          <span class="hf-num">{brl(invoice.totalMinor - charged)}</span> ainda vem
                        </>
                      )}
                    </p>
                  </div>
                  {store !== undefined && (
                    <button
                      ref={undoButton}
                      type="button"
                      aria-label="Desfazer pagamento"
                      onClick={() => void change(() => store.unpayInvoice(card.id, invoice.month))}
                      class="hf-press min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold
                        text-accent-300"
                    >
                      Desfazer
                    </button>
                  )}
                </div>
              )}
              <div class="grid grid-cols-2 gap-2.5">
                <div class="rounded-[14px] bg-surface-2 px-3 py-2.5">
                  <p class="text-xs text-muted">Fecha</p>
                  <p class="text-[15px] font-semibold">{shortDate(invoice.closesOn, today)}</p>
                </div>
                <div class="rounded-[14px] bg-surface-2 px-3 py-2.5">
                  <p class="text-xs text-muted">Vence</p>
                  <p class="text-[15px] font-semibold">{shortDate(invoice.dueOn, today)}</p>
                </div>
              </div>
              {/* O valor aberto muda a cada compra e ainda não é o que o banco fecha. */}
              {invoice.status === "open" && (
                <p data-testid="invoice-estimate" class="text-[13px] text-muted">
                  Estimativa, pode mudar até o fechamento
                </p>
              )}
              {store !== undefined && !isPaid && charged > 0 && (
                <div ref={payButton} class="flex flex-col">
                  <Button
                    icon="check"
                    iconSide="left"
                    onClick={() =>
                      void change(() =>
                        store.payInvoice(card.id, invoice.month, {
                          amountMinor: charged,
                          paidOn: today,
                        }),
                      )
                    }
                  >
                    Marcar como paga
                  </Button>
                  <p class="mt-2 text-center text-[13px] text-muted text-pretty">
                    O saldo não muda: cada compra já foi descontada no dia dela.
                  </p>
                </div>
              )}
            </section>

            <div class="mx-1 mt-2 flex items-baseline justify-between">
              <h3 class="text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
                Compras nesta fatura
              </h3>
              <span class="hf-num text-[13px] text-muted">{invoice.items.length}</span>
            </div>
            {invoice.items.length === 0 ? (
              <p class="mx-1 text-sm text-muted">Nenhuma compra nesta fatura ainda.</p>
            ) : (
              <ul
                aria-label={`Compras da fatura de ${monthLabelShort(invoice.month)}`}
                class="rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]"
              >
                {invoice.items.map((item, index) => (
                  <PurchaseRow
                    key={item.id}
                    item={item}
                    state={state}
                    today={today}
                    first={index === 0}
                  />
                ))}
              </ul>
            )}
          </>
        )}

        {incomplete.length > 0 && (
          <p class="mx-1 text-[13px] text-muted">
            Sem fatura por falta de dados: {incomplete.map((item) => item.name).join(", ")}.
            {onOpenPayments !== undefined && (
              <>
                {" "}
                <button
                  type="button"
                  onClick={onOpenPayments}
                  class="hf-press font-semibold text-accent-300"
                >
                  Completar em Formas de pagamento
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
