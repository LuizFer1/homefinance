import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { HomeFinanceDb } from "./db";

describe("HomeFinanceDb", () => {
  it("upgrade da v1 descarta events e localUserId e mantém deviceId", async () => {
    const name = `homefinance-upgrade-${Date.now()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({ events: "id, hlc", meta: "key" });
    await v1.table("events").put({ id: "E1", hlc: "x" });
    await v1.table("meta").bulkPut([
      { key: "deviceId", value: "D1" },
      { key: "localUserId", value: "U1" },
    ]);
    v1.close();

    const db = new HomeFinanceDb(name);
    await db.open();

    // `db.tables` é o cache em memória do Dexie; o que decide se a store
    // ainda existe no IndexedDB é o `backendDB()` — checar direto nele prova
    // que o `events: null` do upgrade realmente removeu a store física.
    expect(Array.from(db.backendDB().objectStoreNames)).not.toContain("events");
    expect(await db.meta.get("deviceId")).toEqual({ key: "deviceId", value: "D1" });
    expect(await db.meta.get("localUserId")).toBeUndefined();
    await db.delete();
  });

  it("banco novo abre com as oito tabelas vazias", async () => {
    const db = new HomeFinanceDb(`homefinance-novo-${Date.now()}`);
    expect(await db.users.count()).toBe(0);
    expect(await db.categories.count()).toBe(0);
    expect(await db.paymentMethods.count()).toBe(0);
    expect(await db.transactions.count()).toBe(0);
    expect(await db.recurrences.count()).toBe(0);
    expect(await db.recurrenceAdjustments.count()).toBe(0);
    expect(await db.reserves.count()).toBe(0);
    expect(await db.reserveMovements.count()).toBe(0);
    await db.delete();
  });

  it("upgrade da v2 cria recurrenceAdjustments e mantém os lançamentos", async () => {
    const name = `homefinance-v2-${Date.now()}`;
    const v2 = new Dexie(name);
    v2.version(2).stores({
      users: "id, dirty",
      categories: "id, dirty",
      paymentMethods: "id, dirty",
      transactions: "id, occurredOn, recurrenceId, dirty",
      recurrences: "id, dirty",
      meta: "key",
    });
    await v2
      .table("transactions")
      .put({ id: "T1", occurredOn: "2026-08-05", recurrenceId: null, dirty: 0 });
    v2.close();

    const db = new HomeFinanceDb(name);
    await db.open();

    expect(await db.transactions.get("T1")).toMatchObject({ id: "T1" });
    expect(await db.recurrenceAdjustments.count()).toBe(0);
    await db.delete();
  });

  it("upgrade da v3 cria as tabelas de reservas e mantém os lançamentos", async () => {
    const name = `homefinance-v3-${Date.now()}`;
    const v3 = new Dexie(name);
    v3.version(3).stores({
      users: "id, dirty",
      categories: "id, dirty",
      paymentMethods: "id, dirty",
      transactions: "id, occurredOn, recurrenceId, dirty",
      recurrences: "id, dirty",
      recurrenceAdjustments: "id, recurrenceId, dirty",
      meta: "key",
    });
    await v3
      .table("transactions")
      .put({ id: "T1", occurredOn: "2026-08-05", recurrenceId: null, dirty: 0 });
    v3.close();

    const db = new HomeFinanceDb(name);
    await db.open();

    expect(await db.transactions.get("T1")).toMatchObject({ id: "T1" });
    expect(await db.reserves.count()).toBe(0);
    expect(await db.reserveMovements.count()).toBe(0);
    await db.delete();
  });

  it("upgrade da v5 cria books, assets e debts e mantém as linhas (sem book = pessoal)", async () => {
    const name = `homefinance-v5-${Date.now()}`;
    const v5 = new Dexie(name);
    v5.version(5).stores({
      users: "id, dirty",
      categories: "id, dirty",
      paymentMethods: "id, dirty",
      transactions: "id, occurredOn, recurrenceId, dirty",
      recurrences: "id, dirty",
      recurrenceAdjustments: "id, recurrenceId, dirty",
      reserves: "id, dirty",
      reserveMovements: "id, reserveId, dirty",
      budgets: "id, dirty",
      meta: "key",
    });
    await v5
      .table("transactions")
      .put({ id: "T1", occurredOn: "2026-08-05", recurrenceId: null, dirty: 0 });
    v5.close();

    const db = new HomeFinanceDb(name);
    await db.open();

    const antiga = await db.transactions.get("T1");
    expect(antiga).toMatchObject({ id: "T1" });
    expect(antiga).not.toHaveProperty("book");
    expect(await db.books.count()).toBe(0);
    expect(await db.assets.count()).toBe(0);
    expect(await db.debts.count()).toBe(0);
    await db.delete();
  });

  it("upgrade da v6 cria invoicePayments e não muda as linhas existentes", async () => {
    const name = `homefinance-v6-${Date.now()}`;
    const v6 = new Dexie(name);
    v6.version(6).stores({
      users: "id, dirty",
      categories: "id, dirty",
      paymentMethods: "id, dirty",
      transactions: "id, occurredOn, recurrenceId, dirty",
      recurrences: "id, dirty",
      recurrenceAdjustments: "id, recurrenceId, dirty",
      reserves: "id, dirty",
      reserveMovements: "id, reserveId, dirty",
      budgets: "id, dirty",
      books: "id, dirty",
      assets: "id, dirty",
      debts: "id, dirty",
      meta: "key",
    });
    const antiga = {
      id: "T1",
      occurredOn: "2026-08-05",
      recurrenceId: null,
      dirty: 0,
      book: "business",
    };
    await v6.table("transactions").put(antiga);
    await v6.table("meta").put({ key: "localUserId", value: "U1" });
    v6.close();

    const db = new HomeFinanceDb(name);
    await db.open();

    expect(await db.transactions.get("T1")).toEqual(antiga);
    expect(await db.meta.get("localUserId")).toEqual({ key: "localUserId", value: "U1" });
    expect(await db.invoicePayments.count()).toBe(0);
    await db.invoicePayments.put({ id: "P1", dirty: 1 } as never);
    expect(await db.invoicePayments.where("dirty").equals(1).count()).toBe(1);
    await db.delete();
  });

  it("upgrade da v7 cria balanceAdjustments e não perde dados", async () => {
    const name = `homefinance-v7-${Date.now()}`;
    const v7 = new Dexie(name);
    v7.version(7).stores({
      users: "id, dirty",
      categories: "id, dirty",
      paymentMethods: "id, dirty",
      transactions: "id, occurredOn, recurrenceId, dirty",
      recurrences: "id, dirty",
      recurrenceAdjustments: "id, recurrenceId, dirty",
      reserves: "id, dirty",
      reserveMovements: "id, reserveId, dirty",
      budgets: "id, dirty",
      books: "id, dirty",
      assets: "id, dirty",
      debts: "id, dirty",
      invoicePayments: "id, dirty",
      meta: "key",
    });
    const transacao = { id: "T1", occurredOn: "2026-08-05", recurrenceId: null, dirty: 1 };
    const fatura = { id: "P1", dirty: 0, book: "business" };
    await v7.table("transactions").put(transacao);
    await v7.table("invoicePayments").put(fatura);
    await v7.table("meta").bulkPut([
      { key: "localUserId", value: "U1" },
      { key: "deviceId", value: "D1" },
    ]);
    v7.close();

    const db = new HomeFinanceDb(name);
    await db.open();

    expect(await db.transactions.get("T1")).toEqual(transacao);
    expect(await db.invoicePayments.get("P1")).toEqual(fatura);
    expect(await db.meta.get("localUserId")).toEqual({ key: "localUserId", value: "U1" });
    expect(await db.meta.get("deviceId")).toEqual({ key: "deviceId", value: "D1" });
    expect(await db.balanceAdjustments.count()).toBe(0);
    await db.balanceAdjustments.put({ id: "A1", amountMinor: 5_000, dirty: 1 } as never);
    expect(await db.balanceAdjustments.where("dirty").equals(1).count()).toBe(1);
    await db.delete();
  });
});
