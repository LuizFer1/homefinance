import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { NEUTRAL_TOKEN } from "../model/tokens";
import type { Transaction } from "../model/transaction";
import { countsInTotals } from "../transactions/counts-in-totals";
import { findUser } from "./selectors";

export interface LaunchedBy {
  /** `null` = sem autor visível. */
  userId: Ulid | null;
  name: string;
  color: string;
  expenseMinor: number;
}

/**
 * Despesa por quem **lançou**, não por quem gastou: na importação de PDF todas as linhas
 * levam o perfil de quem importou. A tela precisa dizer "Quem lançou". A soma das linhas é
 * a despesa do recorte.
 */
export function launchedBy(items: Transaction[], state: AppState): LaunchedBy[] {
  const sums = new Map<Ulid | null, number>();
  for (const item of items) {
    if (item.kind !== "expense" || !countsInTotals(item)) continue;
    const id = findUser(state, item.userId)?.id ?? null;
    sums.set(id, (sums.get(id) ?? 0) + item.amountMinor);
  }
  return [...sums.entries()]
    .map(([userId, expenseMinor]) => {
      const user = findUser(state, userId);
      return {
        userId,
        name: user?.name ?? "Sem autor",
        color: user?.color ?? NEUTRAL_TOKEN,
        expenseMinor,
      };
    })
    .sort((a, b) => b.expenseMinor - a.expenseMinor || a.name.localeCompare(b.name, "pt-BR"));
}
