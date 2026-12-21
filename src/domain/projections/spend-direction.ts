import type { BudgetReport } from "../budgets/status";
import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { findCategory } from "./selectors";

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
 * Recebe o `budgetReport` do mês (`entry.month`), a mesma conta do Orçamento e do Início:
 * se a frase somasse por conta própria, as telas discordariam sobre o mesmo mês. Vem pronto
 * porque quem pergunta o faz a cada tecla, e o relatório só muda com o estado ou o mês.
 * `null` quando não há o que dizer (sem valor, sem categoria viva).
 */
export function spendDirection(
  state: AppState,
  report: BudgetReport,
  entry: { categoryId: Ulid | null; amountMinor: number; month: string },
): SpendDirection | null {
  const category = findCategory(state, entry.categoryId);
  if (category === null || entry.amountMinor <= 0) return null;
  const base = { categoryName: category.name, month: entry.month };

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
