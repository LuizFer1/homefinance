import { dayOfMonthClamped } from "../dates/business-day";
import { shiftMonth } from "../dates/calendar";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { Recurrence, RecurrenceRule } from "../model/recurrence";
import { occurrenceOn } from "./schedule";

/** Maior parcelamento aceito: o mesmo teto da importação de PDF. */
export const MAX_INSTALLMENTS = 48;
export const MIN_INSTALLMENTS = 2;

export interface InstallmentSplit {
  /** Valor de cada parcela a partir da 2ª. */
  amountMinor: number;
  /** Valor da 1ª: a base mais os centavos que a divisão não distribui. */
  firstAmountMinor: number;
}

/**
 * Divide o total como os bancos fazem: a sobra fica na 1ª parcela, então a soma
 * bate com o que o usuário digitou. R$ 100 em 3x = 33,34 + 33,33 + 33,33.
 *
 * Parcela de zero centavo não existe: com total menor que o número de vezes
 * (ou fora de 2..48) é erro de quem chamou, não algo a arredondar em silêncio.
 */
export function splitInstallments(totalMinor: number, count: number): InstallmentSplit {
  if (
    !Number.isSafeInteger(totalMinor) ||
    !Number.isInteger(count) ||
    count < MIN_INSTALLMENTS ||
    count > MAX_INSTALLMENTS ||
    totalMinor < count
  ) {
    throw new Error("Parcelamento inválido");
  }
  const amountMinor = Math.floor(totalMinor / count);
  return { amountMinor, firstAmountMinor: amountMinor + (totalMinor % count) };
}

/** Quantas vezes o total admite: cada parcela precisa de pelo menos um centavo. */
export function maxInstallmentsFor(totalMinor: number): number {
  return Math.max(MIN_INSTALLMENTS, Math.min(MAX_INSTALLMENTS, Math.trunc(totalMinor)));
}

/**
 * Série mensal no dia da compra, terminando na n-ésima parcela. A data final é
 * a da última parcela já limitada ao mês curto (compra no dia 31 termina em 28
 * de fevereiro, se for o caso): uma data final no dia 31 de um mês de 30 dias
 * não muda nada, mas no dia 30 de um mês de 31 cortaria a parcela daquele mês.
 */
export function installmentRule(firstOn: string, count: number): RecurrenceRule {
  const day = Number(firstOn.slice(8, 10)) || 1;
  return {
    frequency: "monthly",
    scheduleType: "dayOfMonth",
    scheduleN: day,
    endOn: dayOfMonthClamped(shiftMonth(firstOn.slice(0, 7), count - 1), day),
    variable: false,
  };
}

export interface PlannedInstallment {
  /** Número da parcela, de 1 a `count`. */
  k: number;
  /** Data civil em que a parcela cai (`YYYY-MM-DD`). */
  on: string;
  amountMinor: number;
}

/**
 * As parcelas como a materialização as gera: uma por mês, no dia da compra (limitado ao
 * mês curto), com a sobra de centavos na 1ª. A prévia do lançamento lê esta função e a
 * série lê as mesmas peças (`installmentRule` + `splitInstallments`), então a data e o valor
 * que a tela promete são os que serão gravados.
 */
export function installmentPlan(
  firstOn: string,
  totalMinor: number,
  count: number,
): PlannedInstallment[] {
  const split = splitInstallments(totalMinor, count);
  const day = Number(firstOn.slice(8, 10)) || 1;
  const startMonth = firstOn.slice(0, 7);
  return Array.from({ length: count }, (_, index) => ({
    k: index + 1,
    on: occurrenceOn(shiftMonth(startMonth, index), "dayOfMonth", day),
    amountMinor: index === 0 ? split.firstAmountMinor : split.amountMinor,
  }));
}

/** Sufixo da descrição da série, o mesmo da importação de PDF: "Loja (3x)". */
export function installmentDescription(description: string, count: number): string {
  return `${description} (${count}x)`;
}

/**
 * `Recurrence.installments` lido com desconfiança: só inteiro de 2 a 48 vale. Um
 * valor de versão futura, de um escritor estranho ou de uma linha corrompida vira
 * `null` e a série volta a ser uma série comum, em vez de derrubar a tela.
 */
export function validInstallments(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_INSTALLMENTS &&
    value <= MAX_INSTALLMENTS
    ? value
    : null;
}

export interface InstallmentPosition {
  /** Parcela desta competência, de 1 a `n`. */
  k: number;
  /** Total de parcelas. */
  n: number;
}

/**
 * Qual parcela a competência `period` ('YYYY-MM' ou 'YYYY-MM-DD') é: meses entre o
 * início da série e ela, mais 1. Conta pelo mês, e não pela data: a compra do dia
 * 31 cai no dia 28 de fevereiro e continua sendo a parcela daquele mês.
 *
 * `null` quando a série não é parcelada (sem `installments` válido, ou não
 * mensal) ou a competência está fora de 1..N: a linha volta para "↻ Mensal".
 */
export function installmentOf(
  series: Pick<Recurrence, "startOn"> & Partial<Pick<Recurrence, "installments" | "frequency">>,
  period: string,
): InstallmentPosition | null {
  const n = validInstallments(series.installments);
  if (n === null) return null;
  if (series.frequency !== undefined && series.frequency !== "monthly") return null;
  const k = monthIndex(period) - monthIndex(series.startOn) + 1;
  return k >= 1 && k <= n ? { k, n } : null;
}

function monthIndex(date: string): number {
  return Number(date.slice(0, 4)) * 12 + (Number(date.slice(5, 7)) - 1);
}

const INSTALLMENT_SUFFIX = /\((\d{1,3})x\)$/;

export interface InstallmentRepairItem {
  row: Recurrence;
  installments: number;
}

/**
 * Séries antigas que são parcelamento mas não têm a coluna: descrição termina em
 * "(Nx)" com N de 2 a 48, mensal por dia do mês e `endOn` exatamente o de
 * `installmentRule(startOn, N)`. A data final é o que separa o parcelamento de uma
 * série mensal que alguém chamou de "(3x)" à mão.
 *
 * Só `installments === undefined` é reparável: valor de versão futura ou `null` explícito
 * não se regrava. Puro e idempotente: depois de gravada a coluna, a série sai do plano. Olha a
 * tabela inteira (as duas contas) e só as linhas vivas. Quem grava carimba com
 * `justAfter`, nunca com o relógio: uma edição real vence o reparo.
 */
export function planInstallmentRepair(state: AppState): InstallmentRepairItem[] {
  const found: InstallmentRepairItem[] = [];
  for (const row of Object.values(state.recurrences)) {
    if (!isAlive(row) || row.installments !== undefined) continue;
    if (row.frequency !== "monthly" || row.scheduleType !== "dayOfMonth") continue;
    const match = INSTALLMENT_SUFFIX.exec(row.description);
    const n = validInstallments(match === null ? null : Number(match[1]));
    if (n === null) continue;
    if (row.endOn !== installmentRule(row.startOn, n).endOn) continue;
    found.push({ row, installments: n });
  }
  return found.sort((a, b) => (a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0));
}
