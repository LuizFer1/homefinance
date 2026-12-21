import type { Ulid } from "../ids/ulid";
import { normalizeDescription } from "../import/suggest-category";
import type { AppState } from "../model/app-state";
import type { Transaction, TransactionDraft } from "../model/transaction";
import { findCategory } from "../projections/selectors";

/** A descrição é só o nome desta categoria, que o lançamento sem descrição grava. */
export function isDefaultDescription(
  state: AppState,
  description: string,
  categoryId: Ulid | null,
): boolean {
  const category = findCategory(state, categoryId);
  return (
    category !== null && normalizeDescription(description) === normalizeDescription(category.name)
  );
}

/**
 * Trocar a categoria de um lançamento sem descrição própria troca também o nome
 * gravado: senão um gasto de Lazer continuaria chamado "Alimentação". Só quando a
 * pessoa não mexeu na descrição; o que ela digitou nunca é reescrito.
 */
export function withDefaultDescription(
  state: AppState,
  before: Transaction,
  draft: TransactionDraft,
): TransactionDraft {
  if (draft.categoryId === before.categoryId || draft.description !== before.description) {
    return draft;
  }
  const next = findCategory(state, draft.categoryId);
  if (next === null || !isDefaultDescription(state, before.description, before.categoryId)) {
    return draft;
  }
  return { ...draft, description: next.name };
}
