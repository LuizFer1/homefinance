import { useRef } from "preact/hooks";
import { Icon } from "../icons/icon";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon: string;
}

export interface TabBarProps<T extends string> {
  /** As quatro abas, na ordem da barra. */
  tabs: readonly TabItem<T>[];
  /** `null` nas telas fora da barra (Ajustes): nenhuma marcada. */
  current: T | null;
  onSelect: (id: T) => void;
  onCompose: () => void;
}

/** Coluna do "+", no meio das cinco. */
const COMPOSE_COLUMN = 2;

const columnOf = (index: number) => (index < COMPOSE_COLUMN ? index : index + 1);

/**
 * Barra de abas com o "+" no meio, alcançável em qualquer tela.
 *
 * A marca é uma pílula só, atrás dos botões, e não um fundo por aba: é o que a deixa deslizar de
 * uma para a outra. Sem aba marcada ela some onde estava, em vez de correr para outra coluna.
 */
export function TabBar<T extends string>({ tabs, current, onSelect, onCompose }: TabBarProps<T>) {
  const index = tabs.findIndex((tab) => tab.id === current);
  const column = useRef(0);
  if (index >= 0) column.current = columnOf(index);

  const tabButton = ({ id, label, icon }: TabItem<T>) => {
    const active = id === current;
    return (
      <button
        key={id}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => onSelect(id)}
        class={`hf-press relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 text-xs ${
          active ? "font-semibold text-fg" : "font-medium text-muted"
        }`}
      >
        <span
          class={`grid h-[30px] w-14 place-items-center transition-colors duration-200 ${
            active ? "text-accent" : ""
          }`}
        >
          <Icon name={icon} size={22} weight={active ? "fill" : "regular"} />
        </span>
        {label}
      </button>
    );
  };

  return (
    <nav
      aria-label="Seções"
      class="fixed inset-x-0 bottom-0 z-10 border-t border-divider bg-surface
        pb-[max(1.125rem,env(safe-area-inset-bottom))]"
    >
      <div class="relative mx-auto grid h-[var(--hf-nav-h)] w-full max-w-md grid-cols-5 px-1.5">
        {/* Repete a coluna de um botão, com uma linha de texto vazia no lugar do rótulo: assim a
            pílula cai atrás do ícone também com a fonte do sistema aumentada. */}
        <span
          aria-hidden="true"
          data-testid="tab-pill"
          class="hf-pill pointer-events-none absolute inset-y-0 left-1.5 flex w-[calc((100%-0.75rem)/5)] flex-col items-center justify-center gap-1 text-xs"
          style={{
            transform: `translateX(${column.current * 100}%)`,
            opacity: index >= 0 ? 1 : 0,
          }}
        >
          <span class="h-[30px] w-14 rounded-full bg-accent-900" />
          <span>&nbsp;</span>
        </span>
        {tabs.slice(0, COMPOSE_COLUMN).map(tabButton)}
        <button
          type="button"
          aria-label="Lançar"
          onClick={onCompose}
          class="hf-press relative grid size-[52px] place-items-center self-center justify-self-center rounded-full bg-highlight text-on-highlight"
        >
          <Icon name="plus" size={26} />
        </button>
        {tabs.slice(COMPOSE_COLUMN).map(tabButton)}
      </div>
    </nav>
  );
}
