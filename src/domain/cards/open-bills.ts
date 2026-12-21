import type { AppState } from "../model/app-state";
import { listCreditCards } from "./card";
import { cardInvoices } from "./invoice";

/**
 * Compras no cartão que já saíram do disponível e ainda não foram pagas ao banco:
 * é a diferença entre "Podemos gastar" e o saldo que o app do banco mostra.
 *
 * Só compra com data até `today`: `cardInvoices` põe na fatura aberta também a
 * compra datada para frente, que ainda não saiu do disponível. Fatura vencida sem
 * pagamento marcado fica fora: quem nunca usou "Pagar fatura" teria meses antigos
 * contados como dívida de hoje.
 */
export function cardDebtMinor(state: AppState, today: string): number {
  let sum = 0;
  for (const card of listCreditCards(state)) {
    for (const invoice of cardInvoices(state, card, today)) {
      if (invoice.payment !== null || invoice.dueOn < today) continue;
      for (const item of invoice.items) {
        if (item.occurredOn > today) continue;
        sum += item.kind === "expense" ? item.amountMinor : -item.amountMinor;
      }
    }
  }
  // Mais estorno que compra é crédito no cartão, não dívida negativa.
  return Math.max(0, sum);
}
