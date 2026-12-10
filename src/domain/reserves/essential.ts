import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import { ESSENTIAL_CATEGORY_NAMES, type Reserve } from "../model/reserve";
import { lastMonths, monthOf } from "../projections/periods";
import { listTransactions } from "../projections/selectors";
import { countsInTotals } from "../transactions/counts-in-totals";

function normalizeName(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLocaleLowerCase("pt-BR");
}

/** Ids das categorias vivas cujo nome bate com uma das cinco essenciais padrão. */
export function findEssentialCategoryIds(state: AppState): Ulid[] {
  const wanted = new Set<string>(ESSENTIAL_CATEGORY_NAMES.map(normalizeName));
  return (
    Object.values(state.categories)
      .filter((c) => isAlive(c) && wanted.has(normalizeName(c.name)))
      .map((c) => c.id)
      // Gravado na criação da reserva: a ordem do objeto varia por aparelho, o valor não pode.
      .sort()
  );
}

/**
 * Já existe ao menos um mês civil fechado com lançamento? É a condição para o
 * custo essencial sair dos lançamentos (`essentialCost` devolve null sem ela):
 * a tela só a usa para dizer a quem digita o valor à mão por que ele foi pedido.
 */
export function hasClosedMonth(state: AppState, today: string): boolean {
  const current = monthOf(today);
  for (const t of listTransactions(state)) if (monthOf(t.occurredOn) < current) return true;
  return false;
}

/**
 * Média mensal das despesas nas categorias `ids`, nos 6 meses civis antes do
 * atual. O mês corrente fica de fora: incompleto, puxaria a média para baixo
 * todo começo de mês. Com histórico curto, divide pelos meses que existem
 * desde o primeiro lançamento — dividir por 6 com dois meses de dados daria
 * um custo três vezes menor que o real.
 */
export function essentialCost(state: AppState, ids: readonly Ulid[], today: string): number | null {
  const items = listTransactions(state);
  const current = monthOf(today);
  let first: string | null = null;
  for (const t of items) {
    const m = monthOf(t.occurredOn);
    if (first === null || m < first) first = m;
  }
  if (first === null || first >= current) return null;

  const firstMonth: string = first;
  const window = lastMonths(today, 7)
    .slice(0, 6)
    .filter((m) => m >= firstMonth);
  const months = new Set(window);
  const chosen = new Set(ids);
  let sum = 0;
  for (const t of items) {
    if (!countsInTotals(t)) continue;
    if (t.kind !== "expense" || t.categoryId === null || !chosen.has(t.categoryId)) continue;
    if (months.has(monthOf(t.occurredOn))) sum += t.amountMinor;
  }
  return Math.round(sum / window.length);
}

export interface EmergencyGoal {
  costMinor: number;
  targetMinor: number;
}

/** Meta = custo essencial × múltiplo, recalculada a cada leitura. Sem custo útil, null. */
export function emergencyTarget(state: AppState, r: Reserve, today: string): EmergencyGoal | null {
  const cost =
    r.essentialOverrideMinor ?? essentialCost(state, r.essentialCategoryIds ?? [], today);
  if (cost === null || cost <= 0) return null;
  // 6 é o padrão do handoff; linha sem múltiplo só vem corrompida ou de versão futura.
  return { costMinor: cost, targetMinor: cost * (r.multiple ?? 6) };
}
