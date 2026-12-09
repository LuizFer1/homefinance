/** Fator a partir do qual a mudança de valor merece um aviso na prévia. */
export const TENFOLD = 10;

/**
 * O valor novo é dez vezes maior ou menor que o anterior (ou mais)?
 *
 * A máscara de centavos faz quem digita 5000 esperando R$ 5.000 gravar R$ 50,00: o erro é
 * sempre de uma ou duas casas decimais, então é por ordem de grandeza que se desconfia.
 * Compara módulos, em inteiros (sem divisão); sem valor anterior ou novo (zero) não há
 * proporção a avisar.
 */
export function tenfoldChange(
  previousMinor: number,
  nextMinor: number,
): "bigger" | "smaller" | null {
  const before = Math.abs(previousMinor);
  const after = Math.abs(nextMinor);
  if (before === 0 || after === 0) return null;
  if (after >= before * TENFOLD) return "bigger";
  if (after * TENFOLD <= before) return "smaller";
  return null;
}
