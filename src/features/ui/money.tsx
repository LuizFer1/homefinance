import { formatBRL } from "../../domain/money/money";
import { hideValues, MASK, MASK_DOTS } from "../privacy/privacy";

/** Sinal de menos tipográfico (U+2212), como pede o handoff. */
export const MINUS = "−";

export interface MoneyParts {
  /** "", "+" ou "−". */
  sign: string;
  /** Inteiro com separador de milhar: "4.305". */
  whole: string;
  /** Centavos com a vírgula: ",30". */
  cents: string;
}

/**
 * Parte o valor para o desenho do saldo: "R$" e centavos menores e atenuados.
 *
 * Reaproveita o `Intl` de `formatBRL` e só recorta a string, em vez de refazer
 * a formatação: separador de milhar e vírgula continuam vindo de um lugar só.
 */
export function moneyParts(minor: number, signed: "auto" | "always" = "auto"): MoneyParts {
  if (hideValues.value) return { sign: "", whole: MASK_DOTS, cents: "" };
  const text = formatBRL(Math.abs(minor)).replace(/^R\$\s*/u, "");
  const comma = text.lastIndexOf(",");
  const sign = minor < 0 ? MINUS : signed === "always" && minor > 0 ? "+" : "";

  return {
    sign,
    whole: comma === -1 ? text : text.slice(0, comma),
    cents: comma === -1 ? "" : text.slice(comma),
  };
}

/** Texto corrido com sinal tipográfico: "−R$ 254,30", "+R$ 6.500,00". */
export function signedBRL(minor: number, signed: "auto" | "always" = "auto"): string {
  if (hideValues.value) return MASK;
  const { sign, whole, cents } = moneyParts(minor, signed);
  // Espaço rígido como o do `Intl`: o valor não quebra linha entre "R$" e o número.
  return `${sign}R$ ${whole}${cents}`;
}

const WHOLE = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

/** Reais sem centavos ("R$ 2.412"): média é estimativa, centavo ali é falsa precisão. */
export function wholeBRL(minor: number): string {
  if (hideValues.value) return MASK;
  return WHOLE.format(Math.round(minor / 100));
}

/**
 * Sem ",00" quando o valor é redondo, com centavos quando não é: "R$ 500",
 * "R$ 333,33". Para valores exatos (guardado, depósito mensal), onde arredondar
 * mostraria um número que não foi movido; `wholeBRL` é para estimativas.
 */
export function compactBRL(minor: number): string {
  return minor % 100 === 0 ? wholeBRL(minor) : brl(minor);
}

/**
 * `formatBRL` das telas: com a privacidade ligada devolve a máscara. É o ponto
 * único por onde o valor chega ao texto — chamar `formatBRL` direto numa tela
 * vazaria o número por cima do botão de ocultar.
 */
export function brl(minor: number): string {
  return hideValues.value ? MASK : formatBRL(minor);
}

/**
 * Degraus do tamanho do saldo grande, pelo comprimento de sinal + inteiro + centavos
 * ("−1.234.567,89" tem 13). Determinístico de propósito: medir o texto no DOM dependeria
 * de layout (o happy-dom não tem) e piscaria na primeira pintura.
 *
 * Medido a 44 px na Inter bold, "R$" a 0,6em: cada caractere ocupa ~0,48em e o "R$" com
 * a folga ~1,6em, então n caracteres pedem ~(1,6 + 0,48 n)em. O miolo de uma tela de 360 px
 * tem 328 px: a 44 px cabem 11 caracteres; os degraus abaixo seguem 328 / (1,6 + 0,48 n),
 * arredondado para baixo, sem nunca cortar o dinheiro nem truncar com reticências.
 */
const FIT_STEPS: ReadonlyArray<{ maxChars: number; scale: number }> = [
  { maxChars: 11, scale: 1 },
  { maxChars: 12, scale: 0.95 },
  { maxChars: 13, scale: 0.9 },
  { maxChars: 14, scale: 0.85 },
];
const FIT_SMALLEST = 0.8;

/** Corpo em px do valor com `fit`: `size` até 11 caracteres, e menor a cada degrau acima. */
export function fittedSize(size: number, chars: number): number {
  const step = FIT_STEPS.find((candidate) => chars <= candidate.maxChars);
  return Math.round(size * (step?.scale ?? FIT_SMALLEST));
}

/**
 * Quadros de meia largura (grade de 2 colunas): o miolo útil tem ~111 px em 360, um terço do
 * saldo grande. Somar 3 ao comprimento faz os mesmos degraus de `fittedSize` descerem 3
 * caracteres antes: "R$ 12.000,00" (9) ainda cabe no corpo cheio, "R$ 123.456,78" (10) não.
 */
export const HALF_WIDTH_EXTRA = 3;

export interface FitAmountProps {
  minor: number;
  /** Corpo em px até o qual o valor cresce; abaixo disso ele encolhe por degraus. */
  size: number;
  /** Caracteres somados à contagem antes de escolher o degrau. */
  extra?: number;
  class?: string;
  testId?: string;
}

/**
 * Valor em texto corrido (com "R$ " e centavos) cujo corpo encolhe em vez de cortar. É o par
 * de `Money` para quadros estreitos: nunca `truncate` em dinheiro, porque "R$ 1.100…" some com
 * o que o quadro existe para mostrar.
 */
export function FitAmount({
  minor,
  size,
  extra = HALF_WIDTH_EXTRA,
  class: className = "",
  testId,
}: FitAmountProps) {
  const { sign, whole, cents } = moneyParts(minor);
  const fontSize = fittedSize(size, (sign + whole + cents).length + extra);

  return (
    <span
      data-testid={testId}
      class={`hf-num block whitespace-nowrap ${className}`.trim()}
      style={{ fontSize: `${fontSize}px` }}
    >
      {brl(minor)}
    </span>
  );
}

export interface MoneyProps {
  minor: number;
  signed?: "auto" | "always";
  /** Tamanho do inteiro em px. "R$" sai a 60%, atenuado; os centavos têm o tamanho cheio. */
  size: number;
  /**
   * `size` vira o teto: o corpo desce por degraus conforme o comprimento do texto
   * formatado, para o valor caber inteiro na largura (sem rolagem lateral nem corte).
   */
  fit?: boolean;
  class?: string;
  /** Cor do "R$". Padrão `text-muted`; em valor negativo ele acompanha a cor do valor. */
  unitClass?: string;
  testId?: string;
}

/**
 * Valor grande (saldo, saldo do mês): número em peso 700, "R$" a 0.6em em
 * `muted` e centavos no tamanho cheio, como nas pranchas.
 */
export function Money({
  minor,
  signed = "auto",
  size,
  fit = false,
  class: className = "",
  unitClass,
  testId,
}: MoneyProps) {
  const { sign, whole, cents } = moneyParts(minor, signed);
  const hidden = hideValues.value;
  const unit = unitClass ?? (minor < 0 ? "" : "text-muted");
  const fontSize = fit ? fittedSize(size, (sign + whole + cents).length) : size;

  return (
    <span
      data-testid={testId}
      class={`hf-num inline-flex items-baseline font-bold tracking-[-0.03em] ${className}`.trim()}
      style={{ fontSize: `${fontSize}px`, lineHeight: 1.1 }}
    >
      {/* O leitor de tela lê o valor inteiro de uma vez, não em três pedaços. */}
      <span class="sr-only">{hidden ? "valor oculto" : signedBRL(minor, signed)}</span>
      <span aria-hidden="true" class="inline-flex items-baseline">
        {sign}
        <span
          class={`${unit} font-medium tracking-normal ${hidden ? "mr-[0.3em]" : "mr-[0.4em]"}`}
          style={{ fontSize: hidden ? "0.62em" : "0.6em" }}
        >
          R$
        </span>
        {hidden ? <span class="tracking-[0.1em]">{whole}</span> : whole}
        {cents}
      </span>
    </span>
  );
}

const SHORT = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/**
 * Valor sem símbolo e sem centavos, curto para caber numa célula: "850",
 * "1,3 mil", "2 mi". Arredonda: serve para ler a escala, não para somar.
 */
export function shortBRL(minor: number): string {
  if (hideValues.value) return "•••";
  const reais = Math.round(Math.abs(minor) / 100);
  if (reais < 1000) return String(reais);
  if (reais < 1_000_000) return `${SHORT.format(reais / 1000)} mil`;
  return `${SHORT.format(reais / 1_000_000)} mi`;
}
