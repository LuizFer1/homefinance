import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeFinanceDb } from "../../data/db";
import { openTestDb, testSessionDeps } from "../../data/test-db.fake";
import { isAlive } from "../../domain/model/base";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { filterByMonth } from "../../domain/projections/breakdown";
import { listTransactions, totals } from "../../domain/projections/selectors";
import { monthBalance, reserveBalance } from "../../domain/reserves/balances";
import { createSession, type Session, StaleRowsError } from "../session/session";
import { createReservesStore, type ReservesStore } from "./store";

let db: HomeFinanceDb;
let session: Session;
let store: ReservesStore;
let reserveId: string;

const salary: Transaction = {
  ...ALIVE,
  id: "SAL",
  kind: "income",
  description: "Salário",
  amountMinor: 300_000,
  currency: "BRL",
  categoryId: null,
  paymentMethodId: null,
  cashbackMinor: null,
  occurredOn: "2026-10-01",
  userId: null,
  recurrenceId: null,
  occurrenceKey: null,
};

const base = {
  amountMinor: 20_000,
  description: null,
  occurredOn: "2026-10-11",
  reason: "car",
} as const;
const txs = () => Object.values(session.state.value.transactions).filter(isAlive);
const expenses = () => txs().filter((t) => t.kind === "expense");

beforeEach(async () => {
  db = openTestDb();
  session = createSession(testSessionDeps(db));
  await session.init();
  await session.putRows({ transactions: [salary] }, { localUserId: "U1" });
  store = createReservesStore(session);
  const r = await store.create(
    {
      kind: "goal",
      name: "Viagem",
      icon: "plane-tilt",
      color: "sky",
      targetMinor: null,
      multiple: null,
      essentialOverrideMinor: null,
      deadline: null,
      recurringAmountMinor: null,
    },
    "2026-10-10",
  );
  reserveId = r.id;
  await store.deposit(r.id, { amountMinor: 50_000, description: null, occurredOn: "2026-10-10" });
});

afterEach(async () => {
  await db.delete();
});

describe("retirada lançada como despesa", () => {
  it("grava movimento e despesa; dinheiro livre igual e despesa do mês maior", async () => {
    const before = monthBalance(session.state.value, "2026-10");
    const expenseBefore = totals(
      filterByMonth(listTransactions(session.state.value), "2026-10"),
    ).expenseMinor;
    const w = await store.withdraw(reserveId, { ...base, expense: { categoryId: null } });
    const [tx] = expenses();
    expect(w.expenseId).toBe(tx?.id);
    expect(tx).toMatchObject({
      amountMinor: 20_000,
      paymentMethodId: null,
      userId: "U1",
      description: "Retirada de Viagem",
      occurredOn: "2026-10-11",
    });
    expect(monthBalance(session.state.value, "2026-10")).toBe(before);
    expect(
      totals(filterByMonth(listTransactions(session.state.value), "2026-10")).expenseMinor,
    ).toBe(expenseBefore + 20_000);
    expect(reserveBalance(session.state.value, reserveId)).toBe(30_000);
  });

  it("falha no meio não grava nada", async () => {
    vi.spyOn(db.reserveMovements, "bulkPut").mockRejectedValueOnce(new Error("quota"));
    await expect(
      store.withdraw(reserveId, { ...base, expense: { categoryId: null } }),
    ).rejects.toThrow();
    expect(expenses()).toHaveLength(0);
    expect(await db.transactions.count()).toBe(1);
    expect(await db.reserveMovements.count()).toBe(1);
    expect(reserveBalance(session.state.value, reserveId)).toBe(50_000);
  });

  it("editar leva valor e data ao lançamento; desligar apaga e limpa expenseId", async () => {
    const w = await store.withdraw(reserveId, { ...base, expense: { categoryId: null } });
    await store.editMovement(w.id, {
      ...base,
      amountMinor: 10_000,
      occurredOn: "2026-10-12",
      expense: { categoryId: null },
    });
    expect(expenses()[0]).toMatchObject({ amountMinor: 10_000, occurredOn: "2026-10-12" });
    const off = await store.editMovement(w.id, { ...base, amountMinor: 10_000, expense: null });
    expect(expenses()).toHaveLength(0);
    expect(off.expenseId).toBeNull();
    // Ligar de novo cria outro lançamento.
    await store.editMovement(w.id, { ...base, amountMinor: 10_000, expense: { categoryId: null } });
    expect(expenses()).toHaveLength(1);
  });

  it("apagar a retirada mantém o lançamento", async () => {
    const w = await store.withdraw(reserveId, { ...base, expense: { categoryId: null } });
    await store.removeMovement(w.id);
    expect(expenses()).toHaveLength(1);
  });

  it("StaleRowsError quando outro aparelho mexeu no lançamento: nada é gravado", async () => {
    const w = await store.withdraw(reserveId, { ...base, expense: { categoryId: null } });
    const tx = expenses()[0] as Transaction;
    await db.transactions.put({ ...tx, amountMinor: 1, updatedAt: `${tx.updatedAt}z` });
    await expect(
      store.editMovement(w.id, { ...base, amountMinor: 5_000, expense: null }),
    ).rejects.toBeInstanceOf(StaleRowsError);
    expect((await db.reserveMovements.get(w.id))?.expenseId).toBe(tx.id);
  });
});

describe("lançamento que ainda não chegou", () => {
  it("expenseId sem linha local: edita a retirada, mantém a ligação e não cria despesa", async () => {
    const w = await store.withdraw(reserveId, { ...base });
    await db.reserveMovements.put({
      ...w,
      expenseId: "NAOCHEGOU",
    });
    await session.reload();
    const saved = await store.editMovement(w.id, {
      ...base,
      amountMinor: 5_000,
      expense: { categoryId: null },
    });
    expect(saved.expenseId).toBe("NAOCHEGOU");
    expect(saved.amountMinor).toBe(-5_000);
    expect(expenses()).toHaveLength(0);
    expect(await db.transactions.count()).toBe(1);
  });
});
