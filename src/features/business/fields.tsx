import { AmountField } from "../ui/amount-field";
import { LABEL } from "../ui/field";
import { Field } from "../ui/form-field";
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
  error = null,
}: {
  id: string;
  label: string;
  icon: string;
  value: string;
  onValue: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  /** Erro logo abaixo do campo; nulo = válido. */
  error?: string | null;
}) {
  return (
    <Field id={id} label={label} error={error}>
      {(control) => (
        <IconField
          {...control}
          name={id}
          icon={icon}
          type="text"
          autocomplete="off"
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onInput={(event) => onValue(event.currentTarget.value)}
        />
      )}
    </Field>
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
  error = null,
}: {
  id: string;
  label: string;
  digits: string;
  onDigits: (digits: string) => void;
  /** Erro logo abaixo do campo; nulo = válido. */
  error?: string | null;
}) {
  return (
    <div class="text-center">
      <p aria-hidden="true" class={LABEL}>
        {label}
      </p>
      <AmountField id={id} label={label} digits={digits} onDigits={onDigits} error={error} />
    </div>
  );
}
