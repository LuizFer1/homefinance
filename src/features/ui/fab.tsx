import type { ComponentChildren } from "preact";
import { Icon } from "../icons/icon";

export interface FabProps {
  onClick: () => void;
  /**
   * Texto ao lado do "+" ("Lançamento"). Mesmo recolhido ele segue na árvore de
   * acessibilidade: é o nome do botão.
   */
  children: ComponentChildren;
  /**
   * Só o "+", num círculo de 56px. A pílula com texto tinha uns 165px e, parada sobre a coluna
   * dos valores, cobria "Limpar filtros", a busca e os números da lista (#180, INI-3); com lista à
   * vista o botão já é conhecido e basta o "+".
   */
  compact?: boolean;
}

/**
 * Botão de ação flutuante da prancha: `highlight` de 56px de altura. Só o desenho —
 * a posição (fixa sobre a barra de abas) fica com quem o monta, porque ela
 * depende da casca e não do botão.
 *
 * O texto some por `max-width` e não por desmontar: a pílula encolhe em vez de trocar de
 * forma, e o nome acessível não pisca. A transição fica no rótulo porque `hf-press` já
 * ocupa o `transition` do botão.
 */
export function Fab({ onClick, children, compact = false }: FabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-compact={compact ? "true" : "false"}
      class="hf-press inline-flex h-14 items-center rounded-full bg-highlight px-[17px]
        text-base font-semibold text-on-highlight shadow-[var(--hf-shadow)]"
    >
      <Icon name="plus" size={22} />
      <span
        class={`overflow-hidden whitespace-nowrap transition-[max-width,padding,opacity] duration-200 ease-out-soft ${
          compact ? "max-w-0 pr-0 pl-0 opacity-0" : "max-w-40 pr-[5px] pl-2 opacity-100"
        }`}
      >
        {children}
      </span>
    </button>
  );
}
