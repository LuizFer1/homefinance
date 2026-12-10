/**
 * Corpo da fonte do valor, por degraus do comprimento do texto já mascarado
 * ("1.234.567,89" tem 12). Determinístico de propósito: medir o texto no DOM
 * dependeria de layout, que o happy-dom não tem, e piscaria na primeira pintura.
 *
 * Medido na Inter bold com `tracking-[-0.03em]`, botão inteiro (R$ + texto + cursor):
 * R$ 1.234.567,89 a 36px ocupa 266 px e R$ 999.999.999,99 a 32px ocupa 284 px, dentro
 * dos 305 px de miolo de um sheet de 345 px (a #146 media 373 px a 48px em 360).
 * Os degraus são classes inteiras, e não montadas por string, para o Tailwind vê-las.
 */
const STEPS: ReadonlyArray<{ maxChars: number; className: string }> = [
  { maxChars: 8, className: "text-[48px]" },
  { maxChars: 10, className: "text-[42px]" },
  { maxChars: 12, className: "text-[36px]" },
];
const SMALLEST = "text-[32px]";

export function amountFontClass(displayed: string): string {
  return STEPS.find((step) => displayed.length <= step.maxChars)?.className ?? SMALLEST;
}
