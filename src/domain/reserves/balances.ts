import { isIsoDate } from "../business/rules";
import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import type { BalanceAdjustment } from "../model/balance-adjustment";
import { isAlive } from "../model/base";
import type { Reserve } from "../model/reserve";
import { filterByMonth } from "../projections/breakdown";
import { monthOf } from "../projections/periods";
import { listTransactions, totals } from "../projections/selectors";

function aliveMovements(state: AppState) {
  return Object.values(state.reserveMovements).filter((m) => isAlive(m));
}

export function reserveBalance(state: AppState, reserveId: Ulid): number {
  let sum = 0;
  for (const m of aliveMovements(state)) if (m.reserveId === reserveId) sum += m.amountMinor;
  return sum;
}

/**
 * Líquido guardado no mês, de **todas** as reservas, inclusive apagadas: o
 * dinheiro mudou de lugar de fato, e a retirada final gravada na exclusão é
 * quem o devolve. Filtrar por reserva viva faria o saldo do mês "ganhar" de
 * volta, no mês antigo, o que foi guardado numa reserva excluída depois.
 */
export function savedInMonth(state: AppState, month: string): number {
  let sum = 0;
  for (const m of aliveMovements(state)) if (monthOf(m.occurredOn) === month) sum += m.amountMinor;
  return sum;
}

/** Guardar não é despesa, mas tira do mês: é este número, não `totals`, que o sheet mostra. */
export function monthBalance(state: AppState, month: string): number {
  return (
    totals(filterByMonth(listTransactions(state), month)).balanceMinor - savedInMonth(state, month)
  );
}

/**
 * Soma dos ajustes de saldo vivos. Linha que não traz um inteiro em `amountMinor`
 * (versão futura chegando por sync) vale 0: degradar é melhor que derrubar o
 * Início, e a linha continua no banco.
 */
export function adjustmentsTotal(state: AppState): number {
  let sum = 0;
  for (const a of Object.values(state.balanceAdjustments)) {
    if (isAlive(a) && Number.isSafeInteger(a.amountMinor)) sum += a.amountMinor;
  }
  return sum;
}

/**
 * O dia do ajuste, ou `null` se a linha não traz um 'YYYY-MM-DD' que exista no
 * calendário (linha de backup ou de versão futura via sync). A data só serve à
 * lista: sem ela o ajuste continua somando no saldo e continua excluível.
 */
export function adjustmentDate(adjustment: BalanceAdjustment): string | null {
  return isIsoDate(adjustment.occurredOn) ? adjustment.occurredOn : null;
}

/**
 * Ajustes vivos, o mais recente primeiro (data e, no empate, id: ULID = ordem de
 * criação). Sem data válida vale o fim da lista: não há como saber quando foi.
 */
export function listAdjustments(state: AppState): BalanceAdjustment[] {
  return Object.values(state.balanceAdjustments)
    .filter((a) => isAlive(a) && Number.isSafeInteger(a.amountMinor))
    .sort((a, b) => {
      const dayA = adjustmentDate(a) ?? "";
      const dayB = adjustmentDate(b) ?? "";
      if (dayA !== dayB) return dayA < dayB ? 1 : -1;
      return a.id < b.id ? 1 : -1;
    });
}

export interface BalanceBreakdown {
  incomeMinor: number;
  /** Compras no cartão incluídas: contam no dia da compra. */
  expenseMinor: number;
  /** Líquido nas reservas (retirada desconta). */
  savedMinor: number;
  adjustmentsMinor: number;
  /** `income − expense − saved + adjustments`. */
  availableMinor: number;
}

/**
 * De onde vem o disponível: o dinheiro que não está separado em reserva nenhuma, corrigido
 * pelos ajustes de saldo. Os ajustes entram **só aqui**: não são receita nem despesa, então
 * `totals`, `monthBalance`, o detalhamento, os insights e a taxa de poupança seguem sem
 * enxergá-los.
 */
export function balanceBreakdown(state: AppState, today: string): BalanceBreakdown {
  let savedMinor = 0;
  // `!(x > today)`, e não `x <= today`: sem data (linha antiga ou vinda do sync) a comparação
  // dá falso nos dois sentidos, e o que já descontava antes do corte tem de continuar.
  for (const m of aliveMovements(state)) if (!(m.occurredOn > today)) savedMinor += m.amountMinor;
  const happened = listTransactions(state).filter((row) => !(row.occurredOn > today));
  const { incomeMinor, expenseMinor, balanceMinor } = totals(happened);
  const adjustmentsMinor = adjustmentsTotal(state);
  return {
    incomeMinor,
    expenseMinor,
    savedMinor,
    adjustmentsMinor,
    availableMinor: balanceMinor - savedMinor + adjustmentsMinor,
  };
}

/** O número de "Podemos gastar". Lê da conta aberta no Início, para as duas nunca discordarem. */
export function availableBalance(state: AppState, today: string): number {
  return balanceBreakdown(state, today).availableMinor;
}

/**
 * A emergência da casa. Dois celulares offline podem criar uma cada; a de
 * menor id vence em todo aparelho igual, sem depender de quem sincronizou
 * primeiro. A outra é exibida como caixinha com aviso.
 */
export function emergencyOf(state: AppState): Reserve | null {
  let found: Reserve | null = null;
  for (const r of Object.values(state.reserves)) {
    if (!isAlive(r) || r.kind !== "emergency") continue;
    if (found === null || r.id < found.id) found = r;
  }
  return found;
}

export function isDuplicateEmergency(state: AppState, r: Reserve): boolean {
  return r.kind === "emergency" && emergencyOf(state)?.id !== r.id;
}

/**
 * Se a tela trata a reserva como emergência (medidor, custo essencial, meses).
 * A duplicada tem `kind: "emergency"` no log, mas desenhá-la como emergência
 * mostraria duas metas da casa; ela age como caixinha em todo lugar.
 */
export function actsAsEmergency(state: AppState, r: Reserve): boolean {
  return r.kind === "emergency" && !isDuplicateEmergency(state, r);
}

/** Emergência primeiro; o resto por id (ULID = ordem de criação). */
export function listReserves(state: AppState): Reserve[] {
  const emergency = emergencyOf(state);
  const rest = Object.values(state.reserves)
    .filter((r) => isAlive(r) && r.id !== emergency?.id)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return emergency === null ? rest : [emergency, ...rest];
}
