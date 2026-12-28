import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { budgetAlerts, budgetReport } from "../../domain/budgets/status";
import { cardDebtMinor } from "../../domain/cards/open-bills";
import type { AppState } from "../../domain/model/app-state";
import type { Book } from "../../domain/model/book";
import type { Transaction, TransactionKind } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { type Bill, isOutgoing, upcomingBills } from "../../domain/projections/bills";
import { filterByMonth } from "../../domain/projections/breakdown";
import { estimatedTotals, pendingEstimates } from "../../domain/projections/estimates";
import { futureDatedMinor } from "../../domain/projections/future-dated";
import { categoryBreakdown } from "../../domain/projections/insights";
import { monthLabelLong, monthOf } from "../../domain/projections/periods";
import { totals } from "../../domain/projections/selectors";
import { uncategorized } from "../../domain/projections/uncategorized";
import { balanceBreakdown } from "../../domain/reserves/balances";
import { BookSwitchButton } from "../books/book-switch";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { BillRow } from "../planning/bill-row";
import { hideValues } from "../privacy/privacy";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { Avatar } from "../profile/avatar-view";
import { TransactionList } from "../transactions/transaction-list";
import { GrowFill } from "../ui/grow-fill";
import { Modal } from "../ui/modal";
import { brl, FitAmount, Money } from "../ui/money";
import { AttentionList } from "./attention-list";
import { BalanceSheet } from "./balance-sheet";

export interface HomePageProps {
  /** Já ordenados por `listTransactions`, de todos os meses. */
  items: Transaction[];
  state: AppState;
  profile: User | null;
  today: string;
  onCompose: (kind: TransactionKind) => void;
  onImport: () => void;
  onEdit: (record: Transaction) => void;
  /** Lançamento que acabou de ser salvo, destacado uma vez na lista. */
  freshId?: string | null;
  /**
   * O boot já terminou. Antes dele, a materialização e a fusão dos padrões mudam o saldo, as
   * pendências e a barra sem que ninguém tenha feito nada: animar seria contar uma mudança que
   * não houve.
   */
  live?: boolean;
  /** Abre a confirmação de valor de uma estimativa. */
  onConfirm: (record: Transaction) => void;
  /** Ajustes não têm lugar na barra: o avatar é o caminho. */
  onOpenSettings: () => void;
  onOpenStatement: () => void;
  /** Planejar, em Contas. */
  onOpenBills: () => void;
  /** Faturas naquele cartão e mês, pela linha da fatura em "Próximas contas". */
  onOpenInvoices: (cardId: string, month: string) => void;
  onOpenSummary: () => void;
  /** Abre a fila de lançamentos sem categoria. Sem ele, a pendência não aparece. */
  onClassify?: () => void;
  /** Abre o ajuste de saldo. Sem ele, a ação some do sheet do saldo. */
  onAdjustBalance?: () => void;
  /** Abre os limites. Sem ele, o aviso de limite em risco não aparece. */
  onOpenBudgets?: () => void;
  /** A conta em que a pessoa está. Sem ele vale a pessoal. */
  book?: Book;
  /** Nome do negócio, na etiqueta da conta comercial. */
  businessName?: string | null;
  businessIcon?: string | null;
  /**
   * Troca de conta (ou abre o assistente, se ainda não há conta comercial). Sem ele,
   * o botão não aparece.
   */
  onSwitchBook?: () => void;
  /** "7 dez." quando a última sincronização tem mais de um dia; `null` = em dia ou sem hub. */
  staleSync?: string | null;
  /** Faixa logo abaixo do cabeçalho (aviso de versão nova), como na prancha. */
  banner?: ComponentChildren;
}

/** "setembro": nome do mês, sem o ano. */
function monthName(month: string): string {
  return monthLabelLong(month).split(" ")[0] ?? "";
}

/** Quantas categorias cabem na barra e na legenda em 360 px. */
const TOP_CATEGORIES = 3;
/** Lançamentos e contas por vir: o resto mora no Extrato e em Planejar. */
const SHORT_LIST = 3;
/** Largura de cada valor da legenda em 360 px: um terço do cartão, menos as folgas. */
const LEGEND_PX = 90;

const CARD = "rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]";

/**
 * O "Podemos gastar". Quando o valor muda com a tela aberta, o novo entra de cima se
 * diminuiu e de baixo se aumentou; contar de um ao outro mostraria saldos que nunca existiram.
 *
 * Com "Ocultar valores" nada se move, porque a direção contaria se subiu ou desceu. A mudança
 * de então é esquecida, e não guardada: mostrar de novo não pode repetir o movimento. Trocar
 * de conta remonta a página (`key`), então o saldo da outra conta também não anima.
 *
 * `late`: o valor mudou no mesmo instante em que o sheet do lançamento começou a fechar.
 */
function Balance({ minor, late, live }: { minor: number; late: boolean; live: boolean }) {
  const hidden = hideValues.value;
  const last = useRef<{ minor: number; n: number; change?: "down" | "up" }>({ minor, n: 0 });
  if (last.current.minor !== minor && !live) {
    last.current = { minor, n: last.current.n };
  } else if (last.current.minor !== minor) {
    const change = minor < last.current.minor ? "down" : "up";
    last.current = { minor, n: last.current.n + 1, change };
  }
  if (hidden) last.current.change = undefined;

  // `key` nova a cada mudança: a animação roda na inserção, então dois gastos seguidos tocam duas.
  return (
    <span
      key={last.current.n}
      data-change={last.current.change}
      data-late={late ? "true" : undefined}
      class="hf-change inline-block"
    >
      <Money minor={minor} size={44} fit testId="total-balance" />
    </span>
  );
}

/**
 * "Gastamos em dezembro": a despesa do mês e para onde ela foi, numa barra só. O cartão inteiro
 * abre o Resumo, que tem o que entrou e a comparação com o mês anterior.
 *
 * As categorias substituem a barra receita × despesa por cartão: a pergunta desta tela é a
 * direção do gasto, e o cartão já aparece no que foi descontado do disponível. A divisão
 * por pessoa fica no Resumo como "Quem lançou": o dado não diz quem gastou.
 */
function MonthCard({
  items,
  state,
  today,
  live,
  onOpen,
}: {
  items: Transaction[];
  state: AppState;
  today: string;
  live: boolean;
  onOpen: () => void;
}) {
  const month = monthOf(today);
  const monthItems = filterByMonth(items, month);
  const summary = totals(monthItems);
  // Só despesa, como o total acima: com a receita junto, "Gastamos R$ 0,00" incluiria R$ 200,00.
  const estimatedMinor = estimatedTotals(monthItems).expenseMinor;
  const futureMinor = futureDatedMinor(
    items.filter((item) => item.kind === "expense"),
    today,
  );
  const top = categoryBreakdown(monthItems, state).slice(0, TOP_CATEGORIES);
  let reach = 0;
  const layers = top.map((row) => {
    reach += row.share;
    return { color: row.color, reach };
  });

  return (
    <section aria-label={`Resumo de ${monthName(month)}`} class="mt-1.5">
      <button type="button" onClick={onOpen} class={`hf-press block w-full py-4 text-left ${CARD}`}>
        <span class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 text-[15px] text-muted">Gastamos em {monthName(month)}</span>
          <span data-testid="month-expense" class="hf-num shrink-0 text-[15px] font-semibold">
            {brl(summary.expenseMinor)}
          </span>
        </span>
        {top.length > 0 && (
          <>
            {/*
              Camadas, e não pedaços lado a lado: cada uma vai do começo da barra até onde a soma
              chega, e a menor fica por cima. Assim cada divisa anda por `transform`, sem mexer na
              largura de ninguém. A borda na cor do cartão é o vão entre elas.
            */}
            <span
              aria-hidden="true"
              class="relative mt-3 block h-2 overflow-hidden rounded-full bg-surface-3"
            >
              {layers.reverse().map((layer, index) => (
                <span key={layers.length - index} class="absolute inset-0">
                  <GrowFill
                    share={layer.reach}
                    color={cssVarForToken(layer.color)}
                    live={live}
                    class="rounded-none! border-r-[3px] border-surface"
                  />
                </span>
              ))}
            </span>
            <span class="mt-2.5 grid grid-cols-[repeat(3,minmax(0,auto))] justify-between gap-x-2 text-[13px]">
              {top.map((row) => (
                <span key={row.id ?? "none"} data-testid="top-category" class="min-w-0">
                  <span class="flex items-center gap-1.5 text-muted">
                    <span
                      aria-hidden="true"
                      class="size-[7px] shrink-0 rounded-full"
                      style={{ backgroundColor: cssVarForToken(row.color) }}
                    />
                    <span class="min-w-0 truncate">{row.name}</span>
                  </span>{" "}
                  <FitAmount
                    minor={row.amountMinor}
                    size={13}
                    widthPx={LEGEND_PX}
                    class="font-medium"
                  />
                </span>
              ))}
            </span>
          </>
        )}
        {futureMinor > 0 && (
          <span data-testid="month-future" class="mt-2.5 block text-[13px] text-muted">
            Inclui <span class="hf-num">{brl(futureMinor)}</span> com data futura
          </span>
        )}
        {/*
          Os números acima já contam as estimativas — o mês "fecha" com elas. A
          linha só diz quanto disso ainda é palpite.
        */}
        {estimatedMinor > 0 && (
          <span data-testid="month-estimated" class="mt-2.5 block text-[13px] text-muted">
            Inclui <span class="hf-num">~{brl(estimatedMinor)}</span> estimado
          </span>
        )}
      </button>
    </section>
  );
}

/** Título com o caminho para a lista completa. Recebe o foco de quem resolve a última pendência. */
function Heading({
  title,
  action,
  onAction,
}: {
  title: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div class="flex items-center justify-between gap-3 pt-3">
      <h2 tabIndex={-1} class="text-[17px] font-semibold tracking-[-0.01em]">
        {title}
      </h2>
      <button
        type="button"
        onClick={onAction}
        class="hf-press -mr-2 inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold
          text-accent-300"
      >
        {action}
      </button>
    </div>
  );
}

function billKey(bill: Bill): string {
  if (bill.kind === "invoice") return `${bill.invoice.cardId}-${bill.invoice.month}`;
  return bill.kind === "entry" ? bill.item.id : `${bill.item.recurrenceId}-${bill.date}`;
}

/**
 * Início: quanto dá para gastar, o que precisa de uma decisão agora, o que acabou de acontecer
 * e o que vem em seguida. A lista completa mora no Extrato; o que é do mês, em Planejar.
 */
export function HomePage({
  items,
  state,
  profile,
  today,
  freshId = null,
  live = true,
  onCompose,
  onImport,
  onEdit,
  onConfirm,
  onOpenSettings,
  onOpenStatement,
  onOpenBills,
  onOpenInvoices,
  onOpenSummary,
  onClassify,
  onAdjustBalance,
  onOpenBudgets,
  book = "personal",
  businessName = null,
  businessIcon = null,
  onSwitchBook,
  staleSync = null,
  banner,
}: HomePageProps) {
  // O que está nas reservas não é para gastar: contá-lo aqui de novo mostraria
  // o mesmo dinheiro em dois lugares (saldo e reserva) e o saldo pareceria maior
  // do que realmente se pode usar.
  const parts = balanceBreakdown(state, today);
  const cardDebt = cardDebtMinor(state, today);
  const balanceLabel = book === "business" ? "Disponível" : "Podemos gastar";
  const [explaining, setExplaining] = useState(false);
  const adjusting = useRef(false);

  // O efeito do Modal, que é filho, roda antes deste: o sheet já fechou e devolveu o foco quando o
  // do ajuste abre. Os dois na mesma atualização deixariam o `close()` do primeiro tirar o foco do
  // segundo.
  useEffect(() => {
    if (explaining || !adjusting.current) return;
    adjusting.current = false;
    onAdjustBalance?.();
  }, [explaining]);

  const atRisk = budgetAlerts(budgetReport(items, state, monthOf(today)).rows);
  // Até hoje: o que ainda vem tem a lista própria, logo abaixo.
  const recent = items.filter((item) => item.occurredOn <= today).slice(0, SHORT_LIST);
  const bills = upcomingBills(state, items, today).filter(isOutgoing).slice(0, SHORT_LIST);

  function openBill(bill: Bill) {
    if (bill.kind === "invoice") onOpenInvoices(bill.invoice.cardId, bill.invoice.month);
    // Lançamento já gravado abre a edição, como em Planejar: em Contas a pessoa o procuraria de novo.
    else if (bill.kind === "entry") onEdit(bill.item);
  }

  return (
    <>
      <h1 class="sr-only">Início</h1>
      <header class="flex items-center gap-2.5">
        <button
          type="button"
          aria-label="Perfil e ajustes"
          onClick={onOpenSettings}
          class="hf-press shrink-0 rounded-full"
        >
          {profile !== null ? (
            <Avatar name={profile.name} color={profile.color} avatar={profile.avatar} size={44} />
          ) : (
            // Sem perfil o botão fica: é o único caminho para os Ajustes.
            <span class="grid size-11 place-items-center rounded-full bg-surface shadow-[var(--hf-card-ring)]">
              <Icon name="user" size={20} />
            </span>
          )}
        </button>
        <div class="flex min-w-0 flex-1">
          {onSwitchBook !== undefined && (
            <BookSwitchButton
              book={book}
              onSwitch={onSwitchBook}
              businessName={businessName}
              icon={businessIcon}
            />
          )}
        </div>
        <PrivacyToggle />
      </header>

      {banner !== undefined && banner !== false && <div class="mt-4">{banner}</div>}

      <button
        type="button"
        aria-haspopup="dialog"
        data-balance=""
        onClick={() => setExplaining(true)}
        class="hf-press mt-5 block w-full text-left"
      >
        <span class="block text-[15px] text-muted">{balanceLabel}</span>{" "}
        <span class="mt-0.5 block">
          <Balance minor={parts.availableMinor} late={freshId !== null} live={live} />
        </span>
      </button>
      {/* O sheet mora dentro do <main>, onde começa o arraste entre abas: parado aqui, deslizar
          sobre ele não troca de tela por baixo. */}
      <div onPointerDown={(event) => event.stopPropagation()}>
        <Modal
          open={explaining}
          title="De onde vem este valor"
          onClose={() => setExplaining(false)}
        >
          {explaining && (
            <BalanceSheet
              parts={parts}
              totalLabel={balanceLabel}
              onAdjust={
                onAdjustBalance === undefined
                  ? undefined
                  : () => {
                      adjusting.current = true;
                      setExplaining(false);
                    }
              }
              onClose={() => setExplaining(false)}
            />
          )}
        </Modal>
      </div>
      {/* Explica por que o número difere do banco: a compra no cartão já saiu daqui. */}
      {cardDebt > 0 && (
        <button
          type="button"
          onClick={onOpenBills}
          data-testid="card-debt"
          class="hf-press inline-flex min-h-11 items-center gap-1 text-left text-[13px] text-muted"
        >
          <span>
            Já descontados <span class="hf-num">{brl(cardDebt)}</span> do cartão a pagar
          </span>
          <Icon name="caret-right" size={14} />
        </button>
      )}
      {staleSync !== null && (
        <p data-testid="stale-sync" class="pb-1.5 text-[13px] text-muted">
          Última sincronização: {staleSync}
        </p>
      )}

      {items.length > 0 && (
        <MonthCard items={items} state={state} today={today} live={live} onOpen={onOpenSummary} />
      )}

      <AttentionList
        state={state}
        pending={pendingEstimates(state)}
        loose={onClassify === undefined ? [] : uncategorized(items, state)}
        atRisk={onOpenBudgets === undefined ? [] : atRisk}
        live={live}
        onConfirm={onConfirm}
        onClassify={onClassify}
        onOpenBudgets={onOpenBudgets}
      />

      {items.length === 0 && (
        <>
          <button
            type="button"
            onClick={onImport}
            class="hf-press mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-lg border
              border-divider text-sm text-fg/75 hover:bg-fg/[0.05]"
          >
            <Icon name="file-pdf" size={16} />
            Importar fatura ou extrato
          </button>
          <TransactionList
            items={items}
            state={state}
            today={today}
            currentUserId={profile?.id ?? null}
            onEdit={onEdit}
            onCompose={() => onCompose("expense")}
          />
        </>
      )}

      {/* Só com data futura não há "últimos", e o convite do primeiro lançamento mentiria. */}
      {recent.length > 0 && (
        <section aria-label="Últimos lançamentos">
          <Heading title="Últimos lançamentos" action="Ver extrato" onAction={onOpenStatement} />
          <div class={CARD}>
            <TransactionList
              flat
              class=""
              still
              items={recent}
              state={state}
              today={today}
              currentUserId={profile?.id ?? null}
              freshId={freshId}
              onEdit={onEdit}
            />
          </div>
        </section>
      )}

      {bills.length > 0 && (
        <section aria-label="Próximas contas">
          <Heading title="Próximas contas" action="Ver todas" onAction={onOpenBills} />
          <ul class={`divide-y divide-divider ${CARD}`}>
            {bills.map((bill) => (
              <BillRow
                key={billKey(bill)}
                bill={bill}
                state={state}
                today={today}
                // A repetição ainda não foi gravada: não há o que abrir.
                onOpen={bill.kind === "series" ? undefined : openBill}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
