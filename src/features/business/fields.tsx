import { digitsOf, maskDigits } from "../../domain/money/mask";
import { Icon } from "../icons/icon";
import { LABEL } from "../ui/field";

/**
 * Campo de texto das pranchas do negócio: ícone à esquerda e o mesmo fundo
 * `surface-2` do campo de dinheiro, para os dois ficarem lado a lado sem diferença.
 */
export function TextField({
  id,
  label,
  icon,
  value,
  onValue,
  placeholder,
  maxLength,
}: {
  id: string;
  label: string;
  icon: string;
  value: string;
  onValue: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <div>
      <label for={id} class={LABEL}>
        {label}
      </label>
      <div
        class="mt-2 flex h-14 items-center gap-3 rounded-2xl bg-surface-2 px-4 shadow-[inset_0_0_0_1px_var(--color-divider)]
          transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]"
      >
        <Icon name={icon} size={18} class="shrink-0 text-muted" />
        <input
          id={id}
          name={id}
          type="text"
          autocomplete="off"
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onInput={(event) => onValue(event.currentTarget.value)}
          class="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-muted"
        />
      </div>
    </div>
  );
}

/**
 * Campo de dinheiro dos sheets de bens e dívidas: só dígitos, lidos como centavos
 * (`digitsOf`/`maskDigits`). `<input>` de verdade, para o teclado numérico e o
 * leitor de tela.
 */
export function MoneyField({
  id,
  label,
  digits,
  onDigits,
  invalid = false,
}: {
  id: string;
  label: string;
  digits: string;
  onDigits: (digits: string) => void;
  invalid?: boolean;
}) {
  return (
    <div>
      <label for={id} class={LABEL}>
        {label}
      </label>
      <div
        class={`mt-2 flex h-14 items-center gap-2 rounded-2xl bg-surface-2 px-4 transition-shadow
          duration-150 focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)] ${
            invalid
              ? "shadow-[inset_0_0_0_2px_var(--color-danger)]"
              : "shadow-[inset_0_0_0_1px_var(--color-divider)]"
          }`}
      >
        <span class="text-sm font-medium text-muted">R$</span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autocomplete="off"
          placeholder="0,00"
          aria-invalid={invalid ? "true" : undefined}
          value={maskDigits(digits)}
          onInput={(event) => onDigits(digitsOf(event.currentTarget))}
          class="hf-num min-w-0 flex-1 bg-transparent text-xl font-bold outline-none placeholder:font-medium placeholder:text-muted"
        />
      </div>
    </div>
  );
}
