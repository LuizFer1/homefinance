import { digitsOf, maskDigits } from "../../domain/money/mask";
import { FIELD_ERROR, HINT } from "./field";
import { fieldErrorId } from "./form-field";
import { fittedSize } from "./money";

/** Corpo do valor até 11 caracteres; acima disso desce por degraus (`fittedSize`). */
const AMOUNT_SIZE = 44;

/** Abaixo disto a legenda "digite com os centavos" aparece. */
const LEGEND_BELOW_DIGITS = 3;

/** Tem legenda a mostrar para este tanto de dígitos digitados? */
export const needsCentsLegend = (digits: string) => digits.length < LEGEND_BELOW_DIGITS;

/** "Digite com os centavos": sem tecla "00" fora do lançamento, 5000 vira R$ 50,00. */
export function CentsLegend({ id }: { id?: string }) {
  return (
    <p id={id} class={`${HINT} mt-0 text-center`}>
      Digite com os centavos: 5000 vira R$ 50,00
    </p>
  );
}

/**
 * Valor do sheet: número grande (44px/700) centrado, com "R$" a 0.6em em `muted`.
 *
 * É um `<input>` de verdade e não texto desenhado com cursor falso: o teclado
 * numérico, a seleção e o leitor de tela dependem do campo real. O caret nativo
 * ganha a cor de acento. A largura acompanha o que foi digitado (em `ch`, com os
 * algarismos tabulares) para o conjunto "R$ valor" ficar centrado no sheet.
 *
 * A fonte desce por degraus conforme o comprimento do texto (como o `Money` com `fit`): a
 * 44 px fixos, a partir de R$ 10 milhões o campo passava da largura do sheet em 360 px e o
 * primeiro dígito sumia à esquerda. Ponto e vírgula pesam meio `ch`: são bem mais estreitos
 * que um algarismo, e contá-los inteiros deixava o campo largo demais.
 */
export function AmountField({
  id,
  digits,
  onDigits,
  describedBy,
  error = null,
  label = "Valor",
}: {
  id: string;
  digits: string;
  onDigits: (digits: string) => void;
  /** Id do aviso/erro abaixo do campo, para o leitor de tela lê-lo junto do valor. */
  describedBy?: string;
  /** Erro sob o valor (`role="alert"`, ligado ao campo); nulo = válido. */
  error?: string | null;
  /** Nome acessível do campo (o rótulo visível, quando há, fica por conta de quem chama). */
  label?: string;
}) {
  const shown = maskDigits(digits);
  // Sem tecla "00" fora do lançamento, quem digita 5000 esperando R$ 5.000 grava R$ 50,00. A
  // dica some quando já há centavos e reais (três dígitos ou mais), e cede ao erro.
  const showLegend = needsCentsLegend(digits) && error === null;
  const legendId = `${id}-legend`;
  const describedIds = [
    error !== null ? fieldErrorId(id) : null,
    showLegend ? legendId : null,
    describedBy,
  ]
    .filter(Boolean)
    .join(" ");
  const punctuation = shown.replace(/[0-9]/g, "").length;
  const columns = shown.length - punctuation / 2;

  return (
    <>
      <label for={id} class="sr-only">
        {label}
      </label>
      <div
        class="hf-num flex items-baseline justify-center gap-[0.25em] py-1 leading-[1.1] font-bold tracking-[-0.03em]"
        style={{ fontSize: `${fittedSize(AMOUNT_SIZE, shown.length)}px` }}
      >
        <span aria-hidden="true" class="text-[0.6em] font-medium tracking-normal text-muted">
          R$
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autocomplete="off"
          placeholder="0,00"
          aria-invalid={error !== null ? true : undefined}
          aria-describedby={describedIds === "" ? undefined : describedIds}
          value={shown}
          onInput={(event) => onDigits(digitsOf(event.currentTarget))}
          style={{ width: `${Math.max(4, columns) + 0.5}ch` }}
          class="min-w-0 bg-transparent text-center caret-accent outline-none placeholder:text-muted aria-invalid:text-danger-fg"
        />
      </div>
      {showLegend && <CentsLegend id={legendId} />}
      {error !== null && (
        <p id={fieldErrorId(id)} role="alert" class={`${FIELD_ERROR} justify-center`}>
          {error}
        </p>
      )}
    </>
  );
}
