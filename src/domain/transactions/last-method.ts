import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import { isAlive } from "../model/base";
import type { Transaction, TransactionKind } from "../model/transaction";

/**
 * Forma de pagamento do último lançamento feito à mão por este perfil, para o
 * lançamento novo já vir com ela.
 *
 * Decide por `createdAt`, e não pelo id: o id de linha importada de PDF é um hash,
 * que quase sempre fica acima de um ULID recente e venceria para sempre. Pelo mesmo
 * motivo a importada (`importKey`) e a ocorrência de série não contam: não foram a
 * escolha da pessoa agora. `createdAt` é relógio de parede, o que basta aqui: isto é
 * um palpite local, não decide conflito.
 */
export function lastMethodId(
  state: AppState,
  userId: Ulid | null,
  kind: TransactionKind,
  offered: readonly { id: Ulid }[],
): Ulid | null {
  const allowed = new Set(offered.map((method) => method.id));
  let last: Transaction | null = null;
  for (const row of Object.values(state.transactions)) {
    if (!isAlive(row) || row.kind !== kind || row.userId !== userId) continue;
    if (row.recurrenceId !== null || row.importKey != null) continue;
    if (row.paymentMethodId === null || !allowed.has(row.paymentMethodId)) continue;
    if (
      last === null ||
      row.createdAt > last.createdAt ||
      (row.createdAt === last.createdAt && row.id > last.id)
    ) {
      last = row;
    }
  }
  return last?.paymentMethodId ?? null;
}
