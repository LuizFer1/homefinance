import { appendKey, MAX_DIGITS, onlyDigits } from "../../domain/money/mask";
import { Icon } from "../icons/icon";

export interface MoneyKeypadProps {
  /** Dígitos do valor em centavos, como o campo de dinheiro os guarda. */
  digits: string;
  onDigits: (next: string) => void;
  /**
   * Teclas de 44 px já a partir de 830 px de altura (o normal só desce a 44 nos 760). A edição
   * acrescenta a linha do autor e de "Mais campos" acima do teclado, e sem isto a última fileira
   * descia sob o rodapé fixo em 360x776 e 360x800 (#142).
   */
  compact?: boolean;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"] as const;

const KEY_BASE =
  "hf-press grid place-items-center rounded-2xl bg-surface-2 text-2xl font-medium text-fg";
const KEY_CLASS = `${KEY_BASE} h-[54px] short:h-[48px] shorter:h-[44px]`;
// 44 px é o piso de toque do app: em telas de até 830 px já é a tecla.
const KEY_COMPACT = `${KEY_BASE} h-[54px] short:h-[44px]`;

/**
 * Teclado numérico do valor. Cada tecla acrescenta dígitos e passa pelo mesmo
 * `onlyDigits` do campo (zeros à esquerda somem); respeita `MAX_MINOR`.
 */
export function MoneyKeypad({ digits, onDigits, compact = false }: MoneyKeypadProps) {
  const keyClass = compact ? KEY_COMPACT : KEY_CLASS;
  function press(key: string) {
    // Tecla recusada pelo teto: nada muda, e a tela não recebe um onDigits à toa.
    if (digits.length + key.length > MAX_DIGITS) return;
    onDigits(appendKey(digits, key));
  }

  return (
    <fieldset
      aria-label="Teclado de valor"
      class={`m-0 grid min-w-0 grid-cols-3 gap-2 border-0 p-0 shorter:gap-1 ${compact ? "short:gap-1" : ""}`}
    >
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={key === "00" ? "Dois zeros" : undefined}
          onClick={() => press(key)}
          class={keyClass}
        >
          {key}
        </button>
      ))}
      <button
        type="button"
        aria-label="Apagar"
        onClick={() => digits !== "" && onDigits(onlyDigits(digits.slice(0, -1)))}
        class={keyClass}
      >
        <Icon name="backspace" size={24} />
      </button>
    </fieldset>
  );
}
