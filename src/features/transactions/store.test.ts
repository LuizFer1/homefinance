import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeFinanceDb } from "../../data/db";
import { openTestDb, testSessionDeps } from "../../data/test-db.fake";
import type { TransactionDraft } from "../../domain/model/transaction";
import { createSession, type Session, StaleRowsError } from "../session/session";
import { createTransactionsStore, type TransactionsStore } from "./store";

const MERCADO: TransactionDraft = {
  kind: "expense",
  description: "Mercado",
  amountMinor: 15_490,
  currency: "BRL",
  categoryId: null,
  paymentMethodId: null,
  cashbackMinor: null,
  occurredOn: "2026-09-24",
  recurrenceId: null,
  occurrenceKey: null,
};

let db: HomeFinanceDb;
let session: Session;
let store: TransactionsStore;

beforeEach(async () => {
  db = openTestDb();
  session = createSession(testSessionDeps(db));
  await session.init();
  session.localUserId.value = "AUTOR-1";
  store = createTransactionsStore(session);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
});

describe("createTransactionsStore", () => {
  it("add grava com o autor da sessão", async () => {
    const row = await store.add(MERCADO);
    expect(row).toMatchObject({ ...MERCADO, userId: "AUTOR-1", deletedAt: null });
    expect(await db.transactions.get(row.id)).toEqual(row);
  });

  it("undoAdd apaga mesmo depois de trocar de conta", async () => {
    const row = await store.add(MERCADO);
    await session.setActiveBook("business");

    await store.undoAdd(row);

    expect((await db.transactions.get(row.id))?.deletedAt).not.toBeNull();
  });

  it("undoAdd recusa quando a linha mudou depois de gravada", async () => {
    const row = await store.add(MERCADO);
    await store.edit(row.id, { ...MERCADO, amountMinor: 20_000 });

    await expect(store.undoAdd(row)).rejects.toBeInstanceOf(StaleRowsError);
    expect((await db.transactions.get(row.id))?.deletedAt).toBeNull();
  });

  it("undoAdd funciona depois de o sync só limpar o dirty", async () => {
    const row = await store.add(MERCADO);
    await db.transactions.put({ ...row, dirty: 0 });
    await session.reload();

    await store.undoAdd(row);

    expect((await db.transactions.get(row.id))?.deletedAt).not.toBeNull();
  });

  it("add sem perfil local grava userId nulo", async () => {
    session.localUserId.value = null;
    const row = await store.add(MERCADO);
    expect(row.userId).toBeNull();
    expect((await db.transactions.get(row.id))?.userId).toBeNull();
  });

  it("edit troca os campos e preserva o autor", async () => {
    const created = await store.add(MERCADO);
    session.localUserId.value = "OUTRA-PESSOA";

    const edited = await store.edit(created.id, { ...MERCADO, amountMinor: 20_000 });

    expect(edited.amountMinor).toBe(20_000);
    expect(edited.userId).toBe("AUTOR-1");
    expect(await db.transactions.get(created.id)).toEqual(edited);
  });

  it("edit ignora userId estranho no draft e preserva o autor original", async () => {
    const created = await store.add(MERCADO);

    // `TransactionDraft` não tem `userId`, mas nada impede que uma chamada
    // indevida (bug de UI, cast solto) empurre o campo mesmo assim. O cast
    // simula esse cenário: `edit` precisa continuar imune, porque a proteção
    // de autoria não pode depender só do tipo estático.
    const comAutorEstranho = {
      ...MERCADO,
      amountMinor: 999,
      userId: "INTRUSO",
    } as TransactionDraft;
    const edited = await store.edit(created.id, comAutorEstranho);

    expect(edited.userId).toBe("AUTOR-1");
    expect(edited.amountMinor).toBe(999);
    expect(await db.transactions.get(created.id)).toEqual(edited);
  });

  it("edit zera o cashback", async () => {
    const created = await store.add({ ...MERCADO, cashbackMinor: 300 });
    const edited = await store.edit(created.id, { ...MERCADO, cashbackMinor: null });
    expect(edited.cashbackMinor).toBeNull();
    expect(await db.transactions.get(created.id)).toEqual(edited);
  });

  it("remove marca deletedAt e mantém a linha", async () => {
    const created = await store.add(MERCADO);
    const removed = await store.remove(created.id);
    expect(session.state.value.transactions[created.id]?.deletedAt).not.toBeNull();
    expect(await db.transactions.count()).toBe(1);
    expect(await db.transactions.get(created.id)).toEqual(removed);
  });

  it("falha de escrita rejeita e não publica", async () => {
    vi.spyOn(db.transactions, "put").mockRejectedValueOnce(new Error("quota exceeded"));
    await expect(store.add(MERCADO)).rejects.toThrow("quota exceeded");
    expect(session.state.value.transactions).toEqual({});
  });

  it("edit depois de remove rejeita e não muda estado nem publica erro nulo", async () => {
    const created = await store.add(MERCADO);
    const removed = await store.remove(created.id);

    await expect(store.edit(created.id, { ...MERCADO, amountMinor: 1 })).rejects.toThrow();

    expect(session.state.value.transactions[created.id]).toEqual(removed);
    expect(session.error.value).not.toBeNull();
  });

  it("edit com put rejeitado mantém a linha antiga em memória e no banco", async () => {
    const created = await store.add(MERCADO);
    vi.spyOn(db.transactions, "put").mockRejectedValueOnce(new Error("quota exceeded"));

    await expect(store.edit(created.id, { ...MERCADO, amountMinor: 30_000 })).rejects.toThrow(
      "quota exceeded",
    );

    expect(session.state.value.transactions[created.id]).toEqual(created);
    expect(await db.transactions.get(created.id)).toEqual(created);
    expect(session.error.value).toBe("quota exceeded");
  });

  it("confirm grava valor e data reais e tira a marca de estimada", async () => {
    const estimada = await store.add({ ...MERCADO, estimated: true });

    const row = await store.confirm(estimada.id, { amountMinor: 32_000, occurredOn: "2026-09-26" });

    expect(row).toMatchObject({ amountMinor: 32_000, occurredOn: "2026-09-26", estimated: false });
    expect((await db.transactions.get(estimada.id))?.estimated).toBe(false);
  });

  it("confirm com o mesmo valor ainda confirma", async () => {
    const estimada = await store.add({ ...MERCADO, estimated: true });

    const row = await store.confirm(estimada.id, {
      amountMinor: MERCADO.amountMinor,
      occurredOn: MERCADO.occurredOn,
    });

    expect(row.estimated).toBe(false);
    expect(row.updatedAt).not.toBe(estimada.updatedAt);
  });

  it("confirm recusa valor inválido e não grava", async () => {
    const estimada = await store.add({ ...MERCADO, estimated: true });

    await expect(
      store.confirm(estimada.id, { amountMinor: 0, occurredOn: MERCADO.occurredOn }),
    ).rejects.toThrow(/inválido/);
    expect(session.error.value).toMatch(/inválido/);
    expect((await db.transactions.get(estimada.id))?.estimated).toBe(true);
  });

  describe("setCategory", () => {
    async function withCategory() {
      const category = await session.mutate("categories", (repo) =>
        repo.create({ name: "Alimentação", icon: "utensils", color: "sky", kind: "expense" }),
      );
      const a = await store.add(MERCADO);
      const b = await store.add({ ...MERCADO, description: "Padaria" });
      return { category, a, b };
    }

    it("aplica a categoria a todos num lote só", async () => {
      const { category, a, b } = await withCategory();

      expect(await store.setCategory([a.id, b.id], category.id)).toBe(2);

      expect((await db.transactions.get(a.id))?.categoryId).toBe(category.id);
      expect((await db.transactions.get(b.id))?.categoryId).toBe(category.id);
      expect((await db.transactions.get(a.id))?.dirty).toBe(1);
      expect(session.state.value.transactions[b.id]?.categoryId).toBe(category.id);
    });

    it("quem já tem a categoria não conta como mudado", async () => {
      const { category, a, b } = await withCategory();
      await store.setCategory([a.id], category.id);

      expect(await store.setCategory([a.id, b.id], category.id)).toBe(1);
    });

    it("uma linha mudada por fora recusa o lote inteiro, sem gravar nenhuma", async () => {
      const { category, a, b } = await withCategory();
      // Outra aba mexe em `b` depois de a tela ter lido o estado.
      await db.transactions.put({ ...b, updatedAt: "9999" });

      await expect(store.setCategory([a.id, b.id], category.id)).rejects.toThrow();

      expect((await db.transactions.get(a.id))?.categoryId).toBeNull();
      expect(session.error.value).not.toBeNull();
    });

    it("lançamento apagado ou categoria inexistente recusa e avisa", async () => {
      const { category, a } = await withCategory();
      await store.remove(a.id);

      await expect(store.setCategory([a.id], category.id)).rejects.toThrow(/não existe/);
      await expect(store.setCategory([a.id], "FANTASMA")).rejects.toThrow(/não existe/);
      expect(session.error.value).toMatch(/não existe/);
    });
  });
});
