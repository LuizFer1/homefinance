import { digitsOf, maskDigits } from "../../domain/money/mask";
import { LABEL } from "../ui/field";
import { IconField } from "../ui/icon-field";

/** Campo de texto com rótulo e glifo à esquerda (`IconField`), do mesmo tamanho do de dinheiro. */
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
      <IconField
        id={id}
        name={id}
        icon={icon}
        type="text"
        autocomplete="off"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onInput={(event) => onValue(event.currentTarget.value)}
        class="mt-2"
      />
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
        class={`mt-2 flex h-[52px] items-center gap-2.5 rounded-2xl bg-surface-2 px-4 transition-shadow
          duration-150 ${
            invalid
              ? "shadow-[inset_0_0_0_2px_var(--color-danger)] focus-within:shadow-[inset_0_0_0_2px_var(--color-danger)]"
              : "shadow-[inset_0_0_0_1px_var(--color-divider)] focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]"
          }`}
      >
        <span class="text-[13px] font-medium text-muted">R$</span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autocomplete="off"
          placeholder="0,00"
          aria-invalid={invalid ? "true" : undefined}
          value={maskDigits(digits)}
          onInput={(event) => onDigits(digitsOf(event.currentTarget))}
          class="hf-num min-w-0 flex-1 bg-transparent text-[22px] font-bold outline-none placeholder:font-medium placeholder:text-muted"
        />
      </div>
    </div>
  );
}
