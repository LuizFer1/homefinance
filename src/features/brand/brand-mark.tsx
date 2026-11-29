export interface BrandMarkProps {
  /** Lado do quadro em CSS pixels (44 no onboarding do handoff). */
  size?: number;
  class?: string;
}

/**
 * Marca do app, "sob o mesmo teto": o telhado protegendo um ponto dourado — o que
 * é da família fica debaixo do mesmo teto, nos aparelhos da casa. É a mesma
 * família de marca do hub (lá o ponto emite um sinal).
 *
 * As cores são fixas e não tokens de tema de propósito: a marca leva o próprio
 * quadrado grafite, então fica igual nos dois temas, como o ícone instalado. O
 * guia da marca proíbe trocar telhado e ponto de cor, sombra ou contorno.
 *
 * Decorativo: o nome do app já está no texto ao lado.
 */
export function BrandMark({ size = 44, class: className = "" }: BrandMarkProps) {
  return (
    <svg
      aria-hidden="true"
      data-testid="brand-mark"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      class={`shrink-0 ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      <rect width="48" height="48" rx="11.5" fill="#131313" />
      <g transform="translate(7.68 7.68) scale(0.68)">
        <path
          d="M9 25 L24 12.5 L39 25"
          stroke="#F2F2F2"
          stroke-width="5.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          fill="none"
        />
        <circle cx="24" cy="33" r="6.4" fill="#E2C15A" />
      </g>
    </svg>
  );
}
