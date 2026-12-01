import { type Signal, signal } from "@preact/signals";
import { clearCardMigrationDeferral, deferCardMigration } from "../../data/card-migration";
import type { HomeFinanceDb } from "../../data/db";
import { buildRow } from "../../data/repository";
import { invoicePaymentForKey, invoicePaymentId } from "../../domain/cards/invoice-payment-id";
import type { Ulid } from "../../domain/ids/ulid";
import { isAlive } from "../../domain/model/base";
import { bookOf } from "../../domain/model/book";
import type { InvoicePayment } from "../../domain/model/invoice-payment";
import { MAX_MINOR } from "../../domain/money/mask";
import { describeError, type Session } from "../session/session";
import { type Destination, planCardMigration } from "./plan";

export interface CardsStore {
  /** Verdadeiro depois de "Depois": o aviso não reabre até o próximo boot. */
  deferred: Signal<boolean>;
  /** Limpa o adiamento do boot anterior. Falha de leitura não impede o app de abrir. */
  init: () => Promise<void>;
  /** Adia o aviso neste aparelho; quem chama não espera a gravação. */
  defer: () => Promise<void>;
  /**
   * Atribui os grupos aos cartões escolhidos, tudo ou nada. Devolve quantos
   * lançamentos mudaram. `StaleRowsError` quer dizer que outro aparelho mexeu
   * nas linhas desde que a tela abriu: nada foi gravado e a tela deve
   * recarregar os grupos.
   */
  migrate: (choices: Readonly<Record<Ulid, Destination>>) => Promise<number>;
  /**
   * Registra o pagamento da fatura `(cartão, mês)`. A chave tem uma linha só: dois
   * aparelhos que pagam a mesma fatura convergem nela, e pagar de novo depois de
   * desfazer revive a linha apagada. Rejeita se nada foi gravado.
   */
  payInvoice: (cardId: Ulid, month: string, input: InvoicePaymentInput) => Promise<void>;
  /** Desfaz o pagamento (exclusão lógica, para o hub propagar). Sem pagamento vivo, não faz nada. */
  unpayInvoice: (cardId: Ulid, month: string) => Promise<void>;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export interface InvoicePaymentInput {
  /** Centavos pagos (> 0). Pode diferir do total calculado da fatura. */
  amountMinor: number;
  /** 'YYYY-MM-DD'. */
  paidOn: string;
}

export function createCardsStore(
  session: Session,
  db: HomeFinanceDb,
  now: () => number = Date.now,
): CardsStore {
  const deferred = signal(false);

  return {
    deferred,
    async init() {
      try {
        await clearCardMigrationDeferral(db);
      } catch {
        // Sem IndexedDB o app inteiro já avisa; aqui só não bloqueia o boot.
      }
      deferred.value = false;
    },
    async defer() {
      // Em memória primeiro: o aviso fecha mesmo que a gravação falhe.
      deferred.value = true;
      try {
        await deferCardMigration(db, new Date(now()).toISOString());
      } catch {
        // O adiamento desta sessão já vale; só não sobrevive ao fechamento.
      }
    },
    async migrate(choices) {
      try {
        // Estado completo: a migração é sobre o banco, não sobre a conta ativa; o
        // plano mantém cada coisa na sua conta (destino e cartão novo, mesmo `book`).
        const plan = planCardMigration(session.fullState.value, choices, session.clock());
        if (plan.moved === 0 && (plan.rows.paymentMethods?.length ?? 0) === 0) return 0;
        await session.putRowsIfCurrent(plan.rows, plan.expected);
        return plan.moved;
      } catch (cause) {
        // Também as recusas do planejamento: a tela mostra `session.error`.
        session.error.value = describeError(cause);
        throw cause;
      }
    },
    async payInvoice(cardId, month, input) {
      try {
        if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
          throw new Error("Valor do pagamento inválido");
        }
        if (input.amountMinor > MAX_MINOR) throw new Error("Valor do pagamento grande demais");
        if (!MONTH.test(month)) throw new Error("Fatura inválida");
        if (!DAY.test(input.paidOn)) throw new Error("Data do pagamento inválida");
        // Tabela inteira: o lugar v1 da chave pode ser de um pagamento da outra conta.
        const full = session.fullState.value;
        const card = full.paymentMethods[cardId];
        if (!isAlive(card) || card.kind !== "credit") throw new Error("Cartão não existe");
        const clock = session.clock();
        const existing = invoicePaymentForKey(full, cardId, month);
        const row: InvoicePayment =
          existing === null
            ? buildRow<InvoicePayment>(
                clock,
                {
                  paymentMethodId: cardId,
                  invoiceMonth: month,
                  paidOn: input.paidOn,
                  amountMinor: input.amountMinor,
                  userId: session.localUserId.value,
                },
                invoicePaymentId(full, cardId, month),
                // O pagamento é filho do cartão: herda a conta dele.
                bookOf(card),
              )
            : {
                ...existing,
                paidOn: input.paidOn,
                amountMinor: input.amountMinor,
                deletedAt: null,
                updatedAt: clock.stamp().hlc,
                dirty: 1,
              };
        // Versão esperada: se o sync ou outra aba mexeu na linha, nada é gravado.
        await session.putRowsIfCurrent(
          { invoicePayments: [row] },
          { invoicePayments: { [row.id]: existing?.updatedAt ?? null } },
        );
      } catch (cause) {
        session.error.value = describeError(cause);
        throw cause;
      }
    },
    async unpayInvoice(cardId, month) {
      try {
        const existing = invoicePaymentForKey(session.fullState.value, cardId, month);
        if (!isAlive(existing ?? undefined)) return;
        if (existing === null) return;
        const hlc = session.clock().stamp().hlc;
        await session.putRowsIfCurrent(
          { invoicePayments: [{ ...existing, deletedAt: hlc, updatedAt: hlc, dirty: 1 }] },
          { invoicePayments: { [existing.id]: existing.updatedAt } },
        );
      } catch (cause) {
        session.error.value = describeError(cause);
        throw cause;
      }
    },
  };
}
