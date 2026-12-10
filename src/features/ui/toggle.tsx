import type { ComponentChildren } from "preact";

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Rótulo principal da linha — é o nome acessível do checkbox. */
  label: string;
  /** Linha de apoio abaixo do rótulo. */
  hint?: ComponentChildren;
  class?: string;
}

/**
 * Interruptor 52×32 do redesign sobre um checkbox nativo.
 *
 * O checkbox continua lá (escondido, não removido): Espaço, foco e o anúncio de
 * "marcado" vêm do navegador. A linha inteira é o `<label>`, então o alvo de
 * toque é a largura do card, não os 52px do trilho.
 */
export function Toggle({ checked, onChange, label, hint, class: className = "" }: ToggleProps) {
  return (
    <label
      class={`flex min-h-11 cursor-pointer items-center justify-between gap-3 ${className}`.trim()}
    >
      <span class="min-w-0">
        <span class="block text-[15px] font-medium text-fg">{label}</span>
        {hint !== undefined && (
          <span class="mt-0.5 block text-[13px] leading-snug text-muted">{hint}</span>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        class="peer sr-only"
      />
      <span
        aria-hidden="true"
        class={`relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors duration-150
          peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2
          peer-focus-visible:outline-accent ${
            checked ? "border-accent bg-accent" : "border-muted bg-transparent"
          }`}
      >
        <span
          class={`absolute top-1/2 -translate-y-1/2 rounded-full
            transition-[left,width,height,background-color] duration-200 ease-out-soft ${
              checked
                ? "left-[22px] size-6 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.3)]"
                : "left-1.5 size-4 bg-muted"
            }`}
        />
      </span>
    </label>
  );
}
