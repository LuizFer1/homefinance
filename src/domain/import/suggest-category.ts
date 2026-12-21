import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { TransactionKind } from "../model/transaction";

/**
 * Descrição reduzida ao que identifica o estabelecimento: maiúsculas, sem
 * acento, sem pontuação. Com `keepDigits` falso some também o número — "UBER
 * TRIP 1234" e "UBER TRIP 5678" são o mesmo lugar para efeito de categoria.
 */
export function normalizeDescription(description: string, keepDigits = true): string {
  const letters = description
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(keepDigits ? /[^A-Z0-9]+/g : /[^A-Z]+/g, " ");
  return letters.replace(/\s+/g, " ").trim();
}

export interface CategoryIndex {
  full: Map<string, Ulid>;
  first: Map<string, Ulid>;
}

/** Primeira palavra só vale como pista a partir de 3 letras: "DE", "PG" casariam com tudo. */
const MIN_FIRST_WORD = 3;

/**
 * Índice descrição → categoria a partir do que o usuário já lançou. Montado uma
 * vez por revisão, não por linha: a busca de cada linha vira um `Map.get`.
 *
 * Lançamentos mais recentes vencem: se o usuário reclassificou "IFOOD", a
 * escolha nova é a que ele quer ver sugerida.
 */
export function buildCategoryIndex(state: AppState): CategoryIndex {
  const index: CategoryIndex = { full: new Map(), first: new Map() };
  const names = new Set(
    Object.values(state.categories)
      .filter((category) => isAlive(category))
      .map((category) => normalizeDescription(category.name, false)),
  );
  const rows = Object.values(state.transactions)
    .filter((row) => isAlive(row) && row.categoryId !== null)
    .sort((a, b) => (a.occurredOn < b.occurredOn ? -1 : a.occurredOn > b.occurredOn ? 1 : 0));

  for (const row of rows) {
    const categoryId = row.categoryId;
    // Categoria apagada não é sugestão: o usuário a tirou de circulação.
    if (categoryId === null || !isAlive(state.categories[categoryId])) continue;
    const key = normalizeDescription(row.description, false);
    // Nome de categoria não é loja: é o que o lançamento sem descrição grava. Se contasse,
    // um "Alimentação" reclassificado ensinaria que Alimentação é Lazer.
    if (key === "" || names.has(key)) continue;
    index.full.set(`${row.kind}:${key}`, categoryId);
    const first = key.split(" ")[0] ?? "";
    if (first.length >= MIN_FIRST_WORD) index.first.set(`${row.kind}:${first}`, categoryId);
  }
  return index;
}

export interface CategoryMatch {
  categoryId: Ulid;
  /** A descrição inteira já foi usada; falso = só a primeira palavra casou. */
  exact: boolean;
}

/**
 * Descrição inteira primeiro; a primeira palavra só como segunda tentativa. `exact`
 * separa as duas porque só a primeira é segura para vir marcada: a primeira palavra
 * junta lojas diferentes ("Mercado" e "Mercado Livre").
 */
export function matchCategory(
  index: CategoryIndex,
  description: string,
  kind: TransactionKind,
): CategoryMatch | null {
  const key = normalizeDescription(description, false);
  if (key === "") return null;
  const exact = index.full.get(`${kind}:${key}`);
  if (exact !== undefined) return { categoryId: exact, exact: true };
  const first = key.split(" ")[0] ?? "";
  if (first.length < MIN_FIRST_WORD) return null;
  const loose = index.first.get(`${kind}:${first}`);
  return loose === undefined ? null : { categoryId: loose, exact: false };
}

export function suggestCategory(
  index: CategoryIndex,
  description: string,
  kind: TransactionKind,
): Ulid | null {
  return matchCategory(index, description, kind)?.categoryId ?? null;
}
