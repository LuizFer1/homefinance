import { budgetReport } from "../budgets/status";
import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { monthOf } from "./periods";
import { findCategory, listTransactions } from "./selectors";

export interface SpendDirection {
  /** `left`: cabe no limite. `over`: passa dele. `total`: a categoria não tem limite. */
  kind: "left" | "over" | "total";
  categoryName: string;
  /** 'YYYY-MM' da data do lançamento, e não o mês de hoje. */
  month: string;
  amountMinor: number;
}

/**
 * Para onde vai este gasto, já somado ao que a categoria gastou no mês dele. Uma
 * informação só: com limite, quanto sobra ou passa; sem limite, o total da categoria.
 *
 * Usa `budgetReport`, a mesma conta do Orçamento e do Início: se a frase somasse por
 * conta própria, as telas discordariam sobre o mesmo mês. `null` quando não há o que
 * dizer (sem valor, sem categoria viva).
 */
export function spendDirection(
  state: AppState,
  entry: { categoryId: Ulid | null; amountMinor: number; occurredOn: string },
): SpendDirection | null {
  const category = findCategory(state, entry.categoryId);
  if (category === null || entry.amountMinor <= 0) return null;
  const month = monthOf(entry.occurredOn);
  const report = budgetReport(listTransactions(state), state, month);
  const base = { categoryName: category.name, month };

  const row = report.rows.find((candidate) => candidate.category.id === category.id);
  if (row !== undefined) {
    const left = row.remainingMinor - entry.amountMinor;
    return left >= 0
      ? { ...base, kind: "left", amountMinor: left }
      : { ...base, kind: "over", amountMinor: -left };
  }
  const spent =
    report.unbudgeted.find((candidate) => candidate.category?.id === category.id)?.spentMinor ?? 0;
  return { ...base, kind: "total", amountMinor: spent + entry.amountMinor };
}
