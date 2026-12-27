import { useRef, useState } from "preact/hooks";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { filterByMonth } from "../../domain/projections/breakdown";
import {
  filterTransactions,
  hasFilters,
  NO_FILTERS,
  type TransactionFilters,
} from "../../domain/projections/filter";
import { monthLabelLong, monthOf } from "../../domain/projections/periods";
import { totals } from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { brl } from "../ui/money";
import { MonthPicker } from "../ui/month-picker";
import { PageHeader } from "../ui/page-header";
import { ScreenEnter } from "../ui/screen-enter";
import { useHoldPlace } from "../ui/use-hold-place";
import { FilterRow } from "./filter-row";
import { NothingFound } from "./transaction-filters";
import { TransactionList } from "./transaction-list";

export interface StatementPageProps {
  /** Já ordenados por `listTransactions`, de todos os meses. */
  items: Transaction[];
  state: AppState;
  today: string;
  currentUserId: Ulid | null;
  /** Lançamento que acabou de ser salvo, destacado uma vez na lista. */
  freshId?: string | null;
  onEdit: (record: Transaction) => void;
  onCompose: () => void;
  onImport: () => void;
}

/** "dezembro"; de outro ano, "dezembro de 2025", senão o mês seria lido como o deste ano. */
function monthName(month: string, today: string): string {
  const long = monthLabelLong(month);
  return month.slice(0, 4) === today.slice(0, 4) ? (long.split(" ")[0] ?? long) : long;
}

/** "21 lançamentos · entrou R$ X · saiu R$ Y", do que a lista mostra. */
function StatementSummary({ items }: { items: Transaction[] }) {
  const sum = totals(items);
  return (
    <p data-testid="statement-summary" class="mt-3 px-1 text-[13px] text-muted">
      {items.length} {items.length === 1 ? "lançamento" : "lançamentos"} · entrou{" "}
      <span class="hf-num whitespace-nowrap">{brl(sum.incomeMinor)}</span> · saiu{" "}
      <span class="hf-num whitespace-nowrap">{brl(sum.expenseMinor)}</span>
    </p>
  );
}

/**
 * Extrato: o mês, dia a dia, com busca e filtros sempre à vista.
 *
 * O recorte (mês, busca, filtros) é estado de tela: não grava nem sincroniza, e sair da aba zera.
 */
export function StatementPage({
  items,
  state,
  today,
  currentUserId,
  freshId = null,
  onEdit,
  onCompose,
  onImport,
}: StatementPageProps) {
  const current = monthOf(today);
  // Mês e lado numa atualização só: separados, a lista entraria uma vez pelo lado antigo.
  const [view, setView] = useState<{ month: string; dir: "next" | "back" }>({
    month: current,
    dir: "next",
  });
  const [filters, setFilters] = useState(NO_FILTERS);
  const [everywhere, setEverywhere] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  const holdPlace = useHoldPlace();

  const { month } = view;
  // A lista vem do mais novo para o mais antigo: o primeiro é o último mês com lançamento. Sem
  // ele no limite, o que foi datado para o ano que vem não teria como ser alcançado.
  const lastMonth = monthOf(items[0]?.occurredOn ?? today);
  const max = lastMonth > current ? lastMonth : current;
  const filtering = hasFilters(filters);
  const scope = everywhere ? items : filterByMonth(items, month);
  const shown = filtering ? filterTransactions(scope, filters, state) : scope;
  const name = monthName(month, today);

  function changeFilters(next: TransactionFilters) {
    setFilters(next);
    // Sem recorte a tela volta a ser o mês: a lista inteira aqui não teria link para desfazer.
    if (!hasFilters(next)) setEverywhere(false);
  }

  function changeMonth(next: string) {
    setView({ month: next, dir: next > month ? "next" : "back" });
    // Escolher um mês é pedir aquele mês; com tudo na lista, a seta pareceria não fazer nada.
    setEverywhere(false);
  }

  /** O botão do estado vazio some ao ser tocado: o foco vai para onde o recorte foi feito. */
  function clearAll(cause: "search" | "filters" | "both") {
    const target = controls.current?.querySelector<HTMLElement>(
      cause === "search" ? "input" : "[data-filter]",
    );
    holdPlace(target ?? null);
    changeFilters(NO_FILTERS);
    target?.focus({ preventScroll: true });
  }

  const header = (
    <PageHeader
      title="Extrato"
      action={
        <button
          type="button"
          onClick={onImport}
          class="hf-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5
            text-sm font-medium whitespace-nowrap shadow-[var(--hf-card-ring)]"
        >
          <Icon name="file-pdf" size={18} />
          Importar PDF
        </button>
      }
    />
  );

  // Sem lançamento em mês nenhum não há o que buscar: vale o convite.
  if (items.length === 0) {
    return (
      <>
        {header}
        <TransactionList
          items={items}
          state={state}
          today={today}
          currentUserId={currentUserId}
          onEdit={onEdit}
          onCompose={onCompose}
        />
      </>
    );
  }

  return (
    <>
      {header}

      <div ref={controls}>
        <div class="mt-3 flex">
          <MonthPicker month={month} current={current} max={max} onChange={changeMonth} />
        </div>

        <div class="relative mt-3">
          <Icon
            name="magnifying-glass"
            size={18}
            class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            aria-label="Buscar lançamento"
            placeholder="Buscar lançamento"
            autocomplete="off"
            enterkeyhint="search"
            class="h-12 w-full rounded-2xl bg-surface pr-12 pl-11 text-[16px] text-fg outline-none
              shadow-[var(--hf-card-ring)] placeholder:text-muted
              focus:shadow-[inset_0_0_0_2px_var(--color-accent)]
              [&::-webkit-search-cancel-button]:hidden"
            value={filters.query}
            onInput={(event) => changeFilters({ ...filters, query: event.currentTarget.value })}
          />
          {filters.query !== "" && (
            <button
              type="button"
              aria-label="Apagar busca"
              onClick={(event) => {
                // O botão some com o texto: sem devolver o foco, o teclado fecharia no meio da busca.
                event.currentTarget.parentElement?.querySelector("input")?.focus();
                changeFilters({ ...filters, query: "" });
              }}
              class="hf-press absolute top-0.5 right-0.5 grid size-11 place-items-center rounded-full text-muted"
            >
              <Icon name="x" size={16} />
            </button>
          )}
        </div>

        <FilterRow inline state={state} filters={filters} onChange={changeFilters} />
      </div>

      {/* Num lugar só, com ou sem resultado: ao tocar, o botão fica e o foco também. */}
      {filtering && (
        <button
          type="button"
          onClick={() => setEverywhere(!everywhere)}
          class="hf-press mt-1 -mb-2 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-accent-300"
        >
          {everywhere ? `Só ${name}` : "Buscar em todos os meses"}
        </button>
      )}

      {/* Só o mês remonta a lista. A busca troca as linhas no lugar, sem movimento. */}
      <ScreenEnter id={month} dir={view.dir}>
        {shown.length > 0 ? (
          <>
            <StatementSummary items={shown} />
            <TransactionList
              items={shown}
              state={state}
              today={today}
              currentUserId={currentUserId}
              freshId={freshId}
              still
              onEdit={onEdit}
            />
          </>
        ) : filtering ? (
          <NothingFound
            filters={filters}
            where={everywhere ? undefined : `em ${name}`}
            onClear={clearAll}
          />
        ) : (
          <p class="mt-10 px-5 text-center text-sm text-muted">Nenhum lançamento em {name}.</p>
        )}
      </ScreenEnter>
    </>
  );
}
