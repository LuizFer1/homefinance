import { stableEntityIdV1 } from "../ids/stable-id";
import { pickStableId, rowForKey } from "../ids/stable-slot";
import type { Ulid } from "../ids/ulid";
import type { AppState } from "../model/app-state";
import type { InvoicePayment } from "../model/invoice-payment";

/** Semente do id do pagamento: a chave `(cartão, mês da fatura)`. */
export function invoicePaymentSeed(cardId: Ulid, month: string): string {
  return `invoicePayment:${cardId}:${month}`;
}

/**
 * A linha do pagamento da fatura, procurada pelos campos: viva ou apagada, em
 * qualquer id (ver `rowForKey`). Pelo id derivado acharia, depois de uma colisão
 * do lugar v1, o pagamento de outra fatura.
 */
export function invoicePaymentForKey(
  state: AppState,
  cardId: Ulid,
  month: string,
): InvoicePayment | null {
  return rowForKey(
    Object.values(state.invoicePayments).filter(
      (row) => row.paymentMethodId === cardId && row.invoiceMonth === month,
    ),
  );
}

/**
 * Id onde gravar o pagamento: o da linha que a chave já tem, ou, sem nenhuma, v1
 * se o lugar está livre e v2 se é de outro fato (`pickStableId`).
 *
 * Dois aparelhos que marcam a mesma fatura convergem na mesma linha em vez de
 * mandar duas ao hub; desmarcar é exclusão lógica e marcar de novo revive a
 * linha. Quem grava passa a tabela inteira (`fullState`): o lugar v1 pode ser de
 * um pagamento da outra conta, que a visão de uma conta esconde.
 */
export function invoicePaymentId(state: AppState, cardId: Ulid, month: string): Ulid {
  return (
    invoicePaymentForKey(state, cardId, month)?.id ??
    pickStableId(state.invoicePayments, invoicePaymentSeed(cardId, month))
  );
}

/** O lugar v1 da chave, derivado só dela (para os testes de colisão). */
export function invoicePaymentSlot(cardId: Ulid, month: string): Ulid {
  return stableEntityIdV1(invoicePaymentSeed(cardId, month));
}
