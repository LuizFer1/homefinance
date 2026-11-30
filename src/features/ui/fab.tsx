import type { ComponentChildren } from "preact";
import { Icon } from "../icons/icon";

export interface FabProps {
  onClick: () => void;
  /** Texto ao lado do "+" ("Lançamento"). */
  children: ComponentChildren;
}

/**
 * Botão de ação flutuante da prancha: pílula `highlight` de 56px. Só o desenho —
 * a posição (fixa sobre a barra de abas) fica com quem o monta, porque ela
 * depende da casca e não do botão.
 */
export function Fab({ onClick, children }: FabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      class="hf-press inline-flex h-14 items-center gap-2 rounded-full bg-highlight pr-[22px] pl-[18px]
        text-base font-semibold text-on-highlight shadow-[var(--hf-shadow)]"
    >
      <Icon name="plus" size={22} />
      {children}
    </button>
  );
}
