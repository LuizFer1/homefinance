import { useEffect, useRef, useState } from "preact/hooks";
import { normalizeDescription } from "../../domain/import/suggest-category";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import {
  filterTransactions,
  hasFilters,
  type TransactionFilters,
} from "../../domain/projections/filter";
import { totals } from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";
import { brl, signedBRL } from "../ui/money";
import { FilterRow } from "./filter-row";

function activeCount(filters: TransactionFilters): number {
  return (
    Number(filters.kind !== null) +
    Number(filters.categoryId !== null) +
    Number(filters.paymentMethodId !== null) +
    Number(filters.userId !== null)
  );
}

export interface FilterBarProps {
  state: AppState;
  /** Todos os lançamentos: o título diz de quantos o recorte saiu. */
  items: Transaction[];
  /**
   * Quantos a lista mostra sem recorte, quando é menos que `items`: no Início o que ainda vem
   * tem linha própria, e contá-lo aqui diria mais lançamentos do que a lista tem.
   */
  listed?: number;
  filters: TransactionFilters;
  onChange: (filters: TransactionFilters) => void;
  /** Abre a importação de PDF. Sem ele, o ícone ao lado de Filtros não aparece. */
  onImport?: () => void;
  /**
   * Abre o lançamento. É o "+" da primeira dobra do Início: lá o FAB flutuante ficava sobre a
   * coluna dos valores e cobria o primeiro lançamento, então no topo ele cede o lugar a este
   * botão, que ocupa espaço próprio na linha em vez de pairar sobre a lista (#161).
   */
  onCompose?: () => void;
}

/** Botão redondo de 44 px só com ícone, para as ações ao lado de Filtros. */
const ROUND_BUTTON =
  "hf-press inline-flex size-11 shrink-0 items-center justify-center rounded-full";

/**
 * Título "Lançamentos", ícones de importar e de buscar, botão Filtros e, aberta, a fileira
 * deles. A busca fica recolhida na lupa: o campo de largura inteira ocupava uma linha da
 * primeira dobra e só abre quando a pessoa quer buscar (#161).
 */
export function FilterBar({
  state,
  items,
  filters,
  onChange,
  onImport,
  onCompose,
  listed,
}: FilterBarProps) {
  // Aberto à mão ou porque já há texto: um recorte ativo nunca fica escondido atrás da lupa.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchShown = searchOpen || filters.query !== "";
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  const count = activeCount(filters);
  // Sem filtro a fileira nasce recolhida (a primeira dobra é do primeiro lançamento, #161); com
  // filtro fica à vista, porque é ela que diz qual é o recorte.
  const [rowOpen, setRowOpen] = useState(false);
  const rowShown = rowOpen || count > 0;
  // Aberta por um filtro, continua aberta quando ele sai, também pelo "Limpar" do estado vazio,
  // que devolve o foco para ela.
  useEffect(() => {
    if (count > 0) setRowOpen(true);
  }, [count]);
  const filterRow = useRef<HTMLDivElement>(null);
  const total = items.length;
  // "Filtrados de 12" não dizia quantos sobraram; "2 de 12 lançamentos" diz.
  const matches = hasFilters(filters) ? filterTransactions(items, filters, state).length : total;
  const noun = total === 1 ? "lançamento" : "lançamentos";
  const filteredCount = `${matches} de ${total}`;
  const unfiltered = listed ?? total;
  const countText = !hasFilters(filters)
    ? `${unfiltered} ${unfiltered === 1 ? "lançamento" : "lançamentos"}`
    : filteredCount.length > 8
      ? filteredCount
      : `${filteredCount} ${noun}`;

  return (
    <section aria-label="Busca e filtros" class="mt-6 snug:mt-3 shorter:mt-1.5">
      {/*
        Com o "+" são quatro botões de 44 px na linha de 320: o título vai a 19 px e as folgas a 4 px
        para "Lançamentos" caber sem cortar em 360. O rótulo de Filtros só volta onde sobra largura.
      */}
      <div class={`flex items-center ${onCompose === undefined ? "gap-2" : "gap-1"}`}>
        <div class="min-w-0 flex-1">
          <h2
            class={`${onCompose === undefined ? "text-xl" : "text-[19px]"} font-bold tracking-[-0.01em] whitespace-nowrap`}
          >
            Lançamentos
          </h2>
          {/*
            Com o "+" a coluna do título mede 128px em 360 e "21 de 24 lançamentos" tinha 135px em
            13px: a contagem filtrada saía com reticências (#161). Em 12px cabe (cerca de 125px);
            e com contagens de três dígitos o substantivo cai, já que o título logo acima diz o quê.
          */}
          <p
            class={`mt-0.5 truncate text-muted ${onCompose === undefined ? "text-[13px]" : "text-xs"}`}
          >
            {countText}
          </p>
        </div>
        {onImport !== undefined && (
          <button
            type="button"
            aria-label="Importar fatura ou extrato"
            onClick={onImport}
            class={`${ROUND_BUTTON} bg-surface text-fg shadow-[var(--hf-card-ring)]`}
          >
            <Icon name="file-pdf" size={18} />
          </button>
        )}
        <button
          type="button"
          aria-label={searchShown ? "Fechar busca" : "Abrir busca"}
          aria-expanded={searchShown}
          onClick={() => {
            // Fechar com texto limpa a busca: senão o campo reabriria sozinho.
            if (searchShown) onChange({ ...filters, query: "" });
            setSearchOpen(!searchShown);
          }}
          class={`${ROUND_BUTTON} ${
            searchShown
              ? "bg-accent-900 text-accent-300"
              : "bg-surface text-fg shadow-[var(--hf-card-ring)]"
          }`}
        >
          <Icon name={searchShown ? "x" : "magnifying-glass"} size={18} />
        </button>
        <button
          type="button"
          aria-label={count > 0 ? `Filtros (${count} ativos)` : "Filtros"}
          aria-expanded={rowShown}
          onClick={() => {
            // Com filtro o ícone não a esconde: leva até ela.
            if (count > 0) filterRow.current?.querySelector("button")?.focus();
            else setRowOpen(!rowOpen);
          }}
          // Abaixo de 440 px o rótulo some e fica o ícone de 44 px: com importar, buscar e o "+" ao
          // lado, "Lançamentos" não cabe na linha por extenso (#161). O nome acessível continua no
          // aria-label, e o número de filtros vira selo no canto.
          class={`hf-press relative inline-flex h-11 w-11 shrink-0 items-center justify-center
            rounded-full text-sm font-semibold min-[440px]:w-auto min-[440px]:gap-2
            min-[440px]:px-4 ${
              count > 0
                ? "bg-accent-900 text-accent-300"
                : "bg-surface text-fg shadow-[var(--hf-card-ring)]"
            }`}
        >
          <Icon name="sliders-horizontal" size={18} />
          <span class="hidden min-[440px]:inline">Filtros</span>
          {count > 0 && (
            <span
              aria-hidden="true"
              class="hf-num absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full
                bg-accent px-1.5 text-xs font-bold text-bg min-[440px]:static min-[440px]:ml-0"
            >
              {count}
            </span>
          )}
        </button>
        {onCompose !== undefined && (
          <button
            type="button"
            aria-label="Lançamento"
            data-add-anchor=""
            onClick={onCompose}
            class={`${ROUND_BUTTON} bg-highlight text-on-highlight`}
          >
            <Icon name="plus" size={20} />
          </button>
        )}
      </div>

      {searchShown && (
        <div class="relative mt-3">
          <Icon
            name="magnifying-glass"
            size={16}
            class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            aria-label="Buscar lançamentos"
            placeholder="Buscar lançamentos"
            autocomplete="off"
            ref={searchRef}
            class="h-11 w-full rounded-full bg-surface pr-4 pl-10 text-[15px] text-fg outline-none
            shadow-[var(--hf-card-ring)] placeholder:text-muted
            focus:shadow-[inset_0_0_0_2px_var(--color-accent)]"
            value={filters.query}
            onInput={(event) => onChange({ ...filters, query: event.currentTarget.value })}
          />
        </div>
      )}

      {rowShown && (
        <div ref={filterRow}>
          <FilterRow
            state={state}
            filters={filters}
            onChange={(next) => {
              // Tirar o último filtro não some com a fileira sob o dedo: ela só fecha no ícone.
              setRowOpen(true);
              onChange(next);
            }}
          />
        </div>
      )}
    </section>
  );
}

/**
 * Totais do recorte: "N lançamentos" e o saldo, numa linha. O rótulo "Saldo do
 * filtro" fica só para leitor de tela: logo acima mora o "Saldo total", e dois
 * números chamados saldo sem dizer o recorte seriam um bug de leitura.
 */
export function FilterSummary({ items }: { items: Transaction[] }) {
  const sum = totals(items);

  return (
    <section aria-label="Resultado do filtro" class="mt-4">
      <h2 class="sr-only">Saldo do filtro</h2>
      <div class="flex items-baseline justify-between gap-3 px-1">
        <span class="text-sm text-muted">
          {items.length} {items.length === 1 ? "lançamento" : "lançamentos"}
        </span>
        <span data-testid="filter-balance" class="hf-num text-[15px] font-semibold">
          {signedBRL(sum.balanceMinor)}
        </span>
      </div>
      <p class="sr-only">
        Receitas {brl(sum.incomeMinor)}, despesas {brl(sum.expenseMinor)}
      </p>
    </section>
  );
}

/** O que esvaziou a lista: a busca, os filtros ou os dois. Cada causa tem seu texto e seu botão. */
function causeOf(filters: TransactionFilters): "search" | "filters" | "both" {
  const searching = normalizeDescription(filters.query) !== "";
  const filtering = activeCount(filters) > 0;
  if (searching && filtering) return "both";
  return searching ? "search" : "filters";
}

/**
 * Recorte sem resultado: não é "nenhum lançamento ainda". A mensagem diz o que esvaziou a lista
 * (a busca não é um "filtro" para quem só digitou), e o botão desfaz só essa causa.
 */
export function NothingFound({
  filters,
  where,
  onClear,
}: {
  filters: TransactionFilters;
  /** Onde se procurou, quando não foi em tudo ("em dezembro"): sem isso, parece que não existe. */
  where?: string;
  onClear: (cause: "search" | "filters" | "both") => void;
}) {
  const cause = causeOf(filters);
  const term = filters.query.trim();
  const what =
    cause === "search"
      ? `Nada com “${term}”`
      : cause === "both"
        ? `Nada com “${term}” e esses filtros`
        : "Nada com esses filtros";
  const title = where === undefined ? what : `${what} ${where}`;
  const action =
    cause === "search"
      ? "Limpar busca"
      : cause === "both"
        ? "Limpar busca e filtros"
        : "Limpar filtros";

  return (
    <section
      aria-label="Nada encontrado"
      class="mt-4 flex flex-col items-center gap-2.5 rounded-3xl border-[1.5px] border-dashed
        border-divider px-5 py-8 text-center"
    >
      <span
        aria-hidden="true"
        class="grid size-14 place-items-center rounded-full bg-surface-2 text-muted"
      >
        <Icon name={cause === "search" ? "magnifying-glass" : "funnel"} size={24} />
      </span>
      <h2 class="max-w-full text-[17px] font-bold break-words">{title}</h2>
      <p class="text-sm text-muted">
        {cause === "search" ? "Tente outro termo." : "Tente outro termo ou tire um dos filtros."}
      </p>
      <Button variant="secondary" class="mt-1" onClick={() => onClear(cause)}>
        {action}
      </Button>
    </section>
  );
}
