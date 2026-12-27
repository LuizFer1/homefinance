import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { isCreditCard } from "../../domain/cards/card";
import type { AppState } from "../../domain/model/app-state";
import type { TransactionKind } from "../../domain/model/transaction";
import { NO_FILTERS, NONE, type TransactionFilters } from "../../domain/projections/filter";
import {
  findUser,
  listCategories,
  listCategoriesFor,
  listPaymentMethods,
  resolveCategoryName,
  resolvePaymentMethodName,
} from "../../domain/projections/selectors";
import { CardMark } from "../cards/card-mark";
import { Icon } from "../icons/icon";
import { Avatar } from "../profile/avatar-view";
import { useHoldPlace } from "../ui/use-hold-place";
import { CircleTile } from "./pick-parts";

type FilterKey = Exclude<keyof TransactionFilters, "query">;

const PANEL_ID = "filter-options";

/** O que está filtrado neste botão, ou `null`. */
function activeLabel(key: FilterKey, filters: TransactionFilters, state: AppState): string | null {
  switch (key) {
    case "kind":
      return filters.kind === null ? null : filters.kind === "income" ? "Receitas" : "Despesas";
    case "categoryId":
      if (filters.categoryId === null) return null;
      return filters.categoryId === NONE
        ? "Sem categoria"
        : resolveCategoryName(state, filters.categoryId);
    case "paymentMethodId":
      if (filters.paymentMethodId === null) return null;
      return filters.paymentMethodId === NONE
        ? "Sem forma de pagamento"
        : resolvePaymentMethodName(state, filters.paymentMethodId);
    case "userId":
      if (filters.userId === null) return null;
      return findUser(state, filters.userId)?.name ?? "Autor removido";
  }
}

/** Botão de um filtro. Com valor, ele mostra o valor e ganha ao lado o × que o remove. */
function FilterButton({
  name,
  value,
  open,
  inline,
  onToggle,
  onRemove,
}: {
  name: string;
  value: string | null;
  open: boolean;
  /** Fileira de uma linha que rola: o botão guarda a própria largura em vez de encolher. */
  inline: boolean;
  onToggle: (button: HTMLElement) => void;
  onRemove: (button: HTMLElement) => void;
}) {
  const on = value !== null;
  return (
    <div
      class={`flex h-11 items-center rounded-full text-sm font-semibold ${
        inline ? "max-w-64 shrink-0 scroll-mx-5" : "max-w-full min-w-0"
      } ${
        on
          ? "bg-accent-900 text-accent-200"
          : "bg-surface text-fg shadow-[inset_0_0_0_1px_var(--color-divider)]"
      }`}
    >
      <button
        type="button"
        data-filter=""
        aria-label={on ? `${name}: ${value}` : name}
        aria-expanded={open}
        aria-controls={open ? PANEL_ID : undefined}
        onClick={(event) => onToggle(event.currentTarget)}
        class={`hf-press flex h-full min-w-11 items-center whitespace-nowrap gap-1.5 rounded-full ${
          on ? "pr-1 pl-3.5" : "pr-3 pl-3.5"
        }`}
      >
        <span class="truncate">{value ?? name}</span>
        {!on && (
          <Icon
            name="caret-down"
            size={14}
            class={`text-muted transition-[rotate] duration-200 ease-out-soft ${
              open ? "rotate-180" : ""
            }`}
          />
        )}
      </button>
      {on && (
        <button
          type="button"
          aria-label={`Remover filtro ${value}`}
          onClick={(event) => onRemove(event.currentTarget)}
          class="hf-press grid size-11 shrink-0 place-items-center rounded-full"
        >
          <Icon name="x" size={14} />
        </button>
      )}
    </div>
  );
}

function Option({
  checked,
  onSelect,
  lead,
  children,
}: {
  checked: boolean;
  onSelect: () => void;
  /** Tile, cor do cartão ou avatar, antes do nome. */
  lead?: ComponentChildren;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onSelect}
      class={`hf-press inline-flex h-11 max-w-full min-w-0 items-center gap-2 rounded-full pr-3.5
        text-sm font-semibold ${lead === undefined ? "pl-3.5" : "pl-1.5"} ${
          checked
            ? "bg-accent-900 text-accent-200 shadow-[inset_0_0_0_2px_var(--color-accent)]"
            : "bg-surface-2"
        }`}
    >
      {lead}
      <span class="min-w-0 truncate">{children}</span>
    </button>
  );
}

export interface FilterRowProps {
  state: AppState;
  filters: TransactionFilters;
  onChange: (filters: TransactionFilters) => void;
  /**
   * Fileira sempre à vista, numa linha só que rola para o lado (Extrato). Sem ele os botões
   * quebram em linhas e a fileira se abre com movimento, como a do Início pede.
   */
  inline?: boolean;
}

/**
 * Os filtros na própria lista: um botão por filtro, e as opções do que foi tocado logo abaixo,
 * uma por vez. Escolher aplica na hora e recolhe as opções, sem rascunho nem confirmação: a
 * lista ao lado já é a prévia, e desfazer é o × do mesmo botão.
 */
export function FilterRow({ state, filters, onChange, inline = false }: FilterRowProps) {
  const [open, setOpen] = useState<FilterKey | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLFieldSetElement>(null);
  const holdPlace = useHoldPlace();
  // Botão que recebe o foco quando o tocado (uma opção, o × ou "Limpar") sai da tela.
  const refocus = useRef<number | null>(null);

  // Ao abrir pelo ícone, a segunda linha da fileira ficaria atrás da barra de abas em 360x740.
  // A que está sempre à vista não rola a página de quem acabou de abrir a tela.
  useEffect(() => {
    if (!inline) row.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  useEffect(() => {
    if (open !== null) panel.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);
  useEffect(() => {
    if (refocus.current === null) return;
    const buttons = row.current?.querySelectorAll<HTMLElement>("[data-filter]");
    const button = buttons?.[refocus.current];
    button?.focus({ preventScroll: true });
    // "Limpar" mora no fim da fileira e devolve o foco ao começo, que pode estar fora da vista.
    if (inline) button?.parentElement?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    refocus.current = null;
  });

  const users = Object.values(state.users).filter((user) => user.deletedAt === null);
  const buttons: { key: FilterKey; name: string }[] = [
    { key: "categoryId", name: "Categoria" },
    // Com um perfil só não há o que separar; um filtro já ativo continua removível.
    ...(users.length > 1 || filters.userId !== null
      ? [{ key: "userId" as const, name: "Quem lançou" }]
      : []),
    { key: "paymentMethodId", name: "Pagamento" },
    { key: "kind", name: "Tipo" },
  ];
  const active = buttons.some(({ key }) => filters[key] !== null);

  /**
   * Filtrar tira os cards do Início que ficam acima, e desfiltrar os devolve: a fileira fica
   * na mesma altura da janela para o próximo toque cair onde a pessoa está olhando.
   */
  function apply(next: TransactionFilters, focus: number) {
    holdPlace(row.current);
    refocus.current = focus;
    setOpen(null);
    onChange(next);
  }

  const pick = (key: FilterKey, patch: Partial<TransactionFilters>) =>
    apply(
      { ...filters, ...patch },
      buttons.findIndex((item) => item.key === key),
    );

  function pickKind(kind: TransactionKind | null) {
    const current = filters.categoryId === null ? undefined : state.categories[filters.categoryId];
    // Trocar o tipo solta a categoria que deixou de servir: com "Receitas", "Mercado" zeraria a
    // lista sem dizer por quê.
    const serves =
      current === undefined || kind === null || current.kind === "both" || current.kind === kind;
    pick("kind", { kind, categoryId: serves ? filters.categoryId : null });
  }

  function options(key: FilterKey) {
    if (key === "kind") {
      const kinds = [
        { value: null, label: "Todos" },
        { value: "expense", label: "Despesas" },
        { value: "income", label: "Receitas" },
      ] as const;
      return kinds.map(({ value, label }) => (
        <Option key={label} checked={filters.kind === value} onSelect={() => pickKind(value)}>
          {label}
        </Option>
      ));
    }

    if (key === "userId") {
      return (
        <>
          <Option checked={filters.userId === null} onSelect={() => pick(key, { userId: null })}>
            Todos
          </Option>
          {users.map((user) => (
            <Option
              key={user.id}
              checked={filters.userId === user.id}
              onSelect={() => pick(key, { userId: user.id })}
              lead={<Avatar name={user.name} color={user.color} avatar={user.avatar} size={32} />}
            >
              {user.name}
            </Option>
          ))}
        </>
      );
    }

    if (key === "paymentMethodId") {
      const set = (paymentMethodId: string | null) => () => pick(key, { paymentMethodId });
      return (
        <>
          <Option checked={filters.paymentMethodId === null} onSelect={set(null)}>
            Todas
          </Option>
          <Option checked={filters.paymentMethodId === NONE} onSelect={set(NONE)}>
            Sem forma de pagamento
          </Option>
          {listPaymentMethods(state).map((method) => (
            <Option
              key={method.id}
              checked={filters.paymentMethodId === method.id}
              onSelect={set(method.id)}
              lead={
                isCreditCard(method) ? (
                  <CardMark color={method.color} size={32} />
                ) : (
                  <CircleTile icon={method.icon} color={method.color} size={32} />
                )
              }
            >
              {method.name}
            </Option>
          ))}
        </>
      );
    }

    const set = (categoryId: string | null) => () => pick(key, { categoryId });
    // Só as que servem ao tipo escolhido; a marcada sobe, para não ficar fora da parte à vista.
    const categories =
      filters.kind === null ? listCategories(state) : listCategoriesFor(state, filters.kind);
    const isPicked = (category: { id: string }) => category.id === filters.categoryId;
    return (
      <>
        <Option checked={filters.categoryId === null} onSelect={set(null)}>
          Todas
        </Option>
        <Option checked={filters.categoryId === NONE} onSelect={set(NONE)}>
          Sem categoria
        </Option>
        {[...categories.filter(isPicked), ...categories.filter((item) => !isPicked(item))].map(
          (category) => (
            <Option
              key={category.id}
              checked={isPicked(category)}
              onSelect={set(category.id)}
              lead={<CircleTile icon={category.icon} color={category.color} size={32} />}
            >
              {category.name}
            </Option>
          ),
        )}
      </>
    );
  }

  return (
    // O arraste entre abas mora no <main> e começa no pointerdown: parado aqui, deslizar sobre os
    // filtros não troca de aba.
    <div
      class={inline ? "mt-3" : "hf-disclose mt-3"}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div
        ref={row}
        // Na que rola, a folga de 4px em cima e embaixo é do anel de foco, que o corte comeria.
        class={`flex items-center gap-2 ${
          inline
            ? "-mx-5 -my-1 overflow-x-auto overscroll-x-contain px-5 py-1 [scrollbar-width:none]"
            : "scroll-mb-[calc(6rem+env(safe-area-inset-bottom))] flex-wrap"
        }`}
      >
        {buttons.map(({ key, name }, index) => (
          <FilterButton
            key={key}
            name={name}
            value={activeLabel(key, filters, state)}
            open={open === key}
            inline={inline}
            onToggle={() => setOpen(open === key ? null : key)}
            onRemove={() => apply({ ...filters, [key]: null }, index)}
          />
        ))}
        {active && (
          <button
            type="button"
            // A busca tem o próprio ×: "Limpar" solta só os filtros.
            onClick={() => apply({ ...NO_FILTERS, query: filters.query }, 0)}
            class="hf-press h-11 min-w-11 shrink-0 px-2 text-sm font-semibold text-accent-300"
          >
            Limpar
          </button>
        )}
      </div>
      {open !== null && (
        <fieldset
          key={open}
          id={PANEL_ID}
          ref={panel}
          class="hf-disclose mt-2 scroll-mt-4 scroll-mb-[calc(6rem+env(safe-area-inset-bottom))] rounded-[20px]
            bg-surface shadow-[var(--hf-card-ring)]"
        >
          <legend class="sr-only">{buttons.find((item) => item.key === open)?.name}</legend>
          {/* 236 px cortam a quinta fileira ao meio: é o que diz que a lista rola. */}
          <div class="flex max-h-[236px] flex-wrap gap-2 overflow-y-auto overscroll-contain p-3">
            {options(open)}
          </div>
        </fieldset>
      )}
    </div>
  );
}
