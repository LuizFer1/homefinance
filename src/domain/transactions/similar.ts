import type { Ulid } from "../ids/ulid";
import { normalizeDescription } from "../import/suggest-category";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { Transaction, TransactionKind } from "../model/transaction";

export interface SimilarQuery {
  /** O lançamento que acabou de ser reclassificado: nunca aparece na lista. */
  sourceId: Ulid;
  description: string;
  kind: TransactionKind;
  /** Categoria nova: quem já está nela não precisa mudar. */
  categoryId: Ulid;
}

/** Quantas palavras da descrição formam a chave de "mesma loja". */
const KEY_WORDS = 2;

/**
 * Chave de "mesma loja": as duas primeiras palavras da descrição normalizada (sem dígitos, sem
 * acento, em maiúsculas), ou a única palavra quando só há uma. Duas palavras porque a primeira
 * sozinha junta lojas diferentes ("Uber Eats" com "Uber viagem"), e a descrição inteira separa o
 * que é a mesma loja só com um complemento a mais ("Uber viagem centro" × "Uber viagem casa").
 * Descrição só de números normaliza para vazio e não tem chave: tudo pareceria igual.
 */
export function similarityKey(description: string): string {
  return normalizeDescription(description, false).split(" ").slice(0, KEY_WORDS).join(" ");
}

/**
 * Lançamentos "da mesma loja": mesma `similarityKey` e mesmo tipo. É a mesma normalização do
 * índice de sugestão — caixa, acento, pontuação e número de loja não separam "Uber Trip 123" de
 * "UBER TRIP 456".
 *
 * A lista é uma **prévia**: a pessoa vê o que vai mudar e desmarca o que não for da mesma loja
 * (a chave é mais larga que a descrição inteira, então pode trazer um falso positivo, e quem
 * decide é ela). Mais recentes primeiro.
 */
export function findSimilar(state: AppState, query: SimilarQuery): Transaction[] {
  const key = similarityKey(query.description);
  if (key === "") return [];
  // Descrição igual ao nome de uma categoria é a de quem não escreveu nada: não é loja, e
  // oferecer "as semelhantes" mudaria todos os lançamentos sem descrição de uma vez.
  const categoryNames = new Set(
    Object.values(state.categories)
      .filter(isAlive)
      .map((category) => normalizeDescription(category.name)),
  );
  if (categoryNames.has(normalizeDescription(query.description))) return [];
  return Object.values(state.transactions)
    .filter(
      (row) =>
        isAlive(row) &&
        row.id !== query.sourceId &&
        row.kind === query.kind &&
        row.categoryId !== query.categoryId &&
        similarityKey(row.description) === key &&
        // Pelo mesmo motivo do lado da busca: "Mercado" escrito pelo app no lugar de uma
        // descrição vazia não é uma loja.
        !categoryNames.has(normalizeDescription(row.description)),
    )
    .sort((a, b) => (a.occurredOn < b.occurredOn ? 1 : a.occurredOn > b.occurredOn ? -1 : 0));
}
