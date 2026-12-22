import type { ComponentChildren } from "preact";
import { Icon } from "../icons/icon";
import { ThemeButton } from "../theme/theme-button";

export interface PageHeaderProps {
  title: string;
  /** Linha de apoio sob o título de sub-tela ("15 na conta Casa"). */
  subtitle?: string;
  /** Sub-telas: círculo de voltar à esquerda do título. Volta para a aba de onde foi aberta. */
  onBack?: () => void;
  /** Ação à direita do título ("+ Nova", seletor de mês). */
  action?: ComponentChildren;
}

/**
 * Cabeçalho de página da prancha. Aba: título 28/700. Sub-tela (com `onBack`):
 * voltar circular de 44px e título 20/700.
 */
export function PageHeader({ title, subtitle, onBack, action }: PageHeaderProps) {
  const sub = onBack !== undefined;

  return (
    <div class={`flex items-center ${sub ? "gap-1" : "gap-2"}`}>
      {sub && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          class="hf-press -ml-2 grid size-11 shrink-0 place-items-center rounded-full text-fg"
        >
          <Icon name="caret-left" size={20} />
        </button>
      )}
      <div class="min-w-0 flex-1">
        <h1
          class={`truncate font-bold ${
            sub ? "text-xl tracking-[-0.01em]" : "text-[28px] leading-[1.15] tracking-[-0.02em]"
          }`}
        >
          {title}
        </h1>
        {subtitle !== undefined && <p class="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
      </div>
      {action}
      {!sub && <ThemeButton />}
    </div>
  );
}
