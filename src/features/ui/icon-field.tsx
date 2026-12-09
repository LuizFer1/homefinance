import type { JSX } from "preact";
import { Icon } from "../icons/icon";

type NativeInput = Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "class" | "icon">;

export interface IconFieldProps extends NativeInput {
  /** Nome Phosphor do glifo à esquerda (lápis no nome, cartão no cartão). */
  icon: string;
  class?: string;
}

/**
 * Campo de texto com glifo à esquerda, como o nome nas pranchas de cadastro.
 *
 * O contorno é do invólucro (`focus-within`), e não do input: o glifo fica dentro
 * do mesmo campo de 52px e o anel de foco acompanha o conjunto. Mesmas medidas do
 * `FIELD_PAGE` (raio 16, `surface-2`, anel `divider` virando `accent` ao focar).
 */
export function IconField({ icon, class: className = "", ...input }: IconFieldProps) {
  return (
    <div
      class={`flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-surface-2 px-4
        shadow-[inset_0_0_0_1px_var(--color-divider)] transition-shadow duration-150
        focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]
        has-[[aria-invalid=true]]:shadow-[inset_0_0_0_2px_var(--color-danger)]
        has-[[aria-invalid=true]]:focus-within:shadow-[inset_0_0_0_2px_var(--color-danger)]
        ${className}`.trim()}
    >
      <Icon name={icon} size={18} class="shrink-0 text-muted" />
      <input
        {...input}
        class="min-w-0 flex-1 bg-transparent py-3 text-base font-medium text-fg outline-none
          placeholder:text-muted focus-visible:outline-none"
      />
    </div>
  );
}
