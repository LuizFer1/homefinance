import { hideValues } from "../privacy/privacy";
import { moneyParts } from "./money";

export interface BigMoneyProps {
  minor: number;
  /** Tamanho do número em px; "R$" sai a 0.6em em `muted`. */
  size: number;
  class?: string;
}

/**
 * Valor de destaque das pranchas de cartão e orçamento: número em peso 700, "R$" a
 * 0.6em em `muted` e centavos no tamanho cheio.
 *
 * Não é o `Money`: aquele atenua os centavos (o desenho do saldo do Início), e estas
 * pranchas pedem o valor inteiro legível. Com a privacidade ligada a máscara vem de
 * `moneyParts`, então o número nunca chega ao texto.
 */
export function BigMoney({ minor, size, class: className = "" }: BigMoneyProps) {
  const { sign, whole, cents } = moneyParts(minor);
  const hidden = hideValues.value;

  return (
    <span
      class={`hf-num inline-flex items-baseline whitespace-nowrap font-bold tracking-[-0.03em] ${className}`.trim()}
      style={{ fontSize: `${size}px`, lineHeight: 1.1 }}
    >
      <span class="sr-only">{hidden ? "valor oculto" : `${sign}R$ ${whole}${cents}`}</span>
      <span aria-hidden="true" class="inline-flex items-baseline">
        {sign}
        <span
          class="mr-[0.2em] font-medium tracking-normal text-muted"
          style={{ fontSize: "0.6em" }}
        >
          R$
        </span>
        {whole}
        {cents}
      </span>
    </span>
  );
}
