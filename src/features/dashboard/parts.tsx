import type { ComponentChildren } from "preact";
import { monthLabelLong } from "../../domain/projections/periods";

/** Nome do mês sem o ano ("agosto"), para as frases de comparação. */
export function monthWord(month: string): string {
  return monthLabelLong(month).split(" ")[0] ?? "";
}

/** "Agosto", para o começo de linha. */
export function monthTitle(month: string): string {
  return monthWord(month).replace(/^./u, (letter) => letter.toLocaleUpperCase("pt-BR"));
}

/** Card com texto e gráfico. */
export const CARD = "rounded-[20px] bg-surface p-4 shadow-[var(--hf-card-ring)]";
/** Card só de linhas: o respiro vertical é das linhas, que vão de borda a borda no toque. */
export const LIST = "rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]";

export interface BlockProps {
  title: string;
  children: ComponentChildren;
}

/**
 * Um bloco do Resumo. O título fica **fora** do card: com ele dentro, cada card tinha o
 * mesmo peso e a tela lia como várias coisas soltas em vez de poucas perguntas.
 */
export function Block({ title, children }: BlockProps) {
  return (
    <section aria-label={title}>
      <h2 class="mb-2 text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
      {children}
    </section>
  );
}
