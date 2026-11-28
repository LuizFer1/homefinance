import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { FREQUENCY_LABELS, type RecurrenceFrequency } from "../../domain/model/recurrence";
import { NEUTRAL_TOKEN } from "../../domain/model/tokens";
import { REPORT_STATE_LABELS, type Transaction } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { dayHeading } from "../../domain/projections/periods";
import {
  type DayGroup,
  findCategory,
  findUser,
  groupByDay,
  resolveCategoryName,
  resolvePaymentMethodName,
} from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";
import { brl, signedBRL } from "../ui/money";
import { AuthorBadge, CircleTile } from "./pick-parts";

export interface TransactionListProps {
  /** Já filtrados e ordenados por `listTransactions`. */
  items: Transaction[];
  /** Para resolver categoria, forma de pagamento e autor, inclusive os apagados. */
  state: AppState;
  /** Data de hoje em 'YYYY-MM-DD', para os rótulos "Hoje" e "Ontem". */
  today: string;
  /** Perfil deste aparelho: o autor dele aparece como "Você". */
  currentUserId: Ulid | null;
  onEdit: (record: Transaction) => void;
  /** Abre o novo lançamento. Sem ele, o estado vazio não mostra o botão. */
  onCompose?: () => void;
}

/**
 * Ícone de quem não tem categoria.
 *
 * Cai no eixo receita/despesa em vez de num genérico: é a única coisa que se
 * sabe do lançamento sem categoria.
 */
function fallbackIcon(kind: Transaction["kind"]): string {
  return kind === "income" ? "banknote" : "receipt";
}

function metadata(state: AppState, item: Transaction): string {
  return [
    item.categoryId !== null ? resolveCategoryName(state, item.categoryId) : null,
    item.paymentMethodId !== null ? resolvePaymentMethodName(state, item.paymentMethodId) : null,
    item.cashbackMinor !== null ? `${brl(item.cashbackMinor)} de volta` : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

/**
 * "Você" para o próprio perfil, primeiro nome para os demais.
 *
 * "Você" vale também na casa de uma pessoa só: a linha não muda de forma quando
 * alguém entra depois.
 */
export function authorLabel(author: User, currentUserId: Ulid | null): string {
  if (author.id === currentUserId) return "Você";
  return author.name.trim().split(/\s+/)[0] || "?";
}

/** Rótulo da tag de recorrente: a frequência da série ("Mensal"). */
function repeatLabel(state: AppState, item: Transaction): string {
  const series = item.recurrenceId === null ? undefined : state.recurrences[item.recurrenceId];
  const frequency = series?.frequency;
  return frequency !== undefined && Object.hasOwn(FREQUENCY_LABELS, frequency)
    ? FREQUENCY_LABELS[frequency as RecurrenceFrequency]
    : "Recorrente";
}

function DayHeading({ group, today }: { group: DayGroup; today: string }) {
  const balance = group.totals.balanceMinor;

  return (
    <div class="flex items-baseline justify-between gap-3 px-1">
      <h3 class="text-[13px] font-semibold text-muted">{dayHeading(group.date, today)}</h3>
      <span
        data-testid="day-total"
        class={`hf-num text-[13px] font-semibold ${balance > 0 ? "text-income-fg" : "text-muted"}`}
      >
        {signedBRL(balance, "always")}
      </span>
    </div>
  );
}

const TAG = "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold";

function Row({
  item,
  state,
  currentUserId,
  onEdit,
}: {
  item: Transaction;
  state: AppState;
  currentUserId: Ulid | null;
  onEdit: (record: Transaction) => void;
}) {
  const category = findCategory(state, item.categoryId);
  const author = findUser(state, item.userId);
  const detail = metadata(state, item);
  const income = item.kind === "income";
  const reportState =
    item.reportState === "transfer" || item.reportState === "hidden" ? item.reportState : null;

  return (
    /*
      Entrada da linha. Sem stagger de propósito: no uso real entra uma linha de
      cada vez, logo depois de o sheet fechar.
    */
    <li class="border-b border-divider transition-[opacity,translate] duration-200 ease-out-soft last:border-b-0 starting:-translate-y-1 starting:opacity-0">
      {/* A linha inteira é o alvo de editar, e excluir mora dentro da edição. */}
      <button
        type="button"
        aria-label={`Editar ${item.description}`}
        onClick={() => onEdit(item)}
        class="hf-press flex min-h-[68px] w-full items-center gap-3 py-3 text-left"
      >
        {/*
          O tile diz a categoria; o selo no canto diz quem lançou. Categoria
          apagada não empresta ícone nem cor: cai no ícone do tipo, neutro.
        */}
        <span class="relative block shrink-0">
          <CircleTile
            icon={category?.icon ?? fallbackIcon(item.kind)}
            color={category?.color ?? NEUTRAL_TOKEN}
          />
          <AuthorBadge
            name={author?.name ?? "?"}
            color={author?.color ?? NEUTRAL_TOKEN}
            avatar={author?.avatar ?? null}
          />
        </span>

        <span class="min-w-0 flex-1">
          <span class="block truncate text-[15px] font-medium">{item.description}</span>
          {/*
            Selos e meta na mesma linha, como "Transferência" na prancha: o
            título fica com a largura toda. Sem categoria nem forma a meta some:
            "Sem categoria · Sem forma" em toda linha seria ruído.
          */}
          {(item.recurrenceId !== null ||
            item.estimated === true ||
            reportState !== null ||
            detail !== "") && (
            <span class="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
              {item.recurrenceId !== null && (
                <span class={`${TAG} inline-flex items-center gap-1 bg-accent-900 text-accent-200`}>
                  <Icon name="repeat" size={10} />
                  {repeatLabel(state, item)}
                </span>
              )}
              {item.estimated === true && (
                <span class={`${TAG} bg-surface-3 text-muted`}>Estimado</span>
              )}
              {reportState !== null && (
                <span data-testid="report-state" class={`${TAG} bg-surface-3 text-muted`}>
                  {REPORT_STATE_LABELS[reportState]}
                </span>
              )}
              {detail !== "" && <span class="truncate">{detail}</span>}
            </span>
          )}
        </span>

        <span class="flex shrink-0 flex-col items-end gap-0.5">
          {/* Verde só na receita: num diário de gastos a despesa é a regra. */}
          <span
            class={`hf-num text-[15px] font-semibold ${
              reportState !== null ? "text-muted" : income ? "text-income-fg" : "text-fg"
            }`}
          >
            {/* "~" na estimativa: o número está no saldo, mas ainda é palpite. */}
            {item.estimated === true && (
              <>
                <span class="sr-only">aproximadamente </span>
                <span aria-hidden="true">~</span>
              </>
            )}
            {signedBRL(income ? item.amountMinor : -item.amountMinor, "always")}
          </span>
          {/*
            O selo é só a inicial e fica fora da árvore de acessibilidade: o nome
            segue disponível ao leitor de tela. Sem autor (histórico antigo)
            não há nome a mostrar.
          */}
          {author !== null && (
            <span data-testid="author-name" class="sr-only">
              {authorLabel(author, currentUserId)}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

export function TransactionList({
  items,
  state,
  today,
  currentUserId,
  onEdit,
  onCompose,
}: TransactionListProps) {
  if (items.length === 0) {
    return (
      <section
        aria-label="Lançamentos"
        class="mt-4 flex flex-col items-center gap-2.5 rounded-3xl border-[1.5px] border-dashed
          border-divider px-5 py-7 text-center"
      >
        <span
          aria-hidden="true"
          class="grid size-14 place-items-center rounded-full bg-accent-900 text-accent"
        >
          <Icon name="receipt" size={26} />
        </span>
        <h2 class="text-lg font-bold">Nenhum lançamento ainda</h2>
        <p class="text-sm text-muted">Comece pelo que saiu hoje. Leva uns 10 segundos.</p>
        {onCompose !== undefined && (
          <Button icon="plus" iconSide="left" class="mt-1.5" onClick={onCompose}>
            Primeiro lançamento
          </Button>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Lançamentos" class="mt-4 flex flex-col gap-4">
      {groupByDay(items).map((group) => (
        <div key={group.date} class="flex flex-col gap-2">
          <DayHeading group={group} today={today} />
          <ul class="rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]">
            {group.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                state={state}
                currentUserId={currentUserId}
                onEdit={onEdit}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
