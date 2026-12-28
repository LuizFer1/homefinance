import type { ComponentChildren } from "preact";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";

/**
 * Chip selecionável (Data, Tipo de pagamento, Frequência): cápsula de 40px.
 * Normal em `surface-2` com anel `divider`; marcado com anel de acento, fundo
 * `accent-900` e texto `accent-200`. O anel é `box-shadow` inset (não borda)
 * para o chip não mudar de tamanho ao marcar. O `after` leva o alvo de toque de 40 a 44px sem
 * mudar o desenho, e `max-w-full` faz o nome longo de um cartão ou categoria cortar dentro do
 * chip: sem ele o chip saía da tela e o sheet inteiro rolava de lado.
 */
export function chipClass(on: boolean): string {
  return (
    "hf-press relative inline-flex h-10 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full " +
    "px-3.5 text-sm font-semibold after:absolute after:inset-x-0 after:-inset-y-0.5 " +
    "has-[:focus-visible]:outline-2 " +
    "has-[:focus-visible]:outline-accent " +
    (on
      ? "bg-accent-900 text-accent-200 shadow-[inset_0_0_0_1.5px_var(--color-accent)]"
      : "bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--color-divider)]")
  );
}

export interface RadioChipProps {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  icon?: string;
  /** Token de cor: desenha a bolinha da cor (um cartão se reconhece por ela). */
  color?: string;
  children: ComponentChildren;
}

/** Chip que é um rádio nativo — ver o porquê em `segmented.tsx`. */
export function RadioChip({
  name,
  value,
  checked,
  onSelect,
  icon,
  color,
  children,
}: RadioChipProps) {
  return (
    <label class={chipClass(checked)}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        class="sr-only"
      />
      {color !== undefined && (
        <span
          aria-hidden="true"
          class="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: cssVarForToken(color) }}
        />
      )}
      {icon !== undefined && <Icon name={icon} size={16} />}
      {icon === undefined && checked && <Icon name="check" size={14} />}
      <span class="truncate">{children}</span>
    </label>
  );
}

export type StatusTone = "ok" | "warning" | "danger" | "accent" | "outline" | "dashed";

const STATUS_TONE: Record<StatusTone, string> = {
  ok: "bg-income/[0.16] text-income-fg",
  warning: "bg-warning/10 text-warning-fg",
  // `danger-fg`, não `expense-fg`: o texto de status precisa de contraste no claro.
  danger: "bg-danger/10 text-danger-fg",
  accent: "bg-accent-900 text-accent-200",
  outline: "text-muted shadow-[inset_0_0_0_1px_var(--color-divider)]",
  dashed: "border border-dashed border-muted text-muted",
};

export interface StatusChipProps {
  tone: StatusTone;
  /** Nome Phosphor opcional (o "Coberta" leva um check). */
  icon?: string;
  children: ComponentChildren;
}

/**
 * Selo de estado (Coberta, "2 contas", Não entendi, Vencida, rótulo de conta,
 * Parcial, Sem meta): 28px, texto 12, só informa — não é tocável.
 */
export function StatusChip({ tone, icon, children }: StatusChipProps) {
  return (
    <span
      class={`inline-flex h-7 items-center gap-[5px] whitespace-nowrap rounded-full px-2.5 text-xs font-semibold ${STATUS_TONE[tone]}`}
    >
      {icon !== undefined && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}
