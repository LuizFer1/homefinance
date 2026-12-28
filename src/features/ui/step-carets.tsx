import { Icon } from "../icons/icon";

export interface StepCaretsProps {
  /** Etapa atual e maior etapa alcançável, como no `Progress`. */
  current: number;
  maxReachable: number;
  onGo: (index: number) => void;
}

/**
 * Setas de etapa anterior e próxima: o par do arraste (`useSwipeNav`) para quem
 * não desliza. Moram no `aside` do `Progress`, ao fim da mesma linha, porque a
 * prancha não reserva uma faixa só para elas.
 */
export function StepCarets({ current, maxReachable, onGo }: StepCaretsProps) {
  const style =
    "hf-press relative grid size-9 after:absolute after:-inset-1 place-items-center rounded-full text-muted focus-visible:outline-offset-[-2px] enabled:hover:bg-fg/[0.06] disabled:opacity-30";

  return (
    <span class="flex gap-2">
      <button
        type="button"
        aria-label="Etapa anterior"
        disabled={current === 0}
        onClick={() => onGo(current - 1)}
        class={style}
      >
        <Icon name="caret-left" size={16} />
      </button>
      <button
        type="button"
        aria-label="Próxima etapa"
        disabled={current >= maxReachable}
        onClick={() => onGo(current + 1)}
        class={style}
      >
        <Icon name="caret-right" size={16} />
      </button>
    </span>
  );
}
