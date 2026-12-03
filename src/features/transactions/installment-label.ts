import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { type InstallmentPosition, installmentOf } from "../../domain/recurrence/installments";
import { periodOfKey } from "../../domain/recurrence/schedule";

/**
 * Qual parcela é este lançamento, ou `null` se não é parcela de uma série. A
 * competência vem da chave da ocorrência, e não da data: mudar o dia da parcela
 * não a transforma em outra parcela.
 */
export function installmentFor(state: AppState, item: Transaction): InstallmentPosition | null {
  if (item.recurrenceId === null) return null;
  const series = state.recurrences[item.recurrenceId];
  if (series === undefined) return null;
  const period = item.occurrenceKey === null ? item.occurredOn : periodOfKey(item.occurrenceKey);
  return installmentOf(series, period);
}
