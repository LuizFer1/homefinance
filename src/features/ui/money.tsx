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

export interface MoneyProps {
  minor: number;
  signed?: "auto" | "always";
  /** Tamanho do inteiro em px. "R$" sai a 60%, atenuado; os centavos têm o tamanho cheio. */
  size: number;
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
  class: className = "",
  unitClass,
  testId,
}: MoneyProps) {
  const { sign, whole, cents } = moneyParts(minor, signed);
  const hidden = hideValues.value;
  const unit = unitClass ?? (minor < 0 ? "" : "text-muted");

  return (
    <span
      data-testid={testId}
      class={`hf-num inline-flex items-baseline font-bold tracking-[-0.03em] ${className}`.trim()}
      style={{ fontSize: `${size}px`, lineHeight: 1.1 }}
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
