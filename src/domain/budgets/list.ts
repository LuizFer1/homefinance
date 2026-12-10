import { defaultId } from "../defaults/defaults";
import { newerByRuleR } from "../ids/stable-slot";
import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { Budget } from "../model/budget";
import type { Category } from "../model/category";
import { findCategory, listCategoriesFor } from "../projections/selectors";

/**
 * Categorias padrão que nascem `both` mas não são gasto: dinheiro que muda de lugar
 * (transferência) ou vira patrimônio (investimento), e não consumo. Uma meta de gasto
 * sobre elas nunca seria atingida de verdade, e o lançamento delas costuma sair dos
 * totais por `reportState`. A regra mora aqui, e não na tela, para a lista de escolha
 * e qualquer outro consumidor concordarem.
 */
const NON_SPENDING_CATEGORY_IDS: ReadonlySet<Ulid> = new Set([
  defaultId("categories", "transfer"),
  defaultId("categories", "investments"),
]);

/** Se uma meta de gasto faz sentido para a categoria (ela pode receber despesa de consumo). */
export function isBudgetable(category: Pick<Category, "id">): boolean {
  return !NON_SPENDING_CATEGORY_IDS.has(category.id);
}

/**
 * Categorias que podem ganhar uma meta nova: as de despesa que são gasto de verdade.
 * Metas já gravadas para as outras continuam existindo (`listBudgets` não filtra): o
 * que muda é só o que se oferece para criar.
 */
export function budgetableCategories(state: AppState): Category[] {
  return listCategoriesFor(state, "expense").filter(isBudgetable);
}

/**
 * Metas vivas, uma por categoria viva.
 *
 * Meta de categoria apagada some daqui: apagar não cascateia (a linha fica, e o
 * sync a propaga), mas uma meta sem categoria não tem o que mostrar. Depois de uma
 * fusão de padrões, ou de uma colisão do id estável, pode haver duas linhas para a
 * mesma categoria; vale a de `updatedAt` maior, a última que a pessoa mexeu, e no
 * empate a de id maior (regra R, a mesma do `current_budgets` do hub): sem o
 * desempate cada aparelho ficaria com a primeira que a iteração achasse.
 */
export function listBudgets(state: AppState): Budget[] {
  const byCategory = new Map<Ulid, Budget>();
  for (const budget of Object.values(state.budgets)) {
    if (!isAlive(budget) || findCategory(state, budget.categoryId) === null) continue;
    const current = byCategory.get(budget.categoryId);
    if (current === undefined || newerByRuleR(budget, current)) {
      byCategory.set(budget.categoryId, budget);
    }
  }
  return [...byCategory.values()];
}

/** Meta vigente de uma categoria, ou `null`. */
export function budgetOf(state: AppState, categoryId: Ulid): Budget | null {
  return listBudgets(state).find((budget) => budget.categoryId === categoryId) ?? null;
}
