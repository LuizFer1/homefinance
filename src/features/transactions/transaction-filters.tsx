import { useEffect, useRef, useState } from "preact/hooks";
import { isCreditCard } from "../../domain/cards/card";
import { normalizeDescription } from "../../domain/import/suggest-category";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction, TransactionKind } from "../../domain/model/transaction";
import {
  filterTransactions,
  hasFilters,
  NO_FILTERS,
  NONE,
  type TransactionFilters,
} from "../../domain/projections/filter";
import {
  findUser,
  listCategories,
  listCategoriesFor,
  listPaymentMethods,
  resolveCategoryName,
  resolvePaymentMethodName,
  totals,
} from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { Avatar } from "../profile/avatar-view";
import { Button } from "../ui/button";
import { chipClass } from "../ui/chip";
import { LABEL } from "../ui/field";
import { FooterBack, Modal, SheetFooter, SheetHeader } from "../ui/modal";
import { brl, signedBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { useSwipeNav } from "../ui/use-swipe-nav";
import { MethodRow } from "./choice-tiles";
import { CircleTile } from "./pick-parts";

type KindChoice = "all" | "expense" | "income";

const KIND_OPTIONS = [
  { value: "all", label: "Todos" },
  { value: "expense", label: "Despesas" },
  { value: "income", label: "Receitas" },
] as const;

/** Chips do recorte ativo, na ordem em que o usuário pensa neles. */
function chipsOf(
  filters: TransactionFilters,
  state: AppState,
): { key: keyof TransactionFilters; label: string }[] {
  const chips: { key: keyof TransactionFilters; label: string }[] = [];
  if (filters.kind !== null) {
    chips.push({ key: "kind", label: filters.kind === "income" ? "Receitas" : "Despesas" });
  }
  if (filters.categoryId !== null) {
    chips.push({
      key: "categoryId",
      label:
        filters.categoryId === NONE
          ? "Sem categoria"
          : resolveCategoryName(state, filters.categoryId),
    });
  }
  if (filters.paymentMethodId !== null) {
    chips.push({
      key: "paymentMethodId",
      label:
        filters.paymentMethodId === NONE
          ? "Sem forma de pagamento"
          : resolvePaymentMethodName(state, filters.paymentMethodId),
    });
  }
  if (filters.userId !== null) {
    chips.push({ key: "userId", label: findUser(state, filters.userId)?.name ?? "Autor removido" });
  }
  return chips;
}

function activeCount(filters: TransactionFilters): number {
  return (
    Number(filters.kind !== null) +
    Number(filters.categoryId !== null) +
    Number(filters.paymentMethodId !== null) +
    Number(filters.userId !== null)
  );
}

const STEPS = ["Tipo", "Categoria", "Pagamento"] as const;
type Step = (typeof STEPS)[number];

/** Indicador de rádio de 22px, o mesmo do `MethodRow`. */
function RadioDot({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      class="size-[22px] shrink-0 rounded-full"
      style={{
        boxShadow: checked
          ? "inset 0 0 0 2px var(--color-accent), inset 0 0 0 6px var(--color-surface), inset 0 0 0 11px var(--color-accent)"
          : "inset 0 0 0 2px var(--color-muted)",
      }}
    />
  );
}

/**
 * Linha de categoria do filtro: círculo de 36px, nome e rádio à direita.
 *
 * Local porque o `MethodRow` tem tile de raio 12 (formas de pagamento) e a
 * prancha pede círculo aqui. Segue como linha plana, sem card.
 */
function CategoryRow({
  name,
  icon,
  color,
  checked,
  first,
  onSelect,
}: {
  name: string;
  icon: string;
  color: string | null;
  checked: boolean;
  first?: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      class={`flex min-h-14 cursor-pointer items-center gap-3 py-2
        has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2
        has-[:focus-visible]:outline-accent ${first ? "" : "border-t border-divider"}`}
    >
      <input
        type="radio"
        name="filter-category"
        value={name}
        checked={checked}
        onChange={onSelect}
        class="sr-only"
      />
      <CircleTile icon={icon} color={color} size={36} />
      <span
        class={`min-w-0 flex-1 truncate text-[15px] font-medium ${color === null ? "text-muted" : ""}`}
      >
        {name}
      </span>
      <RadioDot checked={checked} />
    </label>
  );
}

export interface FilterSheetProps {
  state: AppState;
  /** Todos os lançamentos, para o botão final dizer quantos o recorte mostraria. */
  items: Transaction[];
  filters: TransactionFilters;
  onChange: (filters: TransactionFilters) => void;
  onClose: () => void;
}

/**
 * Folha de filtros em três etapas (Tipo, Categoria, Pagamento), com barra de
 * progresso, Voltar/Continuar e arraste lateral. Edita um rascunho: o recorte só
 * muda no botão final, "Ver N lançamentos".
 */
export function FilterSheet({ state, items, filters, onChange, onClose }: FilterSheetProps) {
  const [draft, setDraft] = useState(filters);
  const [step, setStep] = useState<Step>("Tipo");
  const [dir, setDir] = useState<"next" | "back">("next");

  const users = Object.values(state.users).filter((user) => user.deletedAt === null);
  const index = STEPS.indexOf(step);
  const last = index === STEPS.length - 1;

  // Categoria que sobe ao topo: a do recorte aplicado ao abrir e, a cada vez que a etapa é
  // aberta, a que estiver marcada no rascunho. Congelada enquanto a etapa está na tela, para a
  // linha não pular sob o dedo a cada toque.
  const [raisedId, setRaisedId] = useState(filters.categoryId);

  function goTo(next: Step) {
    setDir(STEPS.indexOf(next) < index ? "back" : "next");
    if (next === "Categoria") setRaisedId(draft.categoryId);
    setStep(next);
  }

  const swipe = useSwipeNav({ screens: STEPS, screen: step, enabled: true, onChange: goTo });
  // O arraste do app inteiro mora no <main>, que contém este sheet: sem parar a
  // propagação, arrastar o filtro trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  // Só as categorias que servem ao tipo escolhido: com "Despesas", "Salário" não tem o que
  // filtrar. "Ambos" serve aos dois lados. Trocar de tipo solta a categoria que deixou de servir
  // (`pickKind`), então a escolhida nunca some da lista.
  const categories =
    draft.kind === null ? listCategories(state) : listCategoriesFor(state, draft.kind);
  // A categoria marcada sobe para o topo: com "Saúde" no meio de 13, a primeira tela não
  // mostrava o rádio marcado (`raisedId` só muda ao entrar na etapa).
  const raised = categories.find((category) => category.id === raisedId);
  const otherCategories = categories.filter((category) => category.id !== raised?.id);
  const methods = listPaymentMethods(state);
  const kind: KindChoice = draft.kind ?? "all";
  const matches = filterTransactions(items, draft, state).length;
  const clear = () => setDraft({ ...NO_FILTERS, query: filters.query });
  const pickKind = (next: TransactionKind | null) => {
    const current = draft.categoryId === null ? undefined : state.categories[draft.categoryId];
    const stillServes =
      current === undefined || next === null || current.kind === "both" || current.kind === next;
    setDraft({ ...draft, kind: next, categoryId: stillServes ? draft.categoryId : null });
  };
  const apply = () => {
    onChange(draft);
    onClose();
  };

  return (
    <div class="flex flex-col">
      <SheetHeader title="Filtros" onClose={onClose} />
      {/* Sem subtítulo: o nome da etapa mora só no aria-label do Progress, como nos outros sheets (#179, TRV-5). */}
      <div class="-mt-1 flex items-center justify-end gap-3">
        {/* Limpar saiu do rodapé: ali o lugar é do "Ver N lançamentos" e do "Continuar". */}
        <button
          type="button"
          disabled={activeCount(draft) === 0}
          onClick={clear}
          class="hf-press -my-2 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent-300 disabled:text-muted/60"
        >
          Limpar
        </button>
      </div>

      <div class="mt-3">
        <Progress
          steps={STEPS}
          current={index}
          maxReachable={STEPS.length - 1}
          onGo={(i) => goTo(STEPS[i] ?? step)}
          aside={
            <>
              <button
                type="button"
                aria-label="Etapa anterior"
                disabled={index === 0}
                onClick={() => goTo(STEPS[index - 1] ?? step)}
                class="hf-press grid size-9 place-items-center rounded-full text-muted enabled:hover:bg-fg/[0.05] disabled:opacity-30"
              >
                <Icon name="caret-left" size={18} />
              </button>
              <button
                type="button"
                aria-label="Próxima etapa"
                disabled={last}
                onClick={() => goTo(STEPS[index + 1] ?? step)}
                class="hf-press grid size-9 place-items-center rounded-full text-muted enabled:hover:bg-fg/[0.05] disabled:opacity-30"
              >
                <Icon name="caret-right" size={18} />
              </button>
            </>
          }
        />
      </div>

      <div
        class="touch-pan-y"
        onPointerDown={stop(swipe.onPointerDown)}
        onPointerMove={stop(swipe.onPointerMove)}
        onPointerUp={stop(swipe.onPointerUp)}
        onPointerCancel={stop(swipe.onPointerCancel)}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        <div key={step} data-dir={dir} class="hf-step mt-4">
          {step === "Tipo" && (
            <>
              <fieldset>
                <legend class={LABEL}>Tipo</legend>
                <Segmented
                  name="filter-kind"
                  legend="Tipo"
                  class="mt-2"
                  options={KIND_OPTIONS}
                  value={kind}
                  onChange={(value) => pickKind(value === "all" ? null : value)}
                />
              </fieldset>

              {users.length > 1 && (
                <fieldset class="mt-5">
                  <legend class={LABEL}>Quem lançou</legend>
                  <div class="mt-2 flex flex-wrap gap-2">
                    <label class={chipClass(draft.userId === null)}>
                      <input
                        type="radio"
                        name="filter-author"
                        value=""
                        checked={draft.userId === null}
                        onChange={() => setDraft({ ...draft, userId: null })}
                        class="sr-only"
                      />
                      {draft.userId === null && <Icon name="check" size={14} />}
                      Todos
                    </label>
                    {users.map((user) => (
                      <label key={user.id} class={`${chipClass(draft.userId === user.id)} pl-2`}>
                        <input
                          type="radio"
                          name="filter-author"
                          value={user.id}
                          checked={draft.userId === user.id}
                          onChange={() => setDraft({ ...draft, userId: user.id })}
                          class="sr-only"
                        />
                        <Avatar
                          name={user.name}
                          color={user.color}
                          avatar={user.avatar}
                          size={24}
                        />
                        {user.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </>
          )}

          {step === "Categoria" && (
            <fieldset>
              <legend class="sr-only">Categoria</legend>
              {raised !== undefined && (
                <CategoryRow
                  first
                  name={raised.name}
                  icon={raised.icon}
                  color={raised.color}
                  checked={draft.categoryId === raised.id}
                  onSelect={() => setDraft({ ...draft, categoryId: raised.id })}
                />
              )}
              <CategoryRow
                first={raised === undefined}
                name="Todas"
                icon="tag"
                color={null}
                checked={draft.categoryId === null}
                onSelect={() => setDraft({ ...draft, categoryId: null })}
              />
              <CategoryRow
                name="Sem categoria"
                icon="prohibit"
                color={null}
                checked={draft.categoryId === NONE}
                onSelect={() => setDraft({ ...draft, categoryId: NONE })}
              />
              {otherCategories.map((category) => (
                <CategoryRow
                  key={category.id}
                  name={category.name}
                  icon={category.icon}
                  color={category.color}
                  checked={draft.categoryId === category.id}
                  onSelect={() => setDraft({ ...draft, categoryId: category.id })}
                />
              ))}
            </fieldset>
          )}

          {step === "Pagamento" && (
            <fieldset>
              <legend class="sr-only">Forma de pagamento</legend>
              <MethodRow
                first
                group="filter-payment"
                name="Todas"
                icon="wallet"
                color={null}
                checked={draft.paymentMethodId === null}
                onSelect={() => setDraft({ ...draft, paymentMethodId: null })}
              />
              <MethodRow
                group="filter-payment"
                name="Sem forma de pagamento"
                icon="prohibit"
                color={null}
                checked={draft.paymentMethodId === NONE}
                onSelect={() => setDraft({ ...draft, paymentMethodId: NONE })}
              />
              {methods.map((method) => (
                <MethodRow
                  key={method.id}
                  group="filter-payment"
                  name={method.name}
                  icon={method.icon}
                  color={method.color}
                  credit={isCreditCard(method)}
                  checked={draft.paymentMethodId === method.id}
                  onSelect={() => setDraft({ ...draft, paymentMethodId: method.id })}
                />
              ))}
            </fieldset>
          )}
        </div>
      </div>

      {/*
        `key` distintas nos botões: sem elas o Preact reaproveita o nó e o clique
        em "Continuar" já cai no handler do botão final.
      */}
      <SheetFooter>
        {last ? (
          <FooterBack key="voltar" compact onClick={() => goTo(STEPS[index - 1] ?? step)} />
        ) : (
          <Button key="avancar" variant="secondary" onClick={() => goTo(STEPS[index + 1] ?? step)}>
            Continuar
          </Button>
        )}
        {/* "Ver N" em toda etapa: filtrar só por tipo custava três etapas. */}
        <Button key="ver" class="flex-1" onClick={apply}>
          {`Ver ${matches} ${matches === 1 ? "lançamento" : "lançamentos"}`}
        </Button>
      </SheetFooter>
    </div>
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
  sheetOpen: boolean;
  onSheetOpen: (open: boolean) => void;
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
 * Título "Lançamentos", ícones de importar e de buscar, botão Filtros e os chips do recorte
 * ativo. A busca fica recolhida na lupa: o campo de largura inteira ocupava uma linha da
 * primeira dobra e só abre quando a pessoa quer buscar (#161).
 */
export function FilterBar({
  state,
  items,
  filters,
  onChange,
  sheetOpen,
  onSheetOpen,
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
  const chips = chipsOf(filters, state);
  const count = activeCount(filters);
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
          onClick={() => onSheetOpen(true)}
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

      {chips.length > 0 && (
        <ul class="mt-3 flex flex-wrap items-center gap-2" aria-label="Filtros ativos">
          {chips.map((chip) => (
            <li key={chip.key}>
              <button
                type="button"
                aria-label={`Remover filtro ${chip.label}`}
                onClick={() => onChange({ ...filters, [chip.key]: null })}
                class="hf-press inline-flex h-9 items-center gap-1.5 rounded-full bg-surface pr-2.5 pl-3.5
                  text-sm font-semibold shadow-[inset_0_0_0_1px_var(--color-divider)]"
              >
                {chip.label}
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => onChange(NO_FILTERS)}
              class="hf-press h-9 px-2 text-sm font-semibold text-accent-300"
            >
              Limpar
            </button>
          </li>
        </ul>
      )}

      <Modal open={sheetOpen} title="Filtros" onClose={() => onSheetOpen(false)}>
        {sheetOpen && (
          <FilterSheet
            state={state}
            items={items}
            filters={filters}
            onChange={onChange}
            onClose={() => onSheetOpen(false)}
          />
        )}
      </Modal>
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
  onClear,
}: {
  filters: TransactionFilters;
  onClear: () => void;
}) {
  const cause = causeOf(filters);
  const term = filters.query.trim();
  const title =
    cause === "search"
      ? `Nada com “${term}”`
      : cause === "both"
        ? `Nada com “${term}” e esses filtros`
        : "Nada com esses filtros";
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
      <Button variant="secondary" class="mt-1" onClick={onClear}>
        {action}
      </Button>
    </section>
  );
}
