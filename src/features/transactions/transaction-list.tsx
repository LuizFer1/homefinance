import { useId } from "preact/hooks";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { FREQUENCY_LABELS, type RecurrenceFrequency } from "../../domain/model/recurrence";
import { NEUTRAL_TOKEN } from "../../domain/model/tokens";
import { REPORT_STATE_LABELS, type Transaction } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { dayHeading, shortDate } from "../../domain/projections/periods";
import {
  type DayGroup,
  findCategory,
  findUser,
  groupByDay,
  hasSeveralUsers,
  resolveCategoryName,
  resolvePaymentMethodName,
} from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";
import { brl, signedBRL } from "../ui/money";
import { IconTile } from "../ui/tile";
import { installmentFor } from "./installment-label";
import { AuthorBadge, DashedTile } from "./pick-parts";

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
  /**
   * Linhas planas de uma só lista, sem título por dia nem cartão: para dentro de
   * um sheet que já é o cartão (detalhe do dia) ou para o cartão do Início.
   */
  flat?: boolean;
  /** Classes da `<ul>` de `flat`: quem chama decide o respiro em volta. */
  class?: string;
  /** O lançamento recém-salvo: entra com um fundo que some, para achar onde ele caiu. */
  freshId?: Ulid | null;
  /**
   * As linhas aparecem no lugar, sem entrada. Para a lista que muda a cada letra da busca: apagar
   * uma letra traz linhas de volta, e todas entrariam de novo em movimento.
   */
  still?: boolean;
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

/** Meta da linha. "Sem categoria" não entra: a linha o destaca à parte, em alerta. */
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
  // O dia que ainda não chegou é dito no título: o saldo só conta esses lançamentos na data.
  const heading =
    group.date > today
      ? `Ainda vem · ${shortDate(group.date, today)}`
      : dayHeading(group.date, today);

  return (
    <div class="flex items-baseline justify-between gap-3 px-1">
      <h3 class="text-[13px] font-semibold text-muted">{heading}</h3>
      <span
        data-testid="day-total"
        class={`hf-num text-[13px] font-semibold ${balance > 0 ? "text-income-fg" : "text-muted"}`}
      >
        {signedBRL(balance, "always")}
      </span>
    </div>
  );
}

const TAG = "shrink-0 rounded-full px-2 py-0.5 text-[11px] leading-4 font-semibold";
/**
 * Etiqueta neutra (Estimado, Transferência, Oculto). `text-muted` sobre `surface-3` dava 4,19:1 no
 * tema claro, abaixo dos 4,5:1 que 11px pedem (#147); `fg/70` passa nos dois temas sem mexer na
 * paleta (ver `tag-contrast.test.ts`).
 */
const TAG_NEUTRAL = "bg-surface-3 text-fg/70";

function Row({
  item,
  state,
  currentUserId,
  showAuthor,
  fresh = false,
  still = false,
  onEdit,
}: {
  item: Transaction;
  state: AppState;
  currentUserId: Ulid | null;
  /** Há mais de uma pessoa: só então "quem lançou" informa algo (INI-5). */
  showAuthor: boolean;
  fresh?: boolean;
  still?: boolean;
  onEdit: (record: Transaction) => void;
}) {
  const category = findCategory(state, item.categoryId);
  const author = showAuthor ? findUser(state, item.userId) : null;
  const detail = metadata(state, item);
  const income = item.kind === "income";
  const reportState =
    item.reportState === "transfer" || item.reportState === "hidden" ? item.reportState : null;
  const authorId = useId();
  const unclassified = item.categoryId === null;
  const hasTags = unclassified || item.estimated === true || reportState !== null;
  const installment = installmentFor(state, item);

  return (
    /*
      Entrada da linha. Sem stagger de propósito: no uso real entra uma linha de
      cada vez, logo depois de o sheet fechar. A recém-salva troca essa entrada pela
      dela (`hf-fresh`): as duas juntas somariam os deslocamentos.
    */
    <li
      data-fresh={fresh ? "true" : undefined}
      class={`border-b border-divider last:border-b-0 ${
        fresh
          ? "hf-fresh"
          : still
            ? ""
            : "transition-[opacity,translate] duration-200 ease-out-soft starting:-translate-y-1 starting:opacity-0"
      }`}
    >
      {/* A linha inteira é o alvo de editar, e excluir mora dentro da edição. */}
      <button
        type="button"
        aria-label={`Editar ${item.description}`}
        aria-describedby={author !== null ? authorId : undefined}
        onClick={() => onEdit(item)}
        class="hf-press flex min-h-[68px] w-full items-center gap-3 py-3 text-left"
      >
        {/*
          O tile diz a categoria; o selo no canto diz quem lançou. Categoria
          apagada não empresta ícone nem cor: cai no ícone do tipo, neutro.
        */}
        <span class="relative block shrink-0">
          {unclassified ? (
            <DashedTile />
          ) : (
            <IconTile
              icon={category?.icon ?? fallbackIcon(item.kind)}
              color={category?.color ?? NEUTRAL_TOKEN}
              size={40}
              shape="circle"
            />
          )}
          {showAuthor && (
            <AuthorBadge
              name={author?.name ?? "?"}
              color={author?.color ?? NEUTRAL_TOKEN}
              avatar={author?.avatar ?? null}
            />
          )}
        </span>

        <span class="min-w-0 flex-1">
          {/*
            Duas linhas, não uma: com o valor (sinal e centavos) ao lado sobravam 12 a 15 letras
            em 345 px, e três "Uber" ou "Padaria" ficavam idênticos. A linha é `min-h`, então
            cresce sem empurrar o valor; `break-words` cobre a palavra única sem espaço.
          */}
          <span
            data-testid="row-description"
            class="line-clamp-2 text-[15px] font-medium break-words"
          >
            {item.description}
          </span>
          {/*
            Selos e meta na mesma linha, como "Transferência" na prancha: o
            título fica com a largura toda. Sem categoria a meta abre com o aviso,
            e a forma de pagamento entra só se existir.

            A linha quebra e esconde o que sobra (`h-5` + `overflow-hidden`), e **só o detalhe pode
            sumir**: as etiquetas e o aviso moram num grupo que não quebra (`row-tags`), primeiro
            item da linha, então ficam sempre na primeira linha. O detalhe é um item só, então ou
            cabe inteiro ao lado delas ou quebra para a segunda linha e é cortado inteiro. Antes
            ele encolhia com reticências até sobrar "· …" solto (INI-4), e sem o grupo uma etiqueta
            de estado podia ser a que quebrava e sumia sem aviso. O `gap-y-5` empurra a linha que
            quebrou para fora dos 20px, senão uma faixa dela aparecia sob o aviso. Sozinho na
            linha, o detalhe ainda corta com reticências, como na categoria longa.

            Sem etiqueta nem aviso não há o que proteger: a linha cresce e o detalhe ("Alimentação ·
            Cartão de débito") ganha até duas linhas em vez de reticências.
          */}
          {(hasTags || detail !== "") && (
            <span
              data-testid="row-meta"
              class={`mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13px] text-muted ${
                hasTags ? "h-5 gap-y-5 overflow-hidden" : "min-h-5"
              }`}
            >
              {hasTags && (
                <span data-testid="row-tags" class="flex shrink-0 items-center gap-x-1.5">
                  {item.estimated === true && <span class={`${TAG} ${TAG_NEUTRAL}`}>Estimado</span>}
                  {reportState !== null && (
                    <span data-testid="report-state" class={`${TAG} ${TAG_NEUTRAL}`}>
                      {REPORT_STATE_LABELS[reportState]}
                    </span>
                  )}
                  {unclassified && (
                    <span class="shrink-0 whitespace-nowrap font-semibold tracking-[-0.02em] text-warning-fg">
                      Sem categoria
                    </span>
                  )}
                </span>
              )}
              {detail !== "" && (
                <span
                  data-testid="row-detail"
                  class={hasTags ? "max-w-full truncate" : "line-clamp-2 max-w-full break-words"}
                >
                  {unclassified ? "· " : ""}
                  {detail}
                </span>
              )}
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
            {/* Sem "~" na estimativa: a etiqueta "Estimado" já diz, e "~−R$" parecia erro. */}
            {signedBRL(income ? item.amountMinor : -item.amountMinor, "always")}
          </span>
          {item.recurrenceId !== null && (
            <span class="inline-flex items-center gap-[3px] text-xs text-muted">
              <Icon name="repeat" size={12} />
              {installment === null
                ? repeatLabel(state, item)
                : `Parcela ${installment.k}/${installment.n}`}
            </span>
          )}
          {/*
            O selo é só a inicial e fica fora da árvore de acessibilidade. O nome
            vai num span escondido, ligado ao botão por `aria-describedby`: sem a
            ligação ele seria texto solto, fora da descrição da linha. Sem autor
            (histórico antigo) não há nome a mostrar. Com uma pessoa só, nem selo nem nome: o
            mesmo "Você" em toda linha era ruído (INI-5).
          */}
          {author !== null && (
            <span id={authorId} data-testid="author-name" class="sr-only">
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
  flat = false,
  class: className = "mt-2 px-1",
  freshId = null,
  still = false,
}: TransactionListProps) {
  const showAuthor = hasSeveralUsers(state);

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
          <Icon name="receipt" size={24} />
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

  if (flat) {
    return (
      <ul aria-label="Lançamentos" class={className}>
        {items.map((item) => (
          <Row
            key={item.id}
            item={item}
            state={state}
            currentUserId={currentUserId}
            showAuthor={showAuthor}
            fresh={item.id === freshId}
            still={still}
            onEdit={onEdit}
          />
        ))}
      </ul>
    );
  }

  return (
    <section aria-label="Lançamentos" class="mt-4 flex flex-col gap-4 shorter:mt-2">
      {groupByDay(items).map((group) => (
        <div key={group.date} class="flex flex-col gap-2 shorter:gap-1">
          <DayHeading group={group} today={today} />
          <ul class="rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]">
            {group.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                state={state}
                currentUserId={currentUserId}
                showAuthor={showAuthor}
                fresh={item.id === freshId}
                still={still}
                onEdit={onEdit}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
