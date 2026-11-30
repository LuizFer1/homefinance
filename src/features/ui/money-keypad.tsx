import { MAX_DIGITS, MAX_MINOR, onlyDigits } from "../../domain/money/mask";
import { Icon } from "../icons/icon";

export interface MoneyKeypadProps {
  /** Dígitos do valor em centavos, como o campo de dinheiro os guarda. */
  digits: string;
  onDigits: (next: string) => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"] as const;

const KEY_CLASS =
  "hf-press grid h-[54px] place-items-center rounded-2xl bg-surface-2 text-2xl font-medium text-fg";

/**
 * Teclado numérico do valor. Cada tecla acrescenta dígitos e passa pelo mesmo
 * `onlyDigits` do campo (zeros à esquerda somem); respeita `MAX_MINOR`.
 */
export function MoneyKeypad({ digits, onDigits }: MoneyKeypadProps) {
  function press(key: string) {
    // `onlyDigits` cortaria o excedente e "00" viraria um dígito só; recusar a
    // tecla inteira mantém o valor que já estava na tela.
    const joined = (digits + key).replace(/^0+/, "");
    if (joined.length > MAX_DIGITS || Number(joined) > MAX_MINOR) return;
    onDigits(onlyDigits(joined));
  }

  return (
    <fieldset aria-label="Teclado de valor" class="m-0 grid min-w-0 grid-cols-3 gap-2 border-0 p-0">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={key === "00" ? "Dois zeros" : undefined}
          onClick={() => press(key)}
          class={KEY_CLASS}
        >
          {key}
        </button>
      ))}
      <button
        type="button"
        aria-label="Apagar"
        onClick={() => digits !== "" && onDigits(onlyDigits(digits.slice(0, -1)))}
        class={KEY_CLASS}
      >
        <Icon name="backspace" size={24} />
      </button>
    </fieldset>
  );
}
