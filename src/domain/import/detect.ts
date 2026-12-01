import type { DocumentKind } from "./parse";

/**
 * Quantas linhas do início contam como "cabeçalho". Fora dele as palavras
 * aparecem em lançamentos ("Pagamento de fatura" num extrato) e enganariam a
 * detecção: o tipo de um documento se diz no alto da primeira página.
 */
const HEADER_LINES = 25;

const CARD_WORDS = [/\bfatura\b/, /\bvencimento\b/, /\blimite\b/, /pagamento minimo/];
const ACCOUNT_WORDS = [/\bextrato\b/, /saldo anterior/, /\bagencia\b/];

function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Fatura ou extrato pelas palavras do cabeçalho; `null` quando não dá para
 * dizer (nenhuma palavra, ou as duas famílias empatadas). É só uma sugestão:
 * quem decide o tipo é a pessoa, e a tela apenas avisa quando discordam.
 */
export function detectDocumentKind(lines: readonly string[]): DocumentKind | null {
  const head = plain(lines.slice(0, HEADER_LINES).join("\n"));
  const card = CARD_WORDS.filter((word) => word.test(head)).length;
  const account = ACCOUNT_WORDS.filter((word) => word.test(head)).length;
  if (card === account) return null;
  return card > account ? "card" : "account";
}

/** Menor e maior data das entradas ('YYYY-MM-DD' ordena como texto); `null` sem entradas. */
export function entriesPeriod(
  entries: readonly { date: string }[],
): { from: string; to: string } | null {
  let from: string | null = null;
  let to: string | null = null;
  for (const { date } of entries) {
    if (from === null || date < from) from = date;
    if (to === null || date > to) to = date;
  }
  return from === null || to === null ? null : { from, to };
}
