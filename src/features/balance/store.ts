import type { Ulid } from "../../domain/ids/ulid";
import type { BalanceAdjustment } from "../../domain/model/balance-adjustment";
import { isAlive } from "../../domain/model/base";
import { MAX_MINOR } from "../../domain/money/mask";
import { availableBalance } from "../../domain/reserves/balances";
import { describeError, type Session } from "../session/session";

/**
 * Ajustes do "Saldo total". Linhas de `balanceAdjustments`, nunca transações:
 * corrigir o saldo não é receita nem despesa.
 */
export interface BalanceStore {
  /**
   * Faz o "Saldo total" da conta ativa valer `targetMinor` (com sinal) gravando a
   * diferença. O alvo, e não a diferença, é o que chega: a diferença é calculada
   * aqui, contra o estado de agora, e não contra o que a prévia mostrava. Devolve
   * `null` quando já é esse o saldo, sem gravar nada.
   */
  adjust: (targetMinor: number, today: string) => Promise<BalanceAdjustment | null>;
  /** Exclusão lógica; o saldo volta ao de antes do ajuste. Apagar de novo não é erro. */
  remove: (id: Ulid) => Promise<void>;
}

/**
 * Guarda para qualquer chamador, não só o sheet: o saldo digitado tem o mesmo
 * teto do campo de dinheiro (com sinal), senão outro chamador gravaria no log um
 * valor que nenhum campo consegue exibir.
 */
function assertTarget(targetMinor: number): void {
  if (!Number.isSafeInteger(targetMinor) || Math.abs(targetMinor) > MAX_MINOR) {
    throw new Error("Saldo inválido");
  }
}

export function createBalanceStore(session: Session): BalanceStore {
  /** Toda falha preenche `session.error` e relança, como nas outras stores. */
  async function guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (cause) {
      session.error.value = describeError(cause);
      throw cause;
    }
  }

  return {
    adjust: (targetMinor, today) =>
      guarded(async () => {
        assertTarget(targetMinor);
        const difference = targetMinor - availableBalance(session.state.value, today);
        if (difference === 0) return null;
        const userId = session.localUserId.value;
        // A conta é carimbada pela porta de escrita (a ativa): o saldo ajustado é o
        // que a pessoa está vendo, e só esse saldo soma o ajuste.
        return session.mutate("balanceAdjustments", (repo) =>
          repo.create({ amountMinor: difference, occurredOn: today, userId }),
        );
      }),

    remove: (id) =>
      guarded(async () => {
        const current = session.state.value.balanceAdjustments[id];
        if (current === undefined) throw new Error("Ajuste não existe");
        if (!isAlive(current)) return;
        // Com a versão esperada, e não `repo.remove`: o state pode estar velho (outra aba, sync)
        // e o ajuste ter mudado no disco desde o boot. Divergiu, nada é gravado e a sessão
        // se cura (`StaleRowsError`, que vira o aviso do sheet) em vez de gravar por cima.
        const { hlc } = session.clock().stamp();
        await session.putRowsIfCurrent(
          { balanceAdjustments: [{ ...current, deletedAt: hlc, updatedAt: hlc, dirty: 1 }] },
          { balanceAdjustments: { [id]: current.updatedAt } },
        );
      }),
  };
}
