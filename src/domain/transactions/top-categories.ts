import { shiftMonth } from "../dates/calendar";
import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { Category } from "../model/category";
import type { TransactionKind } from "../model/transaction";
import { listCategoriesFor } from "../projections/selectors";

/** O mês corrente e os dois anteriores: hábito recente, sem o Natal do ano passado. */
const MONTHS_BACK = 2;

/**
 * As categorias mais usadas para este tipo, para ficarem à mão no lançamento. Completa
 * com a ordem alfabética quando ainda não há uso, para a lista nunca nascer vazia.
 */
export function topCategories(
  state: AppState,
  kind: TransactionKind,
  today: string,
  count: number,
): Category[] {
  const since = `${shiftMonth(today.slice(0, 7), -MONTHS_BACK)}-01`;
  const uses = new Map<Ulid, number>();
  for (const row of Object.values(state.transactions)) {
    if (!isAlive(row) || row.kind !== kind || row.categoryId === null) continue;
    if (row.occurredOn < since || row.occurredOn > today) continue;
    uses.set(row.categoryId, (uses.get(row.categoryId) ?? 0) + 1);
  }
  // `listCategoriesFor` já vem em ordem alfabética e o `sort` é estável: empate fica nela.
  return listCategoriesFor(state, kind)
    .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))
    .slice(0, count);
}
