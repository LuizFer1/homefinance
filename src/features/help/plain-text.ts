/**
 * Texto da Ajuda com `**negrito**` (ver `HelpText` em content.ts). Parser de um marcador só,
 * de propósito: o conteúdo é nosso e estático, e uma biblioteca de Markdown pesaria no pacote
 * sem trazer nada além do negrito.
 */

export interface RichPart {
  text: string;
  bold: boolean;
}

/**
 * Quebra o texto em trechos alternando normal e negrito. Um `**` sem par fecha no fim do texto
 * como texto normal: um marcador esquecido nunca engole o resto do parágrafo.
 */
export function splitBold(text: string): RichPart[] {
  const pieces = text.split("**");
  const odd = pieces.length % 2 === 0; // número par de pedaços = marcador sem par no fim
  const parts: RichPart[] = [];
  pieces.forEach((piece, index) => {
    if (piece === "") return;
    const unmatchedTail = odd && index === pieces.length - 1;
    parts.push({
      text: unmatchedTail ? `**${piece}` : piece,
      bold: index % 2 === 1 && !unmatchedTail,
    });
  });
  return parts;
}

/** O mesmo texto sem os marcadores: para busca, prévia da lista e tempo de leitura. */
export function plainText(text: string): string {
  return splitBold(text)
    .map((part) => part.text)
    .join("");
}
