import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HomeFinanceDb } from "../../data/db";
import { openTestDb, testSessionDeps } from "../../data/test-db.fake";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { availableBalance, monthBalance } from "../../domain/reserves/balances";
import { createSession, type Session, StaleRowsError } from "../session/session";
import { type BalanceStore, createBalanceStore } from "./store";

let db: HomeFinanceDb;
let session: Session;
let store: BalanceStore;

const salary: Transaction = {
  ...ALIVE,
  id: "SAL-1",
  kind: "income",
  description: "Salário",
  amountMinor: 300_000,
  currency: "BRL",
  categoryId: null,
  paymentMethodId: null,
  cashbackMinor: null,
  occurredOn: "2026-12-01",
  userId: null,
  recurrenceId: null,
  occurrenceKey: null,
};

beforeEach(async () => {
  db = openTestDb();
  session = createSession(testSessionDeps(db));
  await session.init();
  await session.putRows({ transactions: [salary] }, { localUserId: "U1" });
  store = createBalanceStore(session);
});

afterEach(async () => {
  await db.delete();
});

const balance = () => availableBalance(session.state.value, "2099-12-31");

describe("createBalanceStore.adjust", () => {
  it("grava a diferença até o saldo digitado, com autor, data e conta", async () => {
    expect(balance()).toBe(300_000);

    const row = await store.adjust(1_250_000, "2026-12-07");

    expect(row).toMatchObject({
      amountMinor: 950_000,
      occurredOn: "2026-12-07",
      userId: "U1",
      book: "personal",
      dirty: 1,
      deletedAt: null,
    });
    expect(balance()).toBe(1_250_000);
    expect(await db.balanceAdjustments.get(row?.id ?? "")).toEqual(row);
  });

  it("aceita saldo negativo e ajusta para baixo", async () => {
    await store.adjust(-50_000, "2026-12-07");
    expect(balance()).toBe(-50_000);
    const [row] = Object.values(session.state.value.balanceAdjustments);
    expect(row?.amountMinor).toBe(-350_000);
  });

  it("não vira receita nem despesa: o saldo do mês e as transações ficam como estavam", async () => {
    const before = monthBalance(session.state.value, "2026-12");
    await store.adjust(9_999_00, "2026-12-07");
    expect(monthBalance(session.state.value, "2026-12")).toBe(before);
    expect(await db.transactions.count()).toBe(1);
  });

  it("diferença zero não grava nada e devolve null", async () => {
    const row = await store.adjust(300_000, "2026-12-07");

    expect(row).toBeNull();
    expect(await db.balanceAdjustments.count()).toBe(0);
    expect(session.state.value.balanceAdjustments).toEqual({});
  });

  it("ajustar duas vezes soma as diferenças; a segunda parte do saldo já ajustado", async () => {
    await store.adjust(500_000, "2026-12-07");
    await store.adjust(480_000, "2026-12-08");

    const amounts = Object.values(session.state.value.balanceAdjustments)
      .map((a) => a.amountMinor)
      .sort((a, b) => a - b);
    expect(amounts).toEqual([-20_000, 200_000]);
    expect(balance()).toBe(480_000);
  });

  it("recusa saldo fracionário ou acima do teto, preenchendo session.error", async () => {
    await expect(store.adjust(10.5, "2026-12-07")).rejects.toThrow("Saldo inválido");
    expect(session.error.value).toBe("Saldo inválido");
    await expect(store.adjust(10 ** 12, "2026-12-07")).rejects.toThrow("Saldo inválido");
    await expect(store.adjust(Number.NaN, "2026-12-07")).rejects.toThrow("Saldo inválido");
    expect(await db.balanceAdjustments.count()).toBe(0);
  });

  it("cada conta tem o seu saldo: o ajuste da comercial não mexe na pessoal", async () => {
    await store.adjust(400_000, "2026-12-07");
    expect(balance()).toBe(400_000);

    await session.setActiveBook("business");
    expect(balance()).toBe(0);
    const row = await store.adjust(75_000, "2026-12-07");
    expect(row?.book).toBe("business");
    expect(balance()).toBe(75_000);

    await session.setActiveBook("personal");
    expect(balance()).toBe(400_000);
  });
});

describe("createBalanceStore.remove", () => {
  it("exclui o ajuste e devolve o saldo anterior; a linha fica como lápide", async () => {
    const row = await store.adjust(700_000, "2026-12-07");
    expect(balance()).toBe(700_000);

    await store.remove(row?.id ?? "");

    expect(balance()).toBe(300_000);
    const stored = await db.balanceAdjustments.get(row?.id ?? "");
    expect(stored?.deletedAt).not.toBeNull();
    expect(stored?.dirty).toBe(1);
  });

  it("apagar de novo não é erro; id desconhecido é", async () => {
    const row = await store.adjust(700_000, "2026-12-07");
    await store.remove(row?.id ?? "");
    await expect(store.remove(row?.id ?? "")).resolves.toBeUndefined();
    await expect(store.remove("NAOEXISTE")).rejects.toThrow("Ajuste não existe");
  });
});

describe("createBalanceStore.remove com o banco à frente do estado", () => {
  it("se o ajuste mudou no disco desde o boot, não grava por cima: StaleRowsError e o estado se cura", async () => {
    const row = await store.adjust(700_000, "2026-12-07");
    const id = row?.id ?? "";
    // Outra aba ou o sync regravou a linha (versão nova) sem a sessão saber.
    const ahead = { ...row, updatedAt: "9999999999999-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ", dirty: 0 };
    await db.balanceAdjustments.put(ahead as never);

    await expect(store.remove(id)).rejects.toBeInstanceOf(StaleRowsError);

    expect(session.error.value).toBe("Os dados mudaram em outra aba. Feche e abra de novo.");
    const stored = await db.balanceAdjustments.get(id);
    expect(stored).toEqual(ahead);
    expect(stored?.deletedAt).toBeNull();
    // A sessão passou a enxergar o que o banco tem.
    expect(session.state.value.balanceAdjustments[id]?.updatedAt).toBe(ahead.updatedAt);
  });
});
