import type { Ulid } from "../ids/ulid";
import type { BaseRow, Draft } from "./base";
import type { BookScoped } from "./book";

/**
 * Correção do "Saldo total" para bater com o banco. Não é receita nem despesa:
 * mora em tabela própria (como `ReserveMovement`) justamente para nenhuma
 * projeção de renda, gasto, poupança ou "Seu normal" a enxergar. Só
 * `availableBalance` lê esta tabela.
 *
 * A linha guarda a **diferença** e não o saldo digitado: duas pessoas ajustando
 * em aparelhos diferentes somam as diferenças, e excluir um ajuste devolve
 * exatamente o saldo de antes dele.
 */
export interface BalanceAdjustment extends BaseRow, BookScoped {
  /** Inteiro com sinal, em centavos: + soma ao saldo, − tira. Nunca 0. */
  amountMinor: number;
  /** 'YYYY-MM-DD' do dia em que a pessoa ajustou. Só para a lista; não decide mês de nada. */
  occurredOn: string;
  /** Autor; decidido pela store. */
  userId: Ulid | null;
}

export type BalanceAdjustmentDraft = Draft<BalanceAdjustment>;
