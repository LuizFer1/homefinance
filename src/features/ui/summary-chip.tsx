import type { ComponentChildren } from "preact";

export interface SummaryChipProps {
  /** Ponto ou tile à esquerda. */
  leading?: ComponentChildren;
  title: string;
  /** "· Hoje · não repete" — atenuado a 55%. */
  context?: string;
  /** Valor à direita. */
  trailing?: ComponentChildren;
  /**
   * Nome em até duas linhas em vez de uma só cortada com reticências: nas prévias de cadastro o
   * nome é o que a pessoa vai conferir, e "Notebook Dell Pre…" não deixa conferir.
   */
  wrap?: boolean;
}

/**
 * Faixa-resumo dos passos 2 em diante: mostra o que já foi preenchido.
 *
 * Existe porque os passos seguintes decidem coisas que só fazem sentido com o
 * primeiro à vista — escolher a categoria de "Mercado, −R$ 254,30" é outra
 * pergunta que escolher a categoria de um lançamento sem rosto.
 */
export function SummaryChip({ leading, title, context, trailing, wrap = false }: SummaryChipProps) {
  return (
    <div class="flex min-h-11 items-center gap-2.5 rounded-lg bg-surface-2 px-3 py-2.5 text-sm">
      {leading}
      <span class={`min-w-0 flex-1 ${wrap ? "line-clamp-2 [overflow-wrap:anywhere]" : "truncate"}`}>
        <span class="font-medium">{title}</span>
        {context !== undefined && context !== "" && <span class="text-muted"> · {context}</span>}
      </span>
      {trailing !== undefined && <span class="hf-num shrink-0 font-medium">{trailing}</span>}
    </div>
  );
}
