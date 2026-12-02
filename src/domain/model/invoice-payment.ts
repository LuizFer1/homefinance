import type { Ulid } from "../ids/ulid";
import type { BaseRow, Draft } from "./base";
import type { BookScoped } from "./book";

/**
 * Pagamento registrado de uma fatura. Não é despesa: cada compra da fatura já foi
 * despesa no dia dela, então pagar não mexe em receita nem em despesa.
 */
export interface InvoicePayment extends BaseRow, BookScoped {
  /** O cartão (`PaymentMethod` com `kind: "credit"`). */
  paymentMethodId: Ulid;
  /** 'YYYY-MM': o mês em que a fatura fecha, a identidade dela (`Invoice.month`). */
  invoiceMonth: string;
  /** 'YYYY-MM-DD' do pagamento. */
  paidOn: string;
  /** Quanto foi pago, em centavos (> 0). Pode diferir do total calculado. */
  amountMinor: number;
  /** Quem registrou; decidido pela store. */
  userId: Ulid | null;
}

export type InvoicePaymentDraft = Draft<InvoicePayment>;
