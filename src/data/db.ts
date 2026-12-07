import Dexie, { type Table } from "dexie";
import type { Asset } from "../domain/model/asset";
import type { BalanceAdjustment } from "../domain/model/balance-adjustment";
import type { BookAccount } from "../domain/model/book-account";
import type { Budget } from "../domain/model/budget";
import type { Category } from "../domain/model/category";
import type { Debt } from "../domain/model/debt";
import type { InvoicePayment } from "../domain/model/invoice-payment";
import type { PaymentMethod } from "../domain/model/payment-method";
import type { Recurrence } from "../domain/model/recurrence";
import type { RecurrenceAdjustment } from "../domain/model/recurrence-adjustment";
import type { Reserve, ReserveMovement } from "../domain/model/reserve";
import type { Transaction } from "../domain/model/transaction";
import type { User } from "../domain/model/user";

export interface MetaRow {
  key: string;
  value: string;
}

/**
 * Uma tabela por entidade; a linha é o estado atual.
 *
 * A versão 1 continua declarada para o Dexie saber de onde está subindo. O
 * upgrade para a 2 descarta o log de eventos (decisão da spec: zerar) e o
 * `localUserId`, que sobreviveria apontando para um perfil que não existe mais
 * e faria o wizard de primeiro uso ser pulado. `deviceId` fica.
 *
 * O construtor nunca lança; a falha de IndexedDB aparece na primeira operação.
 */
export class HomeFinanceDb extends Dexie {
  readonly users: Table<User, string>;
  readonly categories: Table<Category, string>;
  readonly paymentMethods: Table<PaymentMethod, string>;
  readonly transactions: Table<Transaction, string>;
  readonly recurrences: Table<Recurrence, string>;
  readonly recurrenceAdjustments: Table<RecurrenceAdjustment, string>;
  readonly reserves: Table<Reserve, string>;
  readonly reserveMovements: Table<ReserveMovement, string>;
  readonly budgets: Table<Budget, string>;
  readonly books: Table<BookAccount, string>;
  readonly assets: Table<Asset, string>;
  readonly debts: Table<Debt, string>;
  readonly invoicePayments: Table<InvoicePayment, string>;
  readonly balanceAdjustments: Table<BalanceAdjustment, string>;
  readonly meta: Table<MetaRow, string>;

  constructor(name = "homefinance") {
    super(name);
    this.version(1).stores({ events: "id, hlc", meta: "key" });
    this.version(2)
      .stores({
        events: null,
        users: "id, dirty",
        categories: "id, dirty",
        paymentMethods: "id, dirty",
        transactions: "id, occurredOn, recurrenceId, dirty",
        recurrences: "id, dirty",
        meta: "key",
      })
      .upgrade((tx) => tx.table("meta").delete("localUserId"));
    // Só acrescenta a tabela de reajustes: o Dexie herda as outras da v2, e
    // nenhuma linha existente muda de forma.
    this.version(3).stores({ recurrenceAdjustments: "id, recurrenceId, dirty" });
    // Reservas: duas tabelas novas, nenhuma linha existente muda de forma.
    this.version(4).stores({ reserves: "id, dirty", reserveMovements: "id, reserveId, dirty" });
    // Metas por categoria: tabela nova, nenhuma linha existente muda de forma.
    this.version(5).stores({ budgets: "id, dirty" });
    // Conta comercial: três tabelas novas. O campo `book` das outras tabelas não é
    // indexado, então nenhuma linha existente muda de forma (ausente vale pessoal).
    this.version(6).stores({ books: "id, dirty", assets: "id, dirty", debts: "id, dirty" });
    // Pagamentos de fatura: tabela nova, nenhuma linha existente muda de forma.
    this.version(7).stores({ invoicePayments: "id, dirty" });
    // Ajustes de saldo: tabela nova, nenhuma linha existente muda de forma.
    this.version(8).stores({ balanceAdjustments: "id, dirty" });
    this.users = this.table("users");
    this.categories = this.table("categories");
    this.paymentMethods = this.table("paymentMethods");
    this.transactions = this.table("transactions");
    this.recurrences = this.table("recurrences");
    this.recurrenceAdjustments = this.table("recurrenceAdjustments");
    this.reserves = this.table("reserves");
    this.reserveMovements = this.table("reserveMovements");
    this.budgets = this.table("budgets");
    this.books = this.table("books");
    this.assets = this.table("assets");
    this.debts = this.table("debts");
    this.invoicePayments = this.table("invoicePayments");
    this.balanceAdjustments = this.table("balanceAdjustments");
    this.meta = this.table("meta");
  }
}
