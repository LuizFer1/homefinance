import type { AppState } from "../model/app-state";
import { listCreditCards } from "./card";
import { cardInvoices, chargedMinor } from "./invoice";

/**
 * Compras no cartão que já saíram do disponível e ainda não foram pagas ao banco:
 * é a diferença entre "Podemos gastar" e o saldo que o app do banco mostra.
 *
 * Só compra com data até `today`: `cardInvoices` põe na fatura aberta também a
 * compra datada para frente, que ainda não saiu do disponível. Fatura vencida sem
 * pagamento marcado fica fora: quem nunca marcou fatura como paga teria meses
 * antigos contados como dívida de hoje.
 *
 * A paga ainda conta o que passou do valor pago: quem marca a fatura aberta e compra de
 * novo no cartão volta a dever essa compra.
 */
export function cardDebtMinor(state: AppState, today: string): number {
  let sum = 0;
  for (const card of listCreditCards(state)) {
    for (const invoice of cardInvoices(state, card, today)) {
      if (invoice.dueOn < today) continue;
      const charged = chargedMinor(invoice, today);
      sum +=
        invoice.payment === null ? charged : Math.max(0, charged - invoice.payment.amountMinor);
    }
  }
  // Mais estorno que compra é crédito no cartão, não dívida negativa.
  return Math.max(0, sum);
}
