import { signal } from "@preact/signals";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./app";
import { deferCardMigration, readCardMigrationDeferral } from "./data/card-migration";
import type { HomeFinanceDb } from "./data/db";
import { HUB_KEYS } from "./data/hub-link";
import { buildRow } from "./data/repository";
import { openTestDb, TEST_DEVICE_ID, testSessionDeps } from "./data/test-db.fake";
import { createRowClock } from "./domain/clock/row-clock";
import { LEGACY_CREDIT_METHOD_ID } from "./domain/defaults/defaults";
import { stableEntityIdV1, stableEntityIdV2 } from "./domain/ids/stable-id";
import { type BookAccount, BUSINESS_BOOK_ID } from "./domain/model/book-account";
import type { Budget } from "./domain/model/budget";
import type { Category } from "./domain/model/category";
import type { PaymentMethod } from "./domain/model/payment-method";
import type { Recurrence } from "./domain/model/recurrence";
import type { Reserve, ReserveMovement } from "./domain/model/reserve";
import type { Transaction } from "./domain/model/transaction";
import type { User } from "./domain/model/user";
import { createAssetsStore } from "./features/assets/store";
import { createBooksStore } from "./features/books/store";
import { createBudgetsStore } from "./features/budgets/store";
import { createCardsStore } from "./features/cards/store";
import { createDebtsStore } from "./features/debts/store";
import { pendingHelp } from "./features/help/deep-link";
import { createImportStore } from "./features/import/store";
import { createOnboardingStore } from "./features/onboarding/store";
import { hideValues } from "./features/privacy/privacy";
import { createProfileStore } from "./features/profile/store";
import { createRecurrenceStore } from "./features/recurrence/store";
import { createRegistryStore } from "./features/registry/store";
import { createReservesStore } from "./features/reserves/store";
import { ACTIVE_BOOK_KEY, createSession, LOCAL_USER_ID_KEY } from "./features/session/session";
import { createSyncStore } from "./features/sync/store";
import { tapAmount } from "./features/transactions/amount-keys.fake";
import { createTransactionsStore } from "./features/transactions/store";
import { createFakeHistory } from "./features/ui/history.fake";
import { HOLD_MS } from "./features/ui/hold-button";
import { createUpdateStore } from "./features/update/store";

const PERFIL_LOCAL = "01J9F3K2M7QX8YB4TVWZ0DCEHU";

/** Bancos abertos no teste corrente, apagados no `afterEach`. */
let abertos: HomeFinanceDb[] = [];

afterEach(async () => {
  cleanup();
  await Promise.all(abertos.map((db) => db.delete()));
  abertos = [];
});

/** Banco real sobre `fake-indexeddb`, vazio: aparelho virgem. */
function novoBanco(): HomeFinanceDb {
  const db = openTestDb();
  abertos.push(db);
  return db;
}

/**
 * Relógio das linhas semeadas antes do `render`. Anda atrás do da sessão
 * (`testSessionDeps` começa em 1_754_697_600_000), como um cadastro antigo.
 */
function seedClock() {
  return createRowClock({
    deviceId: TEST_DEVICE_ID,
    now: () => 1_754_697_500_000,
    randomChunk: (count) => Array.from({ length: count }, () => 0),
  });
}

/**
 * Aparelho **já cadastrado**: o meta traz `localUserId` e a tabela `users` a
 * linha correspondente. Sem a linha, o perfil em Ajustes ficaria desabilitado
 * (perfil nulo) e os testes de edição não teriam o que abrir.
 */
async function cadastrado(): Promise<HomeFinanceDb> {
  const db = novoBanco();
  await db.users.put(
    buildRow<User>(seedClock(), { name: "Luiz", color: "teal", avatar: null }, PERFIL_LOCAL),
  );
  await db.meta.put({ key: LOCAL_USER_ID_KEY, value: PERFIL_LOCAL });
  return db;
}

/** As stores partilham a mesma sessao, como em producao. */
function buildStores(db: HomeFinanceDb) {
  const session = createSession(testSessionDeps(db));
  const recurrence = createRecurrenceStore(session);
  return {
    session,
    store: createTransactionsStore(session),
    registry: createRegistryStore(session),
    profileStore: createProfileStore(session),
    recurrence,
    onboarding: createOnboardingStore(session),
    importer: createImportStore(session, recurrence),
    reserves: createReservesStore(session),
    budgets: createBudgetsStore(session),
    assets: createAssetsStore(session),
    debts: createDebtsStore(session),
    books: createBooksStore(session),
    cards: createCardsStore(session, db),
    // Sem service worker: nenhum aviso de versão nova, como no primeiro acesso.
    update: createUpdateStore({ reload: () => {}, now: () => 0 }),
    // Nunca chega à rede nos testes do App: o `fetch` rejeita como um hub fora
    // de alcance, e sem ligação gravada o sync automático nem o chama.
    sync: createSyncStore({
      db,
      session,
      fetch: () => Promise.reject(new TypeError("sem rede")),
      now: () => 0,
      isOnline: () => true,
      onStale: () => {},
    }),
    deviceNameGuess: "Celular de teste",
    readPdf: () => Promise.resolve([]),
    processFile: () => Promise.resolve("data:image/webp;base64,AAAA"),
    onReset: async () => {},
    onExport: async () => {},
    onImportPrepare: async () => ({ ok: false as const, message: "sem arquivo" }),
    onImportApply: async () => {},
  };
}

/**
 * O lugar v1 da competência de julho da série A ocupado pela ocorrência de outra
 * série (a colisão do id v1): julho é passado, então só a folha a recria.
 */
async function comCompetenciaPerdida(db: HomeFinanceDb): Promise<string> {
  const A = "01JC0000000000000000000001";
  const key = `${A}:2026-07`;
  const clock = seedClock();
  await db.recurrences.put(
    buildRow<Recurrence>(
      clock,
      {
        kind: "income",
        description: "Salário",
        amountMinor: 500_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        frequency: "monthly",
        scheduleType: "dayOfMonth",
        scheduleN: 5,
        startOn: "2026-07-05",
        endOn: "2026-07-05",
        active: true,
      },
      A,
    ),
  );
  await db.transactions.put(
    buildRow<Transaction>(
      clock,
      {
        kind: "expense",
        description: "Luz",
        amountMinor: 10_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: "2026-06-05",
        userId: null,
        recurrenceId: "01JC00000000000000000OUTRA",
        occurrenceKey: "01JC00000000000000000OUTRA:2026-06",
      },
      stableEntityIdV1(key),
    ),
  );
  return key;
}

/**
 * O mesmo destino existe na fila de acoes e na barra inferior. As consultas
 * precisam dizer qual, senao ficam ambiguas.
 */
function naBarra() {
  return within(screen.getByRole("navigation", { name: "Seções" }));
}

const aba = (nome: string) => fireEvent.click(naBarra().getByRole("button", { name: nome }));
const abaAtual = () => naBarra().queryByRole("button", { current: "page" })?.textContent ?? null;
const voltar = () => fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

/** O "+" da barra, que abre o lançamento de qualquer tela. */
function lancar() {
  return naBarra().getByRole("button", { name: "Lançar" });
}

/** Os últimos lançamentos do Início: a descrição pode estar também nas pendências. */
function nosUltimos() {
  return within(screen.getByRole("region", { name: "Últimos lançamentos" }));
}

/** Abre o modal pela acao rapida de despesa e espera a primeira etapa. */
async function abrirModal() {
  fireEvent.click(lancar());
  await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
}

/** Os Ajustes não têm aba: o avatar do Início é o caminho. */
function abrirAjustes() {
  if (abaAtual() !== "Início") aba("Início");
  fireEvent.click(screen.getByRole("button", { name: "Perfil e ajustes" }));
}

/** Navega ate Ajustes e entra na sub-tela pedida. */
function irParaCadastro(nome: RegExp) {
  abrirAjustes();
  fireEvent.click(screen.getByRole("button", { name: nome }));
}

/** Avanca todas as etapas da wizard (3 na edicao, 4 na criacao) e salva. */
function concluirWizard() {
  for (let i = 0; i < 6 && screen.queryByRole("button", { name: "Continuar" }); i += 1) {
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  }
  fireEvent.click(screen.getByRole("button", { name: /adicionar|salvar/i }));
}

async function addTransaction(description: string, amount: string) {
  await abrirModal();
  fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: description } });
  tapAmount(amount);
  concluirWizard();
  // A folha só fecha depois de gravar. Esperar por ela primeiro: com ela aberta, montar o
  // erro do `getByText` imprime a tela inteira e gasta sozinho o prazo do `waitFor`.
  await waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
  await waitFor(() => expect(nosUltimos().getByText(description)).toBeDefined());
}

/** Abre a edicao tocando no lancamento e espera o modal. */
async function abrirEdicao(description: string) {
  fireEvent.click(screen.getByRole("button", { name: `Editar ${description}` }));
  await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
}

describe("lançamento rápido", () => {
  it("avisa o que gravou, e Desfazer apaga o lançamento", async () => {
    const db = await cadastrado();
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Padaria", "9,90");

    expect(screen.getByRole("status").textContent).toContain("9,90 em Sem categoria");
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(async () => {
      const [row] = await db.transactions.toArray();
      expect(row?.deletedAt).not.toBeNull();
    });
    // O aviso ainda leva a saída dele para desmontar.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull());
  });
  it("ocultar valores com o aviso no ar mascara o valor do aviso", async () => {
    const db = await cadastrado();
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Padaria", "9,90");
    expect(screen.getByRole("status").textContent).toContain("9,90");
    act(() => {
      hideValues.value = true;
    });
    try {
      expect(screen.getByRole("status").textContent).not.toContain("9,90");
    } finally {
      hideValues.value = false;
    }
  });
});

describe("App", () => {
  it("mostra avatar, conta e saldo no cabecalho, sem saudacao nem botao de tema", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Início" })).toBeDefined());
    expect(screen.getByRole("button", { name: "Perfil e ajustes" })).toBeDefined();
    expect(screen.getByTestId("total-balance")).toBeDefined();
    expect(screen.getByText("Podemos gastar")).toBeDefined();
    expect(screen.queryByText(/Bom dia/)).toBeNull();
    for (const nome of ["Extrato", "Planejar", "Resumo"]) {
      aba(nome);
      expect(screen.getByRole("heading", { level: 1, name: nome })).toBeDefined();
      expect(screen.queryByRole("button", { name: /Mudar para o tema/ })).toBeNull();
    }
  });

  it("Nova categoria no meio do lançamento abre o cadastro por cima, volta com ela marcada e grava", async () => {
    const db = await cadastrado();
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await abrirModal();
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Ração" } });
    tapAmount("45,00");
    fireEvent.click(screen.getByRole("button", { name: "Todas" }));

    fireEvent.click(await screen.findByRole("button", { name: /^Nova( categoria)?$/ }));
    // O cadastro ocupa o lugar do formulário (nada de ir parar em Ajustes) e nasce com o tipo
    // do lançamento: uma despesa em curso quer uma categoria de despesa.
    const nome = await screen.findByRole("textbox", { name: "Nome" });
    expect(screen.getByRole("heading", { name: "Nova categoria" })).toBeDefined();
    expect((screen.getByRole("radio", { name: "Despesas" }) as HTMLInputElement).checked).toBe(
      true,
    );
    fireEvent.input(nome, { target: { value: "Pets" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar categoria" }));

    // De volta ao lançamento, na etapa da categoria, com "Pets" marcada.
    const pets = await screen.findByRole("radio", { name: "Pets" });
    expect((pets as HTMLInputElement).checked).toBe(true);
    expect(screen.getByDisplayValue("Ração")).toBeDefined();
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("45,00");

    concluirWizard();
    await waitFor(async () => {
      const [pet] = (await db.categories.toArray()).filter((row) => row.name === "Pets");
      const lancamento = (await db.transactions.toArray()).find(
        (row) => row.description === "Ração",
      );
      expect(pet).toBeDefined();
      expect(lancamento?.amountMinor).toBe(4500);
      expect(lancamento?.categoryId).toBe(pet?.id);
    });
  });

  it("competência perdida pela colisão do id: avisa, pergunta e só grava ao confirmar", async () => {
    const db = await cadastrado();
    const key = await comCompetenciaPerdida(db);
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);

    await waitFor(() =>
      expect(screen.getByText("1 lançamento de recorrente não foi gravado.")).toBeDefined(),
    );
    expect(await db.transactions.get(stableEntityIdV2(key))).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Revisar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Recriar 1 lançamento" }));

    await waitFor(async () =>
      expect(await db.transactions.get(stableEntityIdV2(key))).toMatchObject({
        description: "Salário",
        occurredOn: "2026-07-05",
        deletedAt: null,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText("1 lançamento de recorrente não foi gravado.")).toBeNull(),
    );
  });

  it("com hub pareado, o aviso da competência perdida espera a primeira rodada do sync", async () => {
    // O outro aparelho pode já ter respondido (ou gravado a competência): o que o
    // hub tem para este aparelho chega na primeira rodada. Perguntar antes dela
    // ofereceria recriar o que o outro já apagou.
    const db = await cadastrado();
    await comCompetenciaPerdida(db);
    await db.meta.bulkPut([
      { key: HUB_KEYS.address, value: "192.168.0.5:7777" },
      { key: HUB_KEYS.key, value: "f".repeat(64) },
      { key: HUB_KEYS.epoch, value: "1" },
    ]);
    let falha: (cause: unknown) => void = () => {};
    const fetch = vi.fn(
      () =>
        new Promise<Response>((_, reject) => {
          falha = reject;
        }),
    );
    const stores = buildStores(db);
    stores.sync = createSyncStore({
      db,
      session: stores.session,
      fetch,
      now: () => 0,
      isOnline: () => true,
      onStale: () => {},
    });
    render(<App {...stores} today="2026-08-08" />);

    // A rodada começou: o boot (materialização e reparo) já terminou.
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByText("1 lançamento de recorrente não foi gravado.")).toBeNull();

    // Hub fora de alcance: a rodada termina em falha e o aviso aparece mesmo assim.
    falha(new TypeError("sem rede"));
    await waitFor(() =>
      expect(screen.getByText("1 lançamento de recorrente não foi gravado.")).toBeDefined(),
    );
  });

  it("avisa da versão nova e atualiza só quando a pessoa pede", async () => {
    const apply = vi.fn();
    const stores = buildStores(await cadastrado());
    const update = { ...stores.update, ready: signal(true), apply };
    render(<App {...stores} update={update} today="2026-08-08" />);

    await waitFor(() => expect(screen.getByText("Nova versão disponível")).toBeDefined());
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("o olho aparece uma vez só, no cabeçalho do Início e no do Resumo", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await screen.findByRole("button", { name: "Perfil e ajustes" });
    expect(screen.getAllByRole("button", { name: "Ocultar valores" })).toHaveLength(1);

    fireEvent.click(naBarra().getByRole("button", { name: "Resumo" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Resumo" })).toBeDefined());
    expect(screen.getAllByRole("button", { name: "Ocultar valores" })).toHaveLength(1);
  });

  it("o aviso de versão nova vem logo abaixo do cabeçalho do Início", async () => {
    const stores = buildStores(await cadastrado());
    const update = { ...stores.update, ready: signal(true) };
    render(<App {...stores} update={update} today="2026-08-08" />);
    const aviso = (await screen.findByText("Nova versão disponível")).closest("[role=status]");
    expect(aviso?.parentElement?.previousElementSibling?.tagName).toBe("HEADER");
  });

  it("adiciona um lançamento e atualiza os totais", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    await addTransaction("Mercado", "12,34");

    // Os totais moraram no Inicio ate a reestruturacao; agora sao do Resumo.
    fireEvent.click(naBarra().getByRole("button", { name: "Resumo" }));
    expect(screen.getByTestId("total-expense").textContent).toContain("12,34");
  });

  it("edita gravando o campo alterado na linha do lançamento", async () => {
    const db = await cadastrado();
    const stores = buildStores(db);
    const edit = vi.spyOn(stores.store, "edit");
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Mercado", "12,34");

    await abrirEdicao("Mercado");
    tapAmount("5,00");
    concluirWizard();

    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    await edit.mock.results[0]?.value;
    const [linha] = await db.transactions.toArray();
    expect(linha).toMatchObject({ description: "Mercado", amountMinor: 500, dirty: 1 });
  });

  it("reclassificar oferece aplicar às semelhantes e grava só o confirmado", async () => {
    const db = await cadastrado();
    const clock = seedClock();
    const CAT = "01J9F3K2M7QX8YB4TVWZ0DCCAT";
    await db.categories.put(
      buildRow<Category>(
        clock,
        { name: "Padarias", icon: "tag", color: "amber", kind: "expense" },
        CAT,
      ),
    );
    const base = {
      kind: "expense" as const,
      amountMinor: 1_000,
      currency: "BRL" as const,
      categoryId: null,
      paymentMethodId: null,
      cashbackMinor: null,
      occurredOn: "2026-08-01",
      userId: null,
      recurrenceId: null,
      occurrenceKey: null,
    };
    await db.transactions.bulkPut([
      buildRow<Transaction>(
        clock,
        { ...base, description: "Padaria" },
        "01J9F3K2M7QX8YB4TVWZ0DCT01",
      ),
      buildRow<Transaction>(
        clock,
        { ...base, description: "PADARIA 12" },
        "01J9F3K2M7QX8YB4TVWZ0DCT02",
      ),
      buildRow<Transaction>(
        clock,
        { ...base, description: "Cinema" },
        "01J9F3K2M7QX8YB4TVWZ0DCT03",
      ),
    ]);
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(screen.getByText("Padaria")).toBeDefined());

    await abrirEdicao("Padaria");
    fireEvent.click(screen.getByRole("button", { name: "Categoria" }));
    fireEvent.click(screen.getByRole("radio", { name: "Padarias" }));
    concluirWizard();

    await waitFor(() => expect(screen.getByText(/Outro lançamento de/)).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: /Continuar/, hidden: true }));
    fireEvent.click(screen.getByRole("button", { name: "Aplicar categoria", hidden: true }));

    await waitFor(async () => {
      const rows = await db.transactions.toArray();
      const byId = Object.fromEntries(rows.map((row) => [row.description, row.categoryId]));
      expect(byId).toEqual({ Padaria: CAT, "PADARIA 12": CAT, Cinema: null });
    });
  });

  it("não regrava a linha quando nada mudou na edição", async () => {
    // O draft vai inteiro; quem percebe que nada mudou é o repositório, que
    // devolve a linha sem gravar nem avançar `updatedAt`.
    const db = await cadastrado();
    const stores = buildStores(db);
    const edit = vi.spyOn(stores.store, "edit");
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Mercado", "12,34");
    const [antes] = await db.transactions.toArray();

    await abrirEdicao("Mercado");
    concluirWizard();

    await waitFor(() => expect(screen.queryByLabelText("Descrição")).toBeNull());
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    await edit.mock.results[0]?.value;
    const [depois] = await db.transactions.toArray();
    expect(depois?.updatedAt).toBe(antes?.updatedAt);
  });

  it("falha ao gravar aparece no alerta e não vira rejeição solta", async () => {
    // A escrita é fire-and-forget: a mensagem vem do `session.error`, e o
    // `ignoreHandled` impede a promise rejeitada de escapar (o Vitest acusaria).
    const db = await cadastrado();
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    vi.spyOn(db.transactions, "put").mockRejectedValueOnce(new Error("disco cheio"));

    await abrirModal();
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Mercado" } });
    tapAmount("12,34");
    concluirWizard();

    expect((await screen.findByRole("alert")).textContent).toContain("disco cheio");
    expect(screen.queryByText("Mercado")).toBeNull();
    expect(await db.transactions.count()).toBe(0);
  });

  it("remove o lançamento da lista", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Mercado", "12,34");

    /*
      `shouldAdvanceTime` porque o `waitFor` logo abaixo depende do relógio
      andar: com timers falsos parados ele esgotaria o tempo sem nunca reavaliar.
    */
    // Excluir mora na edição: abre o lançamento e segura a lixeira do sheet.
    fireEvent.click(screen.getByRole("button", { name: "Editar Mercado" }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Excluir Mercado (segure para confirmar)" }),
    );
    await act(async () => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    vi.useRealTimers();

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Nenhum lançamento ainda/i })).toBeDefined(),
    );
  });

  it("apagar devolve o foco a um título da tela, e abrir outra tela também", async () => {
    // Sem isto o foco cai no body, e quem usa teclado recomeça do topo a cada linha apagada.
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Padaria", "5,00");
    await addTransaction("Mercado", "12,34");

    const linha = screen.getByRole("button", { name: "Editar Mercado" });
    linha.focus();
    await abrirEdicao("Mercado");
    // Só o cronômetro do botão: com o `setImmediate` falso, a gravação do fake-indexeddb ficaria
    // na fila descartada pelo `useRealTimers`, e a linha às vezes não sumia.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Excluir Mercado (segure para confirmar)" }),
    );
    await act(async () => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    vi.useRealTimers();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Editar Mercado" })).toBeNull(),
    );
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Últimos lançamentos" }),
    );

    const verExtrato = screen.getByRole("button", { name: "Ver extrato" });
    verExtrato.focus();
    fireEvent.click(verExtrato);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Extrato" }));
  });

  it("mostra erro quando o armazenamento não abre", async () => {
    const broken = novoBanco();
    vi.spyOn(broken.meta, "get").mockRejectedValue(new Error("IndexedDB indisponível"));
    render(<App {...buildStores(broken)} today="2026-08-08" />);

    await waitFor(() => expect(screen.getByText(/IndexedDB indisponível/)).toBeDefined());
  });
});

/** Gesto horizontal na `<main>` (arraste entre abas). */
function arrastarHorizontal(main: Element, fromX: number, toX: number) {
  fireEvent.pointerDown(main, {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX: fromX,
    clientY: 200,
    button: 0,
  });
  // Passo intermédio para travar o eixo horizontal (limiar ~10px).
  fireEvent.pointerMove(main, {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX: fromX + (toX > fromX ? 20 : -20),
    clientY: 200,
  });
  fireEvent.pointerMove(main, {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX: toX,
    clientY: 200,
  });
  fireEvent.pointerUp(main, {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX: toX,
    clientY: 200,
  });
}

describe("navegacao", () => {
  it("arrastar para a esquerda vai de Inicio para o Extrato", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    const main = document.querySelector("main.hf-swipe");
    expect(main).not.toBeNull();
    arrastarHorizontal(main as Element, 200, 100);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Extrato" })).toBeDefined());
    expect(naBarra().getByRole("button", { name: "Extrato" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("arrastar para a direita vai do Resumo para Planejar", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    aba("Resumo");
    const main = document.querySelector("main.hf-swipe");
    expect(main).not.toBeNull();
    arrastarHorizontal(main as Element, 100, 220);

    await waitFor(() => expect(screen.getByRole("region", { name: "Planejar" })).toBeDefined());
    expect(naBarra().getByRole("button", { name: "Planejar" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("tela nova abre no topo e a volta devolve os Ajustes onde estavam", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(((o: ScrollToOptions) => {
      window.scrollY = o.top ?? 0;
    }) as typeof window.scrollTo);
    try {
      render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
      await waitFor(() => expect(lancar()).toBeDefined());

      window.scrollY = 300;
      abrirAjustes();
      expect(window.scrollY).toBe(0);

      window.scrollY = 485;
      fireEvent.click(screen.getByRole("button", { name: /^Categorias/ }));
      expect(screen.getByRole("heading", { name: "Categorias" })).toBeDefined();
      expect(window.scrollY).toBe(0);

      voltar();
      expect(window.scrollY).toBe(485);
      voltar();
      expect(window.scrollY).toBe(300);

      // Pelo arraste vale a mesma regra da barra.
      arrastarHorizontal(document.querySelector("main.hf-swipe") as Element, 220, 100);
      await waitFor(() => expect(screen.getByRole("heading", { name: "Extrato" })).toBeDefined());
      expect(window.scrollY).toBe(0);
    } finally {
      scrollTo.mockRestore();
      window.scrollY = 0;
    }
  });

  it("sub-tela aberta de outra aba volta para a aba de onde saiu, na mesma altura", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(((o: ScrollToOptions) => {
      window.scrollY = o.top ?? 0;
    }) as typeof window.scrollTo);
    try {
      render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
      await waitFor(() => expect(lancar()).toBeDefined());

      window.scrollY = 120;
      irParaCadastro(/Luiz/);
      expect(screen.getByRole("region", { name: "Seu perfil" })).toBeDefined();
      expect(window.scrollY).toBe(0);
      voltar();
      expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
      voltar();
      expect(abaAtual()).toBe("Início");
      expect(window.scrollY).toBe(120);

      // De Planejar, a volta é para Planejar.
      aba("Planejar");
      window.scrollY = 90;
      fireEvent.click(screen.getByRole("button", { name: /^Cadastrar cartão/ }));
      expect(screen.getByRole("region", { name: "Formas de pagamento" })).toBeDefined();
      expect(abaAtual()).toBeNull();
      voltar();
      expect(abaAtual()).toBe("Planejar");
      expect(window.scrollY).toBe(90);

      // Sair pela barra esquece o caminho: os Ajustes abrem na raiz e voltam para o Início.
      irParaCadastro(/Luiz/);
      aba("Extrato");
      abrirAjustes();
      expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
      voltar();
      expect(abaAtual()).toBe("Início");
    } finally {
      scrollTo.mockRestore();
      window.scrollY = 0;
    }
  });

  it("perfil que termina de salvar depois da troca de aba não puxa a pessoa de volta", async () => {
    const stores = buildStores(await cadastrado());
    let gravou = () => {};
    vi.spyOn(stores.profileStore, "editProfile").mockImplementation(
      () =>
        new Promise<User>((resolve) => {
          gravou = () => resolve({} as User);
        }),
    );
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    irParaCadastro(/Luiz/);
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    aba("Planejar");
    await act(async () => gravou());

    expect(abaAtual()).toBe("Planejar");
  });

  it("'Cadastrar salário' de Planejar abre o lançamento como receita que se repete", async () => {
    const db = await cadastrado();
    const clock = seedClock();
    // Uma saída recorrente e nenhuma entrada: o card "Já comprometido" com o convite.
    await db.recurrences.put(
      buildRow<Recurrence>(
        clock,
        {
          kind: "expense",
          description: "Aluguel",
          amountMinor: 80_000,
          currency: "BRL",
          categoryId: null,
          paymentMethodId: null,
          cashbackMinor: null,
          frequency: "monthly",
          scheduleType: "dayOfMonth",
          scheduleN: 10,
          startOn: "2026-06-10",
          endOn: null,
          active: true,
        },
        "01JC0000000000000000000009",
      ),
    );
    await db.transactions.put(
      buildRow<Transaction>(
        clock,
        {
          kind: "expense",
          description: "Padaria",
          amountMinor: 1_500,
          currency: "BRL",
          categoryId: null,
          paymentMethodId: null,
          cashbackMinor: null,
          occurredOn: "2026-08-05",
          userId: null,
          recurrenceId: null,
          occurrenceKey: null,
        },
        "01JC0000000000000000000008",
      ),
    );
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    aba("Planejar");
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar salário" }));

    await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
    expect(screen.getByRole("radio", { name: "Receita" })).toHaveProperty("checked", true);
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Salário" } });
    tapAmount("5000,00");
    fireEvent.click(screen.getByRole("button", { name: /Repetir/ }));
    expect(screen.getByRole("radio", { name: "Repete" })).toHaveProperty("checked", true);
  });

  it("troca para categorias e volta para lancamentos", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    irParaCadastro(/^Categorias/);
    expect(screen.getByRole("region", { name: "Categorias" })).toBeDefined();

    fireEvent.click(naBarra().getByRole("button", { name: "Início" }));
    expect(lancar()).toBeDefined();
    expect(screen.queryByRole("region", { name: "Categorias" })).toBeNull();
  });

  it("cadastra categoria e volta com o lancamento intacto", async () => {
    // O ciclo que a fatia inteira existe para permitir: sair da tela de
    // lancamentos, cadastrar, e voltar sem perder nada — as duas telas leem a
    // mesmo estado.
    const db = await cadastrado();
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await addTransaction("Mercado", "12,34");

    irParaCadastro(/^Categorias/);
    fireEvent.click(screen.getByRole("button", { name: /^Nova categoria$/ }));
    fireEvent.input(screen.getByRole("textbox", { name: "Nome" }), {
      target: { value: "Alimentacao" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: /^Adicionar/ }));
    await waitFor(() => expect(screen.getByText("Alimentacao")).toBeDefined());

    fireEvent.click(naBarra().getByRole("button", { name: "Início" }));

    // O lancamento continua la, e as duas linhas foram para o mesmo banco.
    expect(nosUltimos().getByText("Mercado")).toBeDefined();
    expect((await db.transactions.toArray()).map((t) => t.description)).toEqual(["Mercado"]);
    expect((await db.categories.toArray()).map((c) => c.name)).toEqual(["Alimentacao"]);
  });

  it("a tela de pagamentos oferece o tipo e a de categorias nao", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    irParaCadastro(/^Categorias/);
    fireEvent.click(screen.getByRole("button", { name: /^Nova categoria$/ }));
    expect(screen.queryByLabelText(/tipo de pagamento/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    irParaCadastro(/^Formas de pagamento/);
    fireEvent.click(screen.getByRole("button", { name: /^Nova forma de pagamento$/ }));
    expect(screen.getByLabelText(/tipo de pagamento/i)).toBeDefined();
  });
});

describe("caminho e movimento entre telas", () => {
  /** A tela que entrou, e de que lado. Só a de fora: Planejar e Extrato têm as próprias. */
  const tela = () => document.querySelector<HTMLElement>("main > .hf-screen") as HTMLElement;
  const lado = () => tela().dataset.dir;
  const arrastar = (fromX: number, toX: number) =>
    arrastarHorizontal(document.querySelector("main.hf-swipe") as Element, fromX, toX);
  const titulo = () => screen.getByRole("heading", { level: 1 }).textContent;

  const NUBANK = "01J9F3K2M7QX8YB4TVWZ0DCEA2";
  const INTER = "01J9F3K2M7QX8YB4TVWZ0DCEA3";

  /** Dois cartões, com fatura de agosto a vencer em cada um. */
  async function comDoisCartoes(): Promise<HomeFinanceDb> {
    const db = await cadastrado();
    const clock = seedClock();
    const cartao = (id: string, name: string, closingDay: number, dueDay: number) =>
      buildRow<PaymentMethod>(
        clock,
        {
          name,
          icon: "credit-card",
          color: "violet",
          kind: "credit",
          bank: name,
          closingDay,
          dueDay,
        },
        id,
      );
    const compra = (paymentMethodId: string, description: string) =>
      buildRow<Transaction>(clock, {
        kind: "expense",
        description,
        amountMinor: 12_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId,
        cashbackMinor: null,
        occurredOn: "2026-08-02",
        userId: null,
        recurrenceId: null,
        occurrenceKey: null,
      });
    await db.paymentMethods.bulkPut([
      cartao(NUBANK, "Nubank", 5, 12),
      cartao(INTER, "Inter", 6, 15),
    ]);
    await db.transactions.bulkPut([compra(NUBANK, "Mercado"), compra(INTER, "Farmácia")]);
    return db;
  }

  async function pronto(db?: HomeFinanceDb) {
    const stores = buildStores(db ?? (await cadastrado()));
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    return stores;
  }

  it("abrir o app não anima; o arraste percorre a barra e cada tela entra do seu lado", async () => {
    await pronto();
    expect(lado()).toBeUndefined();

    for (const nome of ["Extrato", "Planejar", "Resumo"]) {
      const antes = tela();
      arrastar(220, 100);
      expect(abaAtual()).toBe(nome);
      expect(lado()).toBe("next");
      expect(tela()).not.toBe(antes);
      // Entra uma vez só: o conteúdo não faz também a volta do arraste.
      expect(document.querySelector("main")?.dataset.committed).toBe("true");
      expect(document.querySelector("main")?.style.transform).toBe("");
    }
    const ultima = tela();
    arrastar(220, 100);
    expect(tela()).toBe(ultima);

    for (const nome of ["Planejar", "Extrato", "Início"]) {
      arrastar(100, 220);
      expect(abaAtual()).toBe(nome);
      expect(lado()).toBe("back");
    }
  });

  it("pela barra vale a ordem das abas; sub-tela abre por um lado e volta pelo outro", async () => {
    await pronto();
    aba("Planejar");
    expect(lado()).toBe("next");
    aba("Extrato");
    expect(lado()).toBe("back");
    abrirAjustes();
    expect(lado()).toBe("next");
    voltar();
    expect(lado()).toBe("back");
    expect(titulo()).toBe("Início");
  });

  it("de Início para Faturas e de volta; a segunda fatura abre o próprio cartão e mês", async () => {
    await pronto(await comDoisCartoes());
    for (const [linha, cartao, compra] of [
      [/Fatura Nubank/, "Nubank", "Mercado"],
      [/Fatura Inter/, "Inter", "Farmácia"],
    ] as const) {
      fireEvent.click(screen.getByRole("button", { name: linha }));
      expect(titulo()).toBe("Faturas");
      expect(abaAtual()).toBe("Planejar");
      expect(screen.getByRole("radio", { name: cartao })).toHaveProperty("checked", true);
      expect(screen.getByRole("radio", { name: /^Ago/ })).toHaveProperty("checked", true);
      expect(screen.getByText(compra)).toBeDefined();
      voltar();
      expect(titulo()).toBe("Início");
      expect(abaAtual()).toBe("Início");
    }

    aba("Planejar");
    const cartoes = within(screen.getByRole("region", { name: "Cartões" }));
    fireEvent.click(cartoes.getByRole("button", { name: /^Inter/ }));
    expect(screen.getByRole("radio", { name: "Inter" })).toHaveProperty("checked", true);
    voltar();
    expect(titulo()).toBe("Planejar");
  });

  it("em Faturas, nos Ajustes e com um sheet aberto o arraste não troca de tela", async () => {
    await pronto(await comDoisCartoes());
    fireEvent.click(screen.getByRole("button", { name: /Fatura Nubank/ }));
    arrastar(100, 220);
    expect(titulo()).toBe("Faturas");

    abrirAjustes();
    arrastar(220, 100);
    expect(titulo()).toBe("Ajustes");
    aba("Início");

    await abrirModal();
    arrastar(220, 100);
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(abaAtual()).toBe("Início");

    // Os sheets do Resumo moram dentro do <main>, onde o arraste começa.
    aba("Resumo");
    fireEvent.click(screen.getByRole("button", { name: /^Últimos 6 meses/ }));
    const sheet = screen.getByRole("dialog", { name: "Últimos 6 meses" });
    arrastarHorizontal(sheet.firstElementChild as Element, 100, 220);
    expect(abaAtual()).toBe("Resumo");
  });

  it("deslizar sobre os filtros do Extrato não troca de aba", async () => {
    await pronto(await comDoisCartoes());
    aba("Extrato");
    arrastarHorizontal(screen.getByRole("button", { name: "Categoria" }), 220, 100);
    expect(abaAtual()).toBe("Extrato");
  });

  it("Faturas leva a Formas de pagamento, e cada volta desfaz um passo", async () => {
    await pronto();
    irParaCadastro(/^Ajuda/);
    fireEvent.click(screen.getByRole("button", { name: /Onde vejo a fatura do cartão/ }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir Faturas" }));
    expect(titulo()).toBe("Faturas");
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar cartão" }));
    expect(titulo()).toBe("Formas de pagamento");

    for (const anterior of ["Faturas", "Onde vejo a fatura do cartão?"]) {
      voltar();
      expect(titulo()).toBe(anterior);
      expect(lado()).toBe("back");
    }
    // A Ajuda volta no artigo de onde se saiu; a volta dele é para a lista, dentro da página.
    fireEvent.click(screen.getByRole("button", { name: "Voltar para a Ajuda" }));
    for (const anterior of ["Ajustes", "Início"]) {
      voltar();
      expect(titulo()).toBe(anterior);
      expect(lado()).toBe("back");
    }
  });

  it("o segmento de Planejar é lembrado, e o detalhe da reserva volta para Reservas", async () => {
    const stores = await pronto();
    await act(async () => {
      await stores.reserves.create(
        {
          kind: "goal",
          name: "Viagem",
          icon: "gift",
          color: "rose",
          targetMinor: null,
          multiple: null,
          essentialOverrideMinor: null,
          deadline: null,
          recurringAmountMinor: null,
        },
        "2026-08-08",
      );
    });
    aba("Planejar");
    fireEvent.click(screen.getByRole("radio", { name: "Reservas" }));
    aba("Início");
    aba("Planejar");
    fireEvent.click(screen.getByRole("button", { name: /Viagem/ }));
    expect(titulo()).toBe("Viagem");
    expect(abaAtual()).toBe("Planejar");
    arrastar(100, 220);
    expect(titulo()).toBe("Viagem");
    fireEvent.click(screen.getByRole("button", { name: /^Voltar/ }));
    expect(titulo()).toBe("Planejar");
    expect(screen.getByRole("radio", { name: "Reservas" })).toHaveProperty("checked", true);
  });

  it("a versão do app está no fim da Ajuda, e dá para verificar por ela", async () => {
    const stores = buildStores(await cadastrado());
    const check = vi.fn(async () => "current" as const);
    render(<App {...stores} update={{ ...stores.update, check }} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    irParaCadastro(/^Ajuda e versão/);
    expect(screen.getByText("Atualização")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Verificar" }));
    expect(await screen.findByText("Você está na versão mais recente.")).toBeDefined();
    expect(check).toHaveBeenCalledWith(true);
  });
});

describe("modal de lançamento", () => {
  it("reajustar a série é um modo do Ajustar repetição: mesmo sheet, grava o reajuste", async () => {
    const db = await cadastrado();
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await act(() =>
      stores.recurrence.createSeries(
        {
          kind: "expense",
          description: "Aluguel",
          amountMinor: 150_000,
          currency: "BRL",
          categoryId: null,
          paymentMethodId: null,
          cashbackMinor: null,
          occurredOn: "2026-08-05",
          recurrenceId: null,
          occurrenceKey: null,
        },
        {
          frequency: "monthly",
          scheduleType: "dayOfMonth",
          scheduleN: 5,
          endOn: null,
          variable: false,
        },
        "2026-08-08",
      ),
    );

    await abrirEdicao("Aluguel");
    fireEvent.click(screen.getByRole("button", { name: "Ajustar repetição" }));
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Ajustar repetição" })).toBeDefined(),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Reajustar" }));
    // Nada de trocar de sheet no meio: o diálogo é o mesmo e o título não muda.
    expect(screen.getByRole("dialog", { name: "Ajustar repetição" })).toBeDefined();
    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "165000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar reajuste" }));

    await waitFor(async () => {
      const [reajuste] = await db.recurrenceAdjustments.toArray();
      expect(reajuste).toMatchObject({ amountMinor: 165_000 });
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Ajustar repetição" })).toBeNull(),
    );
  });

  it("editar a ocorrência pergunta e 'Este e os próximos' muda a série", async () => {
    const db = await cadastrado();
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await act(() =>
      stores.recurrence.createSeries(
        {
          kind: "expense",
          description: "Aluguel",
          amountMinor: 150_000,
          currency: "BRL",
          categoryId: null,
          paymentMethodId: null,
          cashbackMinor: null,
          occurredOn: "2026-08-05",
          recurrenceId: null,
          occurrenceKey: null,
        },
        {
          frequency: "monthly",
          scheduleType: "dayOfMonth",
          scheduleN: 5,
          endOn: null,
          variable: false,
        },
        "2026-08-08",
      ),
    );

    await abrirEdicao("Aluguel");
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Aluguel apto" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    fireEvent.click(await screen.findByRole("radio", { name: /Este e os próximos/ }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(async () => {
      const [series] = await db.recurrences.toArray();
      expect(series?.description).toBe("Aluguel apto");
    });
    const [linha] = await db.transactions.toArray();
    expect(linha?.description).toBe("Aluguel apto");

    await act(() => stores.recurrence.materializeDue("2026-09-10"));
    const setembro = (await db.transactions.toArray()).find(
      (row) => row.occurredOn === "2026-09-05",
    );
    expect(setembro?.description).toBe("Aluguel apto");
  });

  async function pronto() {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
  }

  it("série variável: a estimativa aparece em A confirmar e sai de lá ao confirmar", async () => {
    const stores = buildStores(await cadastrado());
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    await act(() =>
      stores.recurrence.createSeries(
        {
          kind: "expense",
          description: "Conta de luz",
          amountMinor: 20_000,
          currency: "BRL",
          categoryId: null,
          paymentMethodId: null,
          cashbackMinor: null,
          occurredOn: "2026-08-05",
          recurrenceId: null,
          occurrenceKey: null,
        },
        {
          frequency: "monthly",
          scheduleType: "dayOfMonth",
          scheduleN: 5,
          endOn: null,
          variable: true,
        },
        "2026-08-08",
      ),
    );

    const bloco = await screen.findByRole("region", { name: "Precisa de atenção" });
    // Uma linha a confirmar, e a outra é a falta de categoria do mesmo lançamento.
    expect(within(bloco).getAllByRole("button", { name: /^Confirmar / })).toHaveLength(1);
    expect(screen.getByTestId("month-estimated").textContent).toContain("200,00");

    // Série variável abre o ajuste, mas não tem reajuste.
    await abrirEdicao("Conta de luz");
    fireEvent.click(screen.getByRole("button", { name: "Ajustar repetição" }));
    await screen.findByRole("dialog", { name: "Ajustar repetição" });
    expect(screen.queryByRole("radio", { name: "Reajustar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    fireEvent.click(within(bloco).getByRole("button", { name: "Confirmar Conta de luz" }));
    fireEvent.input(await screen.findByLabelText("Valor real"), { target: { value: "32000" } });
    fireEvent.click(screen.getByRole("button", { name: /^Confirmar R\$\s?320,00$/ }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /^Confirmar Conta/ })).toBeNull(),
    );
    expect(screen.queryByTestId("month-estimated")).toBeNull();
    const [row] = Object.values(stores.session.state.value.transactions);
    expect(row).toMatchObject({ amountMinor: 32_000, estimated: false });
  });

  it("o formulário não fica na tela até a ação ser tocada", async () => {
    // A tela principal e a lista. O formulario so aparece quando pedido — e o
    // que libera espaco vertical num celular.
    await pronto();

    expect(screen.queryByLabelText("Descrição")).toBeNull();

    fireEvent.click(lancar());

    expect(screen.getByLabelText("Descrição")).toBeDefined();
  });

  it("fechar descarta o rascunho sem gravar nada", async () => {
    await pronto();
    await abrirModal();
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Nao vai" } });

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    await waitFor(() => expect(screen.queryByLabelText("Descrição")).toBeNull());
    expect(screen.queryByText("Nao vai")).toBeNull();
  });

  it("reabrir depois de fechar começa limpo", async () => {
    // A wizard e montada so enquanto o modal esta aberto, com key. Sem isso o
    // rascunho abandonado reapareceria no proximo lancamento.
    await pronto();
    await abrirModal();
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Rascunho" } });
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    await abrirModal();

    expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe("");
  });

  it("salvar fecha o modal e mostra o lançamento na lista", async () => {
    await pronto();

    await addTransaction("Padaria", "9,90");

    expect(screen.queryByLabelText("Descrição")).toBeNull();
    expect(nosUltimos().getByText("Padaria")).toBeDefined();
  });
});

describe("fila de ações rápidas", () => {
  async function pronto() {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
  }

  it("o avatar do cabeçalho traz a inicial do perfil", async () => {
    await pronto();

    expect(screen.getByRole("button", { name: "Perfil e ajustes" }).textContent).toBe("L");
  });

  it("Despesa abre o modal já em despesa", async () => {
    // Economiza um toque no caso mais comum: o tipo ja vem escolhido.
    await pronto();

    fireEvent.click(lancar());

    await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
    expect((screen.getByRole("radio", { name: "Despesa" }) as HTMLInputElement).checked).toBe(true);
  });

  it("o tipo é escolhido na primeira etapa: Receita marca o radio", async () => {
    await pronto();

    fireEvent.click(lancar());
    await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));

    expect((screen.getByRole("radio", { name: "Receita" }) as HTMLInputElement).checked).toBe(true);
  });

  it("o Início não tem mais a fila de Despesa e Receita", async () => {
    await pronto();

    expect(screen.queryByRole("navigation", { name: "Ações rápidas" })).toBeNull();
  });

  it("o tipo escolhido não vaza para a próxima abertura", async () => {
    // A wizard e remontada por key a cada abertura. Sem isso, abrir e trocar para
    // receita manteria receita selecionada na seguinte.
    await pronto();
    fireEvent.click(lancar());
    await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    fireEvent.click(lancar());

    await waitFor(() => expect(screen.getByLabelText("Descrição")).toBeDefined());
    expect((screen.getByRole("radio", { name: "Despesa" }) as HTMLInputElement).checked).toBe(true);
  });
});

describe("as quatro telas", () => {
  async function pronto() {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
  }

  it("abre em Início", async () => {
    await pronto();

    expect(naBarra().getByRole("button", { name: "Início" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("o saldo total mora no Início e o Resumo traz o do mês", async () => {
    // O redesign tirou o cabeçalho fixo: Resumo e Ajustes têm título próprio,
    // e cada tela diz qual recorte é o seu número.
    await pronto();
    expect(screen.getByTestId("total-balance")).toBeDefined();

    fireEvent.click(naBarra().getByRole("button", { name: "Resumo" }));
    expect(screen.queryByTestId("total-balance")).toBeNull();
    expect(screen.getByRole("heading", { name: "Resumo" })).toBeDefined();
  });

  it("o Resumo mostra os totais e diz quando não há nada", async () => {
    await pronto();
    fireEvent.click(naBarra().getByRole("button", { name: "Resumo" }));
    expect(screen.getByText(/O resumo de agosto aparece aqui/)).toBeDefined();

    fireEvent.click(naBarra().getByRole("button", { name: "Início" }));
    await addTransaction("Mercado", "12,34");
    fireEvent.click(naBarra().getByRole("button", { name: "Resumo" }));

    expect(screen.getByTestId("total-expense").textContent).toContain("12,34");
    expect(screen.getByText(/1 lançamento/)).toBeDefined();
  });

  it("Ajustes lista os cadastros com a contagem", async () => {
    await pronto();

    abrirAjustes();

    expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Categorias/ })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Formas de pagamento/ })).toBeDefined();
  });

  it("hub e uma entrada tocavel que abre a sub-tela; perfil abre a edicao", async () => {
    // Sync existe no projeto, e opcional e roda na maquina da pessoa — a linha
    // diz isso antes de parear. Perfil e editavel: o cadastro ja aconteceu.
    await pronto();

    abrirAjustes();

    expect(screen.getByRole("button", { name: /Luiz/ })).toBeDefined();
    expect(screen.getByText(/nunca um servidor de terceiros/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Sincronizar" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Sincronizar com o hub/ }));
    expect(screen.getByRole("region", { name: "Hub de sincronização" })).toBeDefined();
    // O pareamento abre em "Antes de parear"; o formulário vem dois toques depois.
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    fireEvent.click(screen.getByRole("button", { name: "Digitar o código" }));
    expect(screen.getByRole("button", { name: "Parear" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: /Luiz/ }));
    expect(screen.getByRole("region", { name: "Seu perfil" })).toBeDefined();
  });

  it("a ligação com o hub é lida mesmo se a materialização falhar no boot", async () => {
    const stores = buildStores(await cadastrado());
    vi.spyOn(stores.recurrence, "materializeDue").mockRejectedValueOnce(new Error("quota"));
    const syncInit = vi.spyOn(stores.sync, "init");
    render(<App {...stores} today="2026-08-08" />);

    await waitFor(() => expect(syncInit).toHaveBeenCalledTimes(1));
  });

  it("deep link do hub abre a sub-tela preenchida depois do boot", async () => {
    const stores = buildStores(await cadastrado());
    stores.sync.pendingDeepLink.value = { address: "192.168.0.5:7777", token: "ABCDEF" };
    render(<App {...stores} today="2026-08-08" />);

    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Hub de sincronização" })).toBeDefined(),
    );
    expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe("ABCDEF");
    // O efeito que consome o link roda depois da pintura da sub-tela.
    await waitFor(() => expect(stores.sync.pendingDeepLink.value).toBeNull());
  });

  it("deep link sem token num aparelho pareado abre a troca de endereço mesmo com a ligação lida tarde", async () => {
    const db = await cadastrado();
    await db.meta.bulkPut([
      { key: HUB_KEYS.address, value: "192.168.0.5:7777" },
      { key: HUB_KEYS.key, value: "f".repeat(64) },
      { key: HUB_KEYS.epoch, value: "1" },
    ]);
    const stores = buildStores(db);
    // A ligação só sai do disco depois do boot inteiro; aqui, bem depois.
    let liberar: () => void = () => {};
    const atraso = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    const init = stores.sync.init;
    vi.spyOn(stores.sync, "init").mockImplementation(async () => {
      await atraso;
      await init();
    });
    stores.sync.pendingDeepLink.value = { address: "192.168.0.6:7777", token: null };
    render(<App {...stores} today="2026-08-08" />);

    await waitFor(() => expect(stores.sync.init).toHaveBeenCalled());
    // Antes de a ligação ser lida o link espera: nada de pareamento com o endereço.
    expect(screen.queryByRole("region", { name: "Hub de sincronização" })).toBeNull();
    expect(stores.sync.pendingDeepLink.value).not.toBeNull();

    liberar();
    expect(await screen.findByRole("button", { name: "Testar e salvar" })).toBeDefined();
    expect(screen.getByText("192.168.0.6:7777", { selector: "dd" })).toBeDefined();
    await waitFor(() => expect(stores.sync.pendingDeepLink.value).toBeNull());
  });

  it("o avatar do cabecalho abre os Ajustes, e o perfil e a primeira linha", async () => {
    // Mudar foto/nome/cor e o que se espera ao tocar no rosto. Os Ajustes nao tem aba: sem o
    // avatar, nada na tela levaria a eles.
    await pronto();

    fireEvent.click(screen.getByRole("button", { name: "Perfil e ajustes" }));
    expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Editar perfil/ }));

    expect(screen.getByRole("region", { name: "Seu perfil" })).toBeDefined();
  });

  it("sair de Ajustes e voltar cai na raiz, não na sub-tela", async () => {
    await pronto();
    irParaCadastro(/^Categorias/);
    expect(screen.getByRole("region", { name: "Categorias" })).toBeDefined();

    fireEvent.click(naBarra().getByRole("button", { name: "Início" }));
    abrirAjustes();

    expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
  });

  it("o botão voltar sai da sub-tela de cadastro", async () => {
    await pronto();
    irParaCadastro(/^Categorias/);

    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

    expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
  });

  it("Lançar está em todas as abas e sub-telas, e abre a despesa", async () => {
    await pronto();
    const lancarDaqui = async () => {
      await abrirModal();
      expect(screen.getByRole("radio", { name: "Despesa" })).toHaveProperty("checked", true);
      fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
      await waitFor(() => expect(screen.queryByLabelText("Descrição")).toBeNull());
    };
    for (const nome of ["Início", "Extrato", "Planejar", "Resumo"]) {
      aba(nome);
      await lancarDaqui();
      expect(abaAtual()).toBe(nome);
    }
    abrirAjustes();
    await lancarDaqui();
    for (const linha of [/Editar perfil/, /^Categorias/, /^Formas de/, /^Sincronizar/, /^Ajuda/]) {
      fireEvent.click(screen.getByRole("button", { name: linha }));
      await lancarDaqui();
      voltar();
    }
    expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined();
  });

  it("um só Lançar na tela, também com lançamentos e com a página rolada", async () => {
    // Já houve um "+" na lista e um flutuante que cobria a coluna dos valores (#161, INI-3).
    await pronto();
    await addTransaction("Padaria", "9,90");
    act(() => {
      window.scrollY = 300;
      window.dispatchEvent(new Event("scroll"));
    });
    for (const nome of ["Início", "Extrato", "Planejar", "Resumo"]) {
      aba(nome);
      expect(screen.getAllByRole("button", { name: /^(Lançar|Lançamento)$/ })).toEqual([lancar()]);
    }
    window.scrollY = 0;
  });
});

describe("primeiro uso", () => {
  /** Aparelho virgem: sem `localUserId` no meta. */
  function novoAparelho(over: Partial<Parameters<typeof App>[0]> = {}) {
    const db = novoBanco();
    render(<App {...buildStores(db)} today="2026-08-08" {...over} />);
    return db;
  }

  it("bloqueia o app com o wizard na primeira abertura", async () => {
    // Renderiza no lugar do app, nao sobre ele: nao ha tela por tras do wizard
    // que faca sentido sem um autor.
    novoAparelho();

    await waitFor(() => expect(screen.getByLabelText(/seu nome/i)).toBeDefined());
    expect(screen.queryByRole("button", { name: "Lançar" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Seções" })).toBeNull();
  });

  it("nao pede cadastro quando o aparelho ja tem perfil local", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);

    await waitFor(() => expect(lancar()).toBeDefined());
    expect(screen.queryByLabelText(/seu nome/i)).toBeNull();
  });

  it("pede cadastro mesmo com um user de outro aparelho ja na tabela", async () => {
    // Decisao transversal 6: derivar de "existe algum user na tabela" faria
    // este aparelho pular o cadastro depois do sync, e todo lancamento
    // seguinte sairia sem autor.
    const db = novoBanco();
    await db.users.put(
      buildRow<User>(
        seedClock(),
        { name: "Ana", color: "rose", avatar: null },
        "01J9F3K2M7QX8YB4TVWZ0DCEHO",
      ),
    );
    render(<App {...buildStores(db)} today="2026-08-08" />);

    await waitFor(() => expect(screen.getByLabelText(/seu nome/i)).toBeDefined());
  });

  it("concluir o wizard abre o app com o perfil no avatar e as formas padrao", async () => {
    const db = novoAparelho();
    await waitFor(() => expect(screen.getByLabelText(/seu nome/i)).toBeDefined());

    fireEvent.input(screen.getByLabelText(/seu nome/i), { target: { value: "Luiz" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Turquesa" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: /começar/i }));

    await waitFor(() => expect(lancar()).toBeDefined());
    expect(screen.getByRole("button", { name: "Perfil e ajustes" }).textContent).toBe("L");
    // Perfil, as três formas padrao e as categorias padrao, numa escrita so.
    const [perfil] = await db.users.toArray();
    expect(perfil?.name).toBe("Luiz");
    expect(await db.paymentMethods.count()).toBe(3);
    expect(await db.categories.count()).toBeGreaterThan(0);
    expect((await db.meta.get(LOCAL_USER_ID_KEY))?.value).toBe(perfil?.id);
  });

  it("falha na escrita do lote mantem o wizard na tela, sem estado parcial", async () => {
    const db = novoBanco();
    // Falha no meio do lote: `users` e `categories` já foram escritos na
    // transação quando `paymentMethods` rejeita, e o Dexie desfaz tudo.
    const falha = vi
      .spyOn(db.paymentMethods, "bulkPut")
      .mockRejectedValueOnce(new Error("QuotaExceededError"));
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(screen.getByLabelText(/seu nome/i)).toBeDefined());

    fireEvent.input(screen.getByLabelText(/seu nome/i), { target: { value: "Luiz" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: /começar/i }));

    expect((await screen.findByRole("alert")).textContent).toContain("QuotaExceededError");
    expect(falha).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /começar/i })).toBeDefined();
    expect(await db.users.count()).toBe(0);
    expect(await db.categories.count()).toBe(0);
    expect(await db.meta.get(LOCAL_USER_ID_KEY)).toBeUndefined();
  });
});

describe("perfil e reset nas configuracoes", () => {
  async function emAjustes(
    onReset: () => Promise<void> = async () => {},
    onExport: () => Promise<void> = async () => {},
    preparar: (db: HomeFinanceDb) => Promise<void> = async () => {},
  ) {
    const db = await cadastrado();
    await preparar(db);
    render(<App {...buildStores(db)} onReset={onReset} onExport={onExport} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    abrirAjustes();
    return db;
  }

  /** Exportar, restaurar e apagar moram no sheet "Backup e dados", que fecha ao escolher. */
  function escolherEmDados(nome: RegExp) {
    fireEvent.click(screen.getByRole("button", { name: /^Backup e dados/ }));
    const dados = within(screen.getByRole("dialog", { name: "Backup e dados" }));
    fireEvent.click(dados.getByRole("button", { name: nome }));
  }

  it("sem hub, o cartao do perfil mostra o palpite do nome do aparelho", async () => {
    await emAjustes();
    expect(await screen.findByText("Celular de teste")).toBeDefined();
  });

  it("pareado, o cartao do perfil mostra o nome do aparelho do pareamento", async () => {
    await emAjustes(undefined, undefined, async (db) => {
      await db.meta.bulkPut([
        { key: "hubAddress", value: "192.168.0.5:7777" },
        { key: "hubKey", value: "a".repeat(64) },
        { key: "hubEpoch", value: "E1" },
        { key: "hubDeviceName", value: "Pixel da Ana" },
      ]);
    });
    expect(await screen.findByText("Pixel da Ana")).toBeDefined();
  });

  it("Importar PDF, no Extrato, abre o dialogo de fatura ou extrato", async () => {
    await emAjustes();
    aba("Extrato");
    fireEvent.click(await screen.findByRole("button", { name: "Importar PDF" }));
    expect(await screen.findByRole("dialog", { name: "Importar fatura ou extrato" })).toBeDefined();
  });

  it("exporta os dados em duas etapas: aviso e depois o download", async () => {
    const onExport = vi.fn(async () => {});
    await emAjustes(async () => {}, onExport);

    escolherEmDados(/^exportar/i);
    const sheet = screen.getByRole("dialog", { name: "Exportar uma cópia" });
    expect(onExport).not.toHaveBeenCalled();

    fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    expect(within(sheet).getByText("homefinance-2026-08-08.json")).toBeDefined();
    fireEvent.click(within(sheet).getByRole("button", { name: /baixar arquivo/i }));

    await waitFor(() => expect(onExport).toHaveBeenCalledTimes(1));
  });

  it("abre a importacao em Backup e dados, em duas etapas, sem gravar nada", async () => {
    await emAjustes();

    escolherEmDados(/^restaurar backup/i);
    const sheet = screen.getByRole("dialog", { name: "Restaurar backup" });

    expect(within(sheet).getByLabelText("Escolher arquivo")).toBeDefined();
    expect(within(sheet).getByRole("list", { name: "Etapas" }).children).toHaveLength(2);
    expect(within(sheet).queryByRole("button", { name: /^importar \d+/i })).toBeNull();
  });

  it("oferece resetar a conta atras da digitacao exata", async () => {
    const onReset = vi.fn();
    await emAjustes(onReset);

    // A zona de risco abre um sheet próprio; a confirmação mora nele.
    escolherEmDados(/apagar tudo deste aparelho/i);
    const botao = within(
      screen.getByRole("dialog", { name: "Apagar tudo deste aparelho" }),
    ).getByRole("button", { name: /^apagar tudo deste aparelho$/i });
    // O botão fica ativo, mas sem o texto exato o toque só explica o que falta.
    fireEvent.click(botao);
    expect(onReset).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("APAGAR");

    fireEvent.input(screen.getByLabelText(/digite apagar/i), { target: { value: "APAGAR" } });
    fireEvent.click(botao);

    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("reset que falha mostra o motivo no sheet, sem rejeicao solta", async () => {
    await emAjustes(async () => {
      throw new Error("Banco bloqueado por outra aba");
    });

    escolherEmDados(/apagar tudo deste aparelho/i);
    const sheet = within(screen.getByRole("dialog", { name: "Apagar tudo deste aparelho" }));
    fireEvent.input(screen.getByLabelText(/digite apagar/i), { target: { value: "APAGAR" } });
    fireEvent.click(sheet.getByRole("button", { name: /^apagar tudo deste aparelho$/i }));

    expect((await sheet.findByRole("alert")).textContent).toContain(
      "Banco bloqueado por outra aba",
    );
  });

  it("falha ao salvar o perfil aparece num alerta so, junto do formulario", async () => {
    // A falha passa pelo `mutate`, que preenche `session.error`; a tela de
    // perfil mostra o motivo perto do botão e limpa o global, para o mesmo
    // erro não aparecer duas vezes.
    const db = await emAjustes();
    fireEvent.click(screen.getByRole("button", { name: /Luiz/ }));
    vi.spyOn(db.users, "put").mockRejectedValueOnce(new Error("disco cheio"));

    fireEvent.input(screen.getByLabelText(/seu nome/i), { target: { value: "Ana" } });
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("disco cheio"));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Seu perfil" })).toBeDefined();
  });

  it("edita nome e cor do perfil e volta para Ajustes", async () => {
    const db = await emAjustes();

    fireEvent.click(screen.getByRole("button", { name: /Luiz/ }));
    fireEvent.input(screen.getByLabelText(/seu nome/i), { target: { value: "Ana" } });
    fireEvent.click(screen.getByRole("radio", { name: "Rosa" }));
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Configurações" })).toBeDefined(),
    );
    expect(screen.getByRole("button", { name: /Ana/ })).toBeDefined();
    expect(await db.users.get(PERFIL_LOCAL)).toMatchObject({ name: "Ana", color: "rose" });
  });
});

describe("reservas", () => {
  async function pronto(db?: HomeFinanceDb) {
    const stores = buildStores(db ?? (await cadastrado()));
    render(<App {...stores} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    return stores;
  }

  const abrirReservas = () => {
    aba("Planejar");
    fireEvent.click(screen.getByRole("radio", { name: "Reservas" }));
  };
  const naLista = () => {
    expect(screen.getByRole("heading", { name: "Planejar" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Reservas" })).toHaveProperty("checked", true);
  };

  it("barra na ordem Início · Extrato · Lançar · Planejar · Resumo", async () => {
    await pronto();
    const nomes = naBarra()
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? b.textContent?.trim());
    expect(nomes).toEqual(["Início", "Extrato", "Lançar", "Planejar", "Resumo"]);
  });

  it("Reservas vazia cria a emergência e abre o detalhe ao tocar", async () => {
    await pronto();
    abrirReservas();
    fireEvent.input(await screen.findByLabelText("Quanto você gasta com o essencial por mês?"), {
      target: { value: "300000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Criar reserva de emergência" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Emergência/ }));
    expect(await screen.findByRole("button", { name: "Guardar" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Reserva de emergência" })).toBeDefined();
  });

  it("guardar pelo sheet reduz o saldo total do Início", async () => {
    // Salário de R$ 3.000 no mês e uma caixinha vazia, semeados antes do boot.
    const db = await cadastrado();
    await db.transactions.put(
      buildRow<Transaction>(seedClock(), {
        kind: "income",
        description: "Salário",
        amountMinor: 300_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: "2026-08-05",
        userId: PERFIL_LOCAL,
        recurrenceId: null,
        occurrenceKey: null,
      }),
    );
    await db.reserves.put(
      buildRow<Reserve>(seedClock(), {
        kind: "goal",
        name: "Viagem",
        icon: "gift",
        color: "rose",
        targetMinor: null,
        multiple: null,
        essentialCategoryIds: null,
        essentialOverrideMinor: null,
        deadline: null,
        recurring: null,
      }),
    );
    await pronto(db);
    expect(screen.getByTestId("total-balance").textContent).toContain("3.000");

    abrirReservas();
    fireEvent.click(await screen.findByRole("button", { name: /Viagem/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Guardar" }));
    fireEvent.input(await screen.findByRole("textbox", { name: "Valor" }), {
      target: { value: "50000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    // O "Guardar" da página fica atrás do sheet: o do rodapé é o último.
    fireEvent.click(screen.getAllByRole("button", { name: "Guardar" }).at(-1) as HTMLElement);

    await waitFor(() => expect(screen.queryByLabelText("Valor")).toBeNull());
    fireEvent.click(naBarra().getByRole("button", { name: "Início" }));
    await waitFor(() => expect(screen.getByTestId("total-balance").textContent).toContain("2.500"));
  });

  it("ajustar saldo pelo Início muda o saldo total sem criar lançamento nem mexer na renda", async () => {
    const db = await cadastrado();
    await db.transactions.put(
      buildRow<Transaction>(seedClock(), {
        kind: "income",
        description: "Salário",
        amountMinor: 300_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: "2026-08-05",
        userId: PERFIL_LOCAL,
        recurrenceId: null,
        occurrenceKey: null,
      }),
    );
    await pronto(db);
    expect(screen.getByTestId("total-balance").textContent).toContain("3.000");
    const resumo = () => {
      aba("Resumo");
      const texto = screen.getByRole("region", { name: "Resumo" }).textContent;
      aba("Início");
      return texto;
    };
    const antes = resumo();
    expect(antes).toContain("3.000");

    fireEvent.click(screen.getByRole("button", { name: /^Podemos gastar/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ajustar saldo" }));
    fireEvent.input(await screen.findByRole("textbox", { name: "Valor" }), {
      target: { value: "800000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText(/Seu saldo vai de/).textContent).toMatch(
      /R\$\s3\.000,00 para R\$\s8\.000,00/u,
    );
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Ajustar saldo" })).getByRole("button", {
        name: "Ajustar saldo",
      }),
    );

    await waitFor(() => expect(screen.getByTestId("total-balance").textContent).toContain("8.000"));
    expect(await db.balanceAdjustments.count()).toBe(1);
    expect(await db.transactions.count()).toBe(1);
    // Receitas, despesas e a barra do mês não se mexem: o ajuste não é lançamento.
    expect(resumo()).toBe(antes);
  });

  it("reserva apagada por fora volta para a lista em vez de um detalhe vazio", async () => {
    const stores = await pronto();
    let id = "";
    await act(async () => {
      ({ id } = await stores.reserves.create(
        {
          kind: "goal",
          name: "Viagem",
          icon: "gift",
          color: "rose",
          targetMinor: null,
          multiple: null,
          essentialOverrideMinor: null,
          deadline: null,
          recurringAmountMinor: null,
        },
        "2026-08-08",
      ));
    });
    abrirReservas();
    fireEvent.click(await screen.findByRole("button", { name: /Viagem/ }));
    expect(await screen.findByRole("heading", { name: "Viagem" })).toBeDefined();

    await act(() => stores.reserves.remove(id, "2026-08-08"));
    await waitFor(naLista);
  });

  async function comCaixinha() {
    const stores = await pronto();
    let id = "";
    await act(async () => {
      ({ id } = await stores.reserves.create(
        {
          kind: "goal",
          name: "Viagem",
          icon: "gift",
          color: "rose",
          targetMinor: null,
          multiple: null,
          essentialOverrideMinor: null,
          deadline: null,
          recurringAmountMinor: null,
        },
        "2026-08-08",
      ));
    });
    abrirReservas();
    return { stores, id };
  }

  it("Nova abre o formulário num sheet; criar fecha e fica na lista", async () => {
    const { stores } = await comCaixinha();
    fireEvent.click(await screen.findByRole("button", { name: "Nova caixinha" }));
    const sheet = await screen.findByRole("dialog", { name: "Nova caixinha" });
    fireEvent.input(within(sheet).getByRole("textbox", { name: "Nome" }), {
      target: { value: "Notebook" },
    });
    for (let i = 0; i < 4; i++) {
      fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    }
    fireEvent.click(within(sheet).getByRole("button", { name: "Criar caixinha" }));

    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Nome" })).toBeNull());
    expect(await screen.findByRole("button", { name: /Notebook/ })).toBeDefined();
    naLista();
    expect(
      Object.values(stores.session.state.value.reserves).some((r) => r.name === "Notebook"),
    ).toBe(true);
  });

  it("Editar no detalhe abre o sheet; salvar fecha e fica no detalhe", async () => {
    await comCaixinha();
    fireEvent.click(await screen.findByRole("button", { name: /Viagem/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Editar reserva" }));
    const sheet = await screen.findByRole("dialog", { name: "Editar caixinha" });
    fireEvent.input(within(sheet).getByRole("textbox", { name: "Nome" }), {
      target: { value: "Viagem longa" },
    });
    for (let i = 0; i < 4; i++) {
      fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    }
    fireEvent.click(within(sheet).getByRole("button", { name: "Salvar caixinha" }));

    expect(await screen.findByRole("heading", { name: "Viagem longa" })).toBeDefined();
    expect(screen.queryByRole("textbox", { name: "Nome" })).toBeNull();
  });

  it("excluir pelo sheet de edição volta para a lista", async () => {
    await comCaixinha();
    fireEvent.click(await screen.findByRole("button", { name: /Viagem/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Editar reserva" }));
    const sheet = await screen.findByRole("dialog", { name: "Editar caixinha" });
    vi.useFakeTimers();
    fireEvent.pointerDown(within(sheet).getByRole("button", { name: /Excluir Viagem/ }));
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();

    await waitFor(naLista);
    expect(screen.queryByRole("heading", { name: "Viagem" })).toBeNull();
  });
});

describe("migração de cartões no boot", () => {
  const GENERICO = LEGACY_CREDIT_METHOD_ID;
  const NUBANK = "01J9F3K2M7QX8YB4TVWZ0DCEA2";

  /** Aparelho de uma versão anterior: o genérico com gasto e um cartão já completo. */
  async function comGastoNoGenerico(): Promise<HomeFinanceDb> {
    const db = await cadastrado();
    const clock = seedClock();
    const cartao = (id: string, name: string, extra: object = {}) =>
      buildRow<PaymentMethod>(
        clock,
        { name, icon: "credit-card", color: "violet", kind: "credit", ...extra },
        id,
      );
    await db.paymentMethods.bulkPut([
      cartao(GENERICO, "Cartão de crédito"),
      cartao(NUBANK, "Nubank", { bank: "Nubank", closingDay: 5, dueDay: 12 }),
    ]);
    await db.transactions.put(
      buildRow<Transaction>(clock, {
        kind: "expense",
        description: "Mercado do mês",
        amountMinor: 12_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: GENERICO,
        cashbackMinor: null,
        occurredOn: "2026-08-02",
        userId: null,
        recurrenceId: null,
        occurrenceKey: null,
      }),
    );
    return db;
  }

  it("abre o ajuste de cartões sozinho e move os gastos para o cartão escolhido", async () => {
    const db = await comGastoNoGenerico();
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);

    const sheet = await screen.findByRole("dialog", { name: "Migrar cartões" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    fireEvent.click(within(sheet).getByRole("radio", { name: /^Nubank/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Mover 1 lançamento" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Migrar cartões" })).toBeNull(),
    );
    const [gasto] = await db.transactions.toArray();
    expect(gasto?.paymentMethodId).toBe(NUBANK);
    expect((await db.paymentMethods.get(GENERICO))?.mergedInto).toBe(NUBANK);
    // Fechar por ter migrado não é "Depois": a chave local não é gravada.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await readCardMigrationDeferral(db)).toBeNull();
    expect(stores.cards.deferred.value).toBe(false);
  });

  it("'Depois' fecha, grava só a chave local e não reabre na mesma sessão", async () => {
    const db = await comGastoNoGenerico();
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);

    const sheet = await screen.findByRole("dialog", { name: "Migrar cartões" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Depois" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Migrar cartões" })).toBeNull(),
    );
    expect((await db.transactions.toArray())[0]?.paymentMethodId).toBe(GENERICO);
    expect(await readCardMigrationDeferral(db)).not.toBeNull();
  });

  it("no próximo boot o aviso volta", async () => {
    const db = await comGastoNoGenerico();
    await deferCardMigration(db, "2026-08-07T10:00:00.000Z");
    render(<App {...buildStores(db)} today="2026-08-08" />);

    expect(await screen.findByRole("dialog", { name: "Migrar cartões" })).toBeDefined();
  });

  it("sem cartão por completar com gasto, nenhum aviso", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(screen.getByTestId("total-balance")).toBeDefined());

    expect(screen.queryByRole("dialog", { name: "Migrar cartões" })).toBeNull();
  });

  it("sem cartão, Faturas aberta pela Ajuda diz que não há nenhum", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(screen.getByTestId("total-balance")).toBeDefined());

    irParaCadastro(/^Ajuda/);
    fireEvent.click(await screen.findByRole("button", { name: /Onde vejo a fatura do cartão/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Faturas" }));

    expect(await screen.findByRole("heading", { name: "Faturas" })).toBeDefined();
    expect(screen.getByText("Nenhum cartão cadastrado")).toBeDefined();
  });
});

describe("conta comercial", () => {
  /** Aparelho cadastrado que já tem a conta comercial (veio do sync ou foi criada antes). */
  async function comContaComercial(): Promise<HomeFinanceDb> {
    const db = await cadastrado();
    await db.books.put(
      buildRow<BookAccount>(
        seedClock(),
        { kind: "business", name: "Padaria do Zé", color: "amber", icon: "store" },
        BUSINESS_BOOK_ID,
        "business",
      ),
    );
    return db;
  }

  // O chip só abre o sheet "Trocar de conta"; quem troca é a linha escolhida nele.
  const chip = () => screen.getByRole("button", { name: /Pessoal, trocar de conta/i });
  const chipComercial = () => screen.getByRole("button", { name: /Comercial, trocar de conta/i });
  const abrirSheet = async (abrir: () => HTMLElement) => {
    fireEvent.click(abrir());
    return await screen.findByRole("dialog", { name: "Trocar de conta" });
  };
  const paraComercial = async () => {
    const sheet = await abrirSheet(chip);
    fireEvent.click(within(sheet).getByRole("button", { name: /Comercial/ }));
  };
  const criarComercial = async () => {
    const sheet = await abrirSheet(chip);
    fireEvent.click(within(sheet).getByRole("button", { name: /Criar conta comercial/ }));
  };
  const paraPessoal = async () => {
    const sheet = await abrirSheet(chipComercial);
    fireEvent.click(within(sheet).getByRole("button", { name: /Casa/ }));
  };

  async function esperarHome() {
    await waitFor(() => expect(screen.getByTestId("total-balance")).toBeDefined());
  }

  it("na conta pessoal o chip é a casa, depois do avatar, e não há filete", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await esperarHome();

    const botao = chip();
    expect(within(botao).getByTestId("icon-house")).toBeDefined();
    expect(botao.textContent).toBe("Casa");
    expect(screen.queryByTestId("business-accent")).toBeNull();
    expect(screen.queryByText("Disponível")).toBeNull();
  });

  it("sem conta comercial, tocar na loja abre o assistente em vez de trocar", async () => {
    const stores = buildStores(await cadastrado());
    render(<App {...stores} today="2026-08-08" />);
    await esperarHome();

    await criarComercial();

    expect(await screen.findByRole("dialog", { name: "Criar conta comercial" })).toBeDefined();
    expect(stores.session.activeBook.value).toBe("personal");
  });

  it("o assistente cria a conta, as categorias e as formas, e já abre na comercial", async () => {
    const db = await cadastrado();
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);
    await esperarHome();

    await criarComercial();
    const sheet = await screen.findByRole("dialog", { name: "Criar conta comercial" });
    fireEvent.input(within(sheet).getByLabelText("Nome do negócio"), {
      target: { value: "Padaria do Zé" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    fireEvent.click(within(sheet).getByRole("radio", { name: "Violeta" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Continuar" }));
    expect(within(sheet).getByTestId("business-preview-name").textContent).toBe("Padaria do Zé");
    fireEvent.click(within(sheet).getByRole("button", { name: "Criar conta comercial" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Criar conta comercial" })).toBeNull(),
    );
    // Cabeçalho da comercial: nome do negócio na etiqueta, "Disponível" e filete.
    expect(await screen.findByText("Disponível")).toBeDefined();
    expect(screen.queryByText("Podemos gastar")).toBeNull();
    expect(chipComercial().textContent).toContain("Padaria do Zé");
    expect(within(chipComercial()).getByTestId("icon-store")).toBeDefined();
    expect(screen.getByTestId("business-accent").getAttribute("style")).toContain(
      "--color-tag-violet",
    );

    expect(await db.books.count()).toBe(1);
    expect((await db.categories.toArray()).every((c) => c.book === "business")).toBe(true);
    expect(await db.categories.count()).toBe(10);
    expect(await db.paymentMethods.count()).toBe(5);
    expect((await db.meta.get(ACTIVE_BOOK_KEY))?.value).toBe("business");
  });

  it("com a conta já criada, o sheet troca e não abre o assistente", async () => {
    const stores = buildStores(await comContaComercial());
    render(<App {...stores} today="2026-08-08" />);
    await esperarHome();

    await paraComercial();

    await waitFor(() => expect(stores.session.activeBook.value).toBe("business"));
    expect(screen.queryByRole("dialog", { name: "Criar conta comercial" })).toBeNull();
    expect(chipComercial().textContent).toContain("Padaria do Zé");

    await paraPessoal();
    await waitFor(() => expect(stores.session.activeBook.value).toBe("personal"));
    expect(screen.queryByTestId("business-accent")).toBeNull();
    expect(chip()).toBeDefined();
    expect(screen.getByText("Podemos gastar")).toBeDefined();
  });

  it("Ajustes com conta comercial mostra a etiqueta da conta e a contagem das duas contas", async () => {
    const db = await comContaComercial();
    const clock = seedClock();
    const base = {
      amountMinor: 1_500,
      occurredOn: "2026-08-05",
      categoryId: null,
      paymentMethodId: null,
      userId: PERFIL_LOCAL,
      recurrenceId: null,
    };
    await db.transactions.bulkPut([
      buildRow<Transaction>(clock, { ...base, kind: "expense", description: "Padaria" } as never),
      buildRow<Transaction>(
        clock,
        { ...base, kind: "income", description: "Venda do balcão" } as never,
        undefined,
        "business",
      ),
    ]);
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await esperarHome();
    await paraComercial();
    await waitFor(() => expect(chipComercial()).toBeDefined());

    abrirAjustes();
    const regiao = screen.getByRole("region", { name: "Configurações" });
    const conta = within(regiao).getByRole("button", { name: /^Conta: Padaria do Zé/ });
    expect(conta.textContent).toContain("Comercial");
    // A conta ativa tem 1 lançamento; o aparelho, 2: o escopo vem dito.
    fireEvent.click(within(regiao).getByRole("button", { name: /^Backup e dados/ }));
    expect(within(regiao).getByText(/2 lançamentos nas duas contas/)).toBeDefined();
  });

  it("Ajustes sem conta comercial oferece criar uma e não fala em duas contas", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await esperarHome();

    abrirAjustes();
    const regiao = screen.getByRole("region", { name: "Configurações" });
    const conta = within(regiao).getByRole("button", { name: /^Conta: Casa/ });
    expect(conta.textContent).toContain("Trocar ou criar conta do negócio");
    fireEvent.click(within(regiao).getByRole("button", { name: /^Backup e dados/ }));
    expect(within(regiao).queryByText(/nas duas contas/)).toBeNull();
  });

  it("os lançamentos de cada conta não aparecem na outra", async () => {
    const db = await comContaComercial();
    const clock = seedClock();
    const base = {
      amountMinor: 1_500,
      occurredOn: "2026-08-05",
      categoryId: null,
      paymentMethodId: null,
      userId: PERFIL_LOCAL,
      recurrenceId: null,
    };
    await db.transactions.bulkPut([
      buildRow<Transaction>(clock, {
        ...base,
        kind: "expense",
        description: "Padaria pessoal",
      } as never),
      buildRow<Transaction>(
        clock,
        { ...base, kind: "income", description: "Venda do balcão" } as never,
        undefined,
        "business",
      ),
    ]);
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await esperarHome();
    expect(nosUltimos().getByText("Padaria pessoal")).toBeDefined();
    expect(screen.queryByText("Venda do balcão")).toBeNull();

    await paraComercial();
    await waitFor(() => expect(nosUltimos().getByText("Venda do balcão")).toBeDefined());
    expect(screen.queryByText("Padaria pessoal")).toBeNull();
  });

  it("no Extrato e em Planejar, a troca de conta não deixa nada da outra na tela", async () => {
    const db = await comContaComercial();
    const clock = seedClock();
    const base = {
      kind: "expense",
      amountMinor: 1_500,
      categoryId: null,
      paymentMethodId: null,
      userId: PERFIL_LOCAL,
      recurrenceId: null,
    };
    await db.transactions.bulkPut([
      buildRow<Transaction>(clock, {
        ...base,
        description: "Escola",
        occurredOn: "2026-08-20",
      } as never),
      buildRow<Transaction>(
        clock,
        { ...base, description: "Farinha", occurredOn: "2026-08-21" } as never,
        undefined,
        "business",
      ),
    ]);
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);
    await esperarHome();

    // Cada desenho da tela, e não só o último: um quadro com o dado errado já é visto.
    const vistos: string[] = [];
    const observer = new MutationObserver(() => {
      vistos.push(document.querySelector("main")?.textContent ?? "");
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    const trocar = async (book: "personal" | "business") => {
      // As mudanças do toque anterior ainda estão na fila do observador.
      await act(async () => {});
      vistos.length = 0;
      await act(async () => {
        await stores.session.setActiveBook(book);
      });
    };

    aba("Extrato");
    fireEvent.input(screen.getByLabelText("Buscar lançamento"), { target: { value: "Escola" } });
    expect(screen.getByText("Escola")).toBeDefined();
    await trocar("business");
    expect(screen.getByText("Farinha")).toBeDefined();
    expect(screen.getByLabelText("Buscar lançamento")).toHaveProperty("value", "");
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.filter((texto) => texto.includes("Escola"))).toEqual([]);

    aba("Planejar");
    expect(screen.getByText("Farinha")).toBeDefined();
    await trocar("personal");
    expect(screen.getByText("Escola")).toBeDefined();
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.filter((texto) => texto.includes("Farinha"))).toEqual([]);
    observer.disconnect();
  });

  it("trocar de conta nos Ajustes fica nos Ajustes, e a volta segue para o Início", async () => {
    const stores = buildStores(await comContaComercial());
    render(<App {...stores} today="2026-08-08" />);
    await esperarHome();
    abrirAjustes();
    fireEvent.click(screen.getByRole("button", { name: /^Conta: Casa/ }));
    const sheet = await screen.findByRole("dialog", { name: "Trocar de conta" });
    fireEvent.click(within(sheet).getByRole("button", { name: /Comercial/ }));

    expect(await screen.findByRole("button", { name: /^Conta: Padaria do Zé/ })).toBeDefined();
    voltar();
    expect(chipComercial()).toBeDefined();
  });

  it("lembra a conta ao reabrir o app", async () => {
    const db = await comContaComercial();
    const first = buildStores(db);
    const { unmount } = render(<App {...first} today="2026-08-08" />);
    await esperarHome();
    await paraComercial();
    await waitFor(() => expect(first.session.activeBook.value).toBe("business"));
    unmount();

    render(<App {...buildStores(db)} today="2026-08-08" />);
    await esperarHome();
    expect(chipComercial().textContent).toContain("Padaria do Zé");
  });

  it("conta ativa comercial sem linha viva volta para a pessoal sozinha", async () => {
    const db = await cadastrado();
    await db.meta.put({ key: ACTIVE_BOOK_KEY, value: "business" });
    const stores = buildStores(db);
    render(<App {...stores} today="2026-08-08" />);

    await waitFor(() => expect(stores.session.activeBook.value).toBe("personal"));
    expect(await screen.findByRole("button", { name: /Pessoal, trocar de conta/i })).toBeDefined();
    expect((await db.meta.get(ACTIVE_BOOK_KEY))?.value).toBe("personal");
    expect(screen.queryByTestId("business-accent")).toBeNull();
  });
});

describe("painel comercial", () => {
  async function comercialAtiva(): Promise<HomeFinanceDb> {
    const db = await cadastrado();
    await db.books.put(
      buildRow<BookAccount>(
        seedClock(),
        { kind: "business", name: "Padaria do Zé", color: "amber", icon: "store" },
        BUSINESS_BOOK_ID,
        "business",
      ),
    );
    await db.meta.put({ key: ACTIVE_BOOK_KEY, value: "business" });
    return db;
  }

  const abasNaBarra = () =>
    naBarra()
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? b.textContent);
  const ABAS = ["Início", "Extrato", "Lançar", "Planejar", "Resumo"];
  const abrirNegocio = () => {
    aba("Resumo");
    fireEvent.click(screen.getByRole("button", { name: "Ver bens e dívidas" }));
  };
  const proxima = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  const digitar = (rotulo: string, valor: string) =>
    fireEvent.input(screen.getByLabelText(rotulo), { target: { value: valor } });
  const texto = (node: HTMLElement) => (node.textContent ?? "").replace(/\u00a0/g, " ");

  async function abrirComercial() {
    const stores = buildStores(await comercialAtiva());
    render(<App {...stores} today="2026-11-11" />);
    await screen.findByText("Disponível");
    return stores;
  }

  it("na conta pessoal o Resumo não tem o bloco Negócio nem o caminho para ele", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-11-11" />);
    await waitFor(() => expect(screen.getByTestId("total-balance")).toBeDefined());

    expect(abasNaBarra()).toEqual(ABAS);
    expect(naBarra().queryByRole("button", { name: "Negócio" })).toBeNull();

    aba("Resumo");
    expect(screen.queryByRole("heading", { level: 2, name: "Negócio" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver bens e dívidas" })).toBeNull();
  });

  it("na comercial a barra é a mesma, e o Negócio abre pelo Resumo e volta para ele", async () => {
    await abrirComercial();

    expect(abasNaBarra()).toEqual(ABAS);
    abrirNegocio();
    expect(screen.getByRole("heading", { level: 1, name: "Negócio" })).toBeDefined();
    expect(abaAtual()).toBe("Resumo");
    expect(screen.getByText(/Nenhum bem ainda/)).toBeDefined();
    expect(screen.getByText(/Nenhuma dívida cadastrada/)).toBeDefined();

    voltar();
    expect(screen.getByRole("heading", { level: 1, name: "Resumo" })).toBeDefined();
  });

  it("a volta do Negócio mantém o mês escolhido no Resumo; reabrir a aba traz o atual", async () => {
    await abrirComercial();
    aba("Resumo");
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getAllByText(/^Outubro/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Ver bens e dívidas" }));
    voltar();
    expect(screen.getAllByText(/^Outubro/).length).toBeGreaterThan(0);

    aba("Extrato");
    aba("Resumo");
    expect(screen.queryByText(/^Outubro/)).toBeNull();
  });

  it("o aviso de limite do Resumo abre Limites no mesmo mês; pela barra, no atual", async () => {
    const db = await cadastrado();
    const categoryId = "01JC0000000000000000000CAT";
    await db.categories.put(
      buildRow<Category>(
        seedClock(),
        { name: "Mercado", kind: "expense", color: "teal", icon: "tag" },
        categoryId,
      ),
    );
    await db.budgets.put(
      buildRow<Budget>(
        seedClock(),
        { categoryId, limitMinor: 1_000 },
        "01JC0000000000000000000BUD",
      ),
    );
    await db.transactions.put(
      buildRow<Transaction>(
        seedClock(),
        {
          kind: "expense",
          description: "Compra",
          amountMinor: 5_000,
          currency: "BRL",
          categoryId,
          paymentMethodId: null,
          cashbackMinor: null,
          occurredOn: "2026-10-05",
          userId: null,
          recurrenceId: null,
          occurrenceKey: null,
        },
        "01JC0000000000000000000GAS",
      ),
    );
    render(<App {...buildStores(db)} today="2026-11-11" />);
    await waitFor(() => expect(lancar()).toBeDefined());
    aba("Resumo");
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    fireEvent.click(screen.getByTestId("over-budget-notice"));
    expect(screen.getByRole("radio", { name: "Limites" })).toHaveProperty("checked", true);
    expect(screen.getAllByText(/^Outubro/).length).toBeGreaterThan(0);

    aba("Extrato");
    aba("Planejar");
    expect(screen.getByRole("radio", { name: "Limites" })).toHaveProperty("checked", true);
    expect(screen.queryByText(/^Outubro/)).toBeNull();
  });

  it("cadastra um bem pelo sheet, que aparece na lista e no bloco Negócio do Resumo", async () => {
    const stores = await abrirComercial();
    abrirNegocio();

    fireEvent.click(screen.getByRole("button", { name: "Novo bem" }));
    const sheet = await screen.findByRole("dialog", { name: "Novo bem" });
    digitar("Nome do bem", "Forno industrial");
    proxima();
    fireEvent.click(within(sheet).getByRole("radio", { name: "Equipamento" }));
    digitar("Valor atual", "450000");
    proxima();
    fireEvent.click(within(sheet).getByRole("button", { name: "Salvar bem" }));

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Novo bem" })).toBeNull());
    expect(screen.getByRole("button", { name: /Forno industrial/ })).toBeDefined();
    const rows = Object.values(stores.session.fullState.value.assets);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "equipment", valueMinor: 450_000, book: "business" });

    aba("Resumo");
    expect(texto(screen.getByTestId("business-equipment"))).toBe("R$ 4.500,00");
    expect(texto(screen.getByTestId("business-capital"))).toBe("R$ 4.500,00");
    // Patrimônio não é receita nem despesa.
    expect(texto(screen.getByTestId("business-income"))).toBe("R$ 0,00");
    expect(texto(screen.getByTestId("business-expense"))).toBe("R$ 0,00");
  });

  it("cadastra, edita o saldo e exclui uma dívida", async () => {
    const stores = await abrirComercial();
    abrirNegocio();

    fireEvent.click(screen.getByRole("button", { name: "Nova dívida" }));
    let sheet = await screen.findByRole("dialog", { name: "Nova dívida" });
    digitar("Nome da dívida", "Financiamento");
    digitar("Com quem", "Banco");
    proxima();
    digitar("Valor original", "900000");
    digitar("Saldo atual", "700000");
    proxima();
    fireEvent.click(within(sheet).getByRole("button", { name: "Salvar dívida" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nova dívida" })).toBeNull());
    expect(texto(screen.getByTestId("business-debt-total"))).toMatch(/^R\$ 7.000,00/);

    // Edição reaproveita o sheet: saldo menor atualiza o total.
    fireEvent.click(screen.getByRole("button", { name: /Financiamento/ }));
    sheet = await screen.findByRole("dialog", { name: "Editar dívida" });
    proxima();
    digitar("Saldo atual", "500000");
    proxima();
    fireEvent.click(within(sheet).getByRole("button", { name: "Salvar dívida" }));
    await waitFor(() =>
      expect(texto(screen.getByTestId("business-debt-total"))).toMatch(/^R\$ 5.000,00/),
    );

    // Excluir exige segurar.
    fireEvent.click(screen.getByRole("button", { name: /Financiamento/ }));
    await screen.findByRole("dialog", { name: "Editar dívida" });
    vi.useFakeTimers();
    fireEvent.pointerDown(screen.getByRole("button", { name: /excluir dívida/i }));
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    vi.useRealTimers();
    await waitFor(() =>
      expect(texto(screen.getByTestId("business-debt-total"))).toMatch(/^R\$ 0,00/),
    );
    expect(Object.values(stores.session.fullState.value.debts)[0]?.deletedAt).not.toBeNull();
  });

  it("trocar pela etiqueta da tela Negócio cai no Início, sem passar por tela em branco", async () => {
    await abrirComercial();
    abrirNegocio();
    const vazias: string[] = [];
    const observer = new MutationObserver(() => {
      if (document.querySelector("main h1") === null) vazias.push(document.body.innerHTML);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    fireEvent.click(screen.getByRole("button", { name: /Comercial, trocar de conta/i }));
    const sheet = await screen.findByRole("dialog", { name: "Trocar de conta" });
    fireEvent.click(within(sheet).getByRole("button", { name: /Casa/ }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1, name: "Início" })).toBeDefined(),
    );
    observer.disconnect();
    expect(vazias).toEqual([]);
    expect(abaAtual()).toBe("Início");
    // O caminho também esqueceu o Negócio: dos Ajustes se volta ao Início.
    abrirAjustes();
    voltar();
    expect(abaAtual()).toBe("Início");
  });

  it("voltar para a pessoal com o Negócio aberto cai no Início e tira o bloco; ao voltar para a comercial tudo reaparece", async () => {
    const stores = await abrirComercial();
    abrirNegocio();
    fireEvent.click(screen.getByRole("button", { name: "Novo bem" }));
    await screen.findByRole("dialog", { name: "Novo bem" });
    digitar("Nome do bem", "CDB");
    proxima();
    fireEvent.click(screen.getByRole("radio", { name: "Investimento" }));
    digitar("Valor atual", "100000");
    proxima();
    fireEvent.click(screen.getByRole("button", { name: "Salvar bem" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Novo bem" })).toBeNull());

    // Estando na tela Negócio, a conta ativa volta para a pessoal por baixo (reparo, sync):
    // a tela cai na Início, em vez de ficar em branco.
    await act(async () => {
      await stores.session.setActiveBook("personal");
    });
    expect(screen.getByRole("heading", { level: 1, name: "Início" })).toBeDefined();
    expect(screen.getByText("Podemos gastar")).toBeDefined();
    expect(naBarra().getByRole("button", { name: "Início" }).getAttribute("aria-current")).toBe(
      "page",
    );
    aba("Resumo");
    expect(screen.queryByRole("heading", { level: 2, name: "Negócio" })).toBeNull();

    await act(async () => {
      await stores.session.setActiveBook("business");
    });
    expect(screen.getByRole("button", { name: "Ver bens e dívidas" })).toBeDefined();
    expect(texto(screen.getByTestId("business-capital"))).toBe("R$ 1.000,00");
  });
});

describe("App · erro ao desenhar uma tela", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Lançamento com data que não é texto: o que um backup ou sync estragado traria. */
  async function comLinhaEstragada(): Promise<HomeFinanceDb> {
    const db = await cadastrado();
    await db.transactions.put(
      buildRow<Transaction>(
        seedClock(),
        {
          kind: "expense",
          description: "Luz",
          amountMinor: 10_000,
          currency: "BRL",
          categoryId: null,
          paymentMethodId: null,
          cashbackMinor: null,
          occurredOn: 20260805 as unknown as string,
          userId: null,
          recurrenceId: null,
          occurrenceKey: null,
        },
        "01JC000000000000000000LUZ1",
      ),
    );
    return db;
  }

  it("mostra a mensagem no lugar da tela, mantém as abas e a outra aba abre", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<App {...buildStores(await comLinhaEstragada())} today="2026-08-08" />);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Não deu para mostrar esta tela" })).toBeDefined(),
    );
    expect(screen.getByRole("button", { name: "Exportar uma cópia" })).toBeDefined();
    // Lançar mora na barra, fora da tela quebrada: segue funcionando.
    await abrirModal();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByLabelText("Descrição")).toBeNull());
    // A tela quebrada levou o próprio h1 junto: o da mensagem é o único da página.
    expect(document.querySelectorAll("h1")).toHaveLength(1);

    aba("Planejar");

    await waitFor(() => expect(screen.queryByText("Não deu para mostrar esta tela")).toBeNull());
    expect(screen.getByRole("heading", { name: "Próximos 30 dias" })).toBeDefined();
  });

  it("um segmento de Planejar quebrado não tranca os outros dois", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = await cadastrado();
    const reserveId = "01JC0000000000000000RESERV";
    await db.reserves.put(
      buildRow<Reserve>(
        seedClock(),
        {
          kind: "goal",
          name: "Viagem",
          icon: "plane",
          color: "teal",
          targetMinor: null,
          multiple: null,
          essentialCategoryIds: null,
          essentialOverrideMinor: null,
          deadline: null,
          recurring: null,
        },
        reserveId,
      ),
    );
    await db.reserveMovements.put(
      buildRow<ReserveMovement>(
        seedClock(),
        {
          reserveId,
          amountMinor: 1000,
          occurredOn: null as unknown as string,
          userId: null,
          description: null,
          reason: null,
          recurring: false,
        },
        "01JC0000000000000000MVMNT1",
      ),
    );
    render(<App {...buildStores(db)} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    aba("Planejar");
    fireEvent.click(screen.getByRole("radio", { name: "Reservas" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Não deu para mostrar esta tela" }),
    ).toBeDefined();
    expect(document.querySelectorAll("h1")).toHaveLength(1);

    fireEvent.click(screen.getByRole("radio", { name: "Limites" }));
    await waitFor(() => expect(screen.queryByText("Não deu para mostrar esta tela")).toBeNull());
    fireEvent.click(screen.getByRole("radio", { name: "Contas" }));
    expect(screen.getByRole("heading", { name: "Próximos 30 dias" })).toBeDefined();
  });

  it("com a tela de erro no ar some a faixa da sessão; ao sair, ela volta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const stores = buildStores(await comLinhaEstragada());
    render(<App {...stores} today="2026-08-08" />);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Não deu para mostrar esta tela" })).toBeDefined(),
    );
    act(() => {
      stores.session.error.value = "e.slice is not a function";
    });

    // A faixa repetiria o que "Detalhes do erro" já guarda.
    expect(screen.queryByText("e.slice is not a function")).toBeNull();

    aba("Planejar");

    await waitFor(() => expect(screen.queryByText("Não deu para mostrar esta tela")).toBeNull());
    // Texto em português na faixa; o cru só dentro de "Detalhes do erro".
    expect(screen.getByRole("alert").textContent).toMatch(/Algo deu errado/);
    const details = screen.getByText("Detalhes do erro").closest("details");
    expect(details?.textContent).toContain("e.slice is not a function");
    expect(screen.getByRole("alert").querySelector("p")?.textContent).not.toContain("slice");
  });

  it("o botão Abrir … da Ajuda leva à sub-tela, que volta para a Ajuda, e Reservas abre em Planejar", async () => {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());

    abrirAjustes();
    fireEvent.click(await screen.findByRole("button", { name: /^Ajuda/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Posso criar e editar categorias/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Categorias" }));

    // Saiu da Ajuda e está na lista de categorias (a Ajuda não tem o botão de nova).
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Abrir Categorias" })).toBeNull(),
    );
    expect(screen.getByRole("heading", { name: "Categorias" })).toBeDefined();

    // A volta reabre o artigo, e sair dele devolve o foco à pergunta de onde se saiu.
    voltar();
    expect(await screen.findByRole("button", { name: "Abrir Categorias" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Voltar para a Ajuda" }));
    const pergunta = await screen.findByRole("button", { name: /Posso criar e editar categorias/ });
    await waitFor(() => expect(document.activeElement).toBe(pergunta));
    fireEvent.click(
      await screen.findByRole("button", { name: /Qual a diferença entre reserva de emergência/ }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Reservas" }));

    await waitFor(() => expect(abaAtual()).toBe("Planejar"));
    expect(screen.getByRole("radio", { name: "Reservas" })).toHaveProperty("checked", true);
  });

  it("erro fora do limite da tela cai no limite da raiz: sem tentar de novo, só recarregar e exportar", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const stores = buildStores(await cadastrado());
    // `update.ready` é lido no desenho do App, fora do limite da tela.
    const update = {
      ...stores.update,
      ready: {
        get value(): boolean {
          throw new Error("estado inesperado");
        },
      },
    } as unknown as typeof stores.update;
    const reload = vi.fn();
    const onExport = vi.fn(async () => {});
    render(
      <App {...stores} update={update} reload={reload} onExport={onExport} today="2026-08-08" />,
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Algo deu errado" })).toBeDefined(),
    );
    // Remontar o App rodaria o boot de novo, talvez em paralelo com o primeiro.
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Recarregar" }));
    expect(reload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Exportar uma cópia" }));
    await waitFor(() => expect(onExport).toHaveBeenCalledTimes(1));
  });
});

describe("voltar do sistema", () => {
  const original = Object.getOwnPropertyDescriptor(window, "history");
  let history = createFakeHistory();

  beforeEach(() => {
    history = createFakeHistory();
    history.onPop((state) => window.dispatchEvent(new PopStateEvent("popstate", { state })));
    Object.defineProperty(window, "history", { value: history, configurable: true });
  });
  afterEach(() => {
    if (original) Object.defineProperty(window, "history", original);
    else Reflect.deleteProperty(window, "history");
  });

  /** Entrega o que estiver a caminho, até nada mais mudar. */
  const assentar = () =>
    act(async () => {
      for (let i = 0; i < 6; i += 1) {
        await new Promise((resolve) => setTimeout(resolve));
        history.deliver();
      }
    });
  async function voltarDoSistema() {
    await assentar();
    history.go(-1);
    await assentar();
  }
  const sheetAberto = () => document.querySelector("dialog[open]")?.getAttribute("aria-label");
  const regiao = (name: string) => screen.queryByRole("region", { name });

  async function abrirApp() {
    render(<App {...buildStores(await cadastrado())} today="2026-08-08" />);
    await waitFor(() => expect(lancar()).toBeDefined());
  }

  it("sheet, artigo, sub-tela, aba e saída: um passo por vez, sem sobra", async () => {
    await abrirApp();
    aba("Planejar");
    fireEvent.click(screen.getByRole("button", { name: /^Cadastrar cartão/ }));
    expect(regiao("Formas de pagamento")).not.toBeNull();
    await abrirModal();
    await assentar();
    expect(history.level()).toBe(4);

    await voltarDoSistema();
    expect(sheetAberto()).toBeUndefined();
    expect(regiao("Formas de pagamento")).not.toBeNull();
    await voltarDoSistema();
    expect(abaAtual()).toBe("Planejar");
    await voltarDoSistema();
    expect(abaAtual()).toBe("Início");
    expect(history.level()).toBe(1);
    await voltarDoSistema();
    expect(history.left()).toBe(true);
  });

  it("artigo da Ajuda volta para a lista, também depois de um Abrir …", async () => {
    await abrirApp();
    irParaCadastro(/^Ajuda/);
    fireEvent.click(await screen.findByRole("button", { name: /Posso criar e editar categorias/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Abrir Categorias" }));
    await assentar();
    expect(history.level()).toBe(5);

    await voltarDoSistema();
    expect(screen.getByRole("button", { name: "Abrir Categorias" })).toBeDefined();
    await voltarDoSistema();
    const pergunta = screen.getByRole("button", { name: /Posso criar e editar categorias/ });
    await waitFor(() => expect(document.activeElement).toBe(pergunta));
    await voltarDoSistema();
    expect(regiao("Configurações")).not.toBeNull();
    await voltarDoSistema();
    expect(abaAtual()).toBe("Início");
    expect(history.level()).toBe(1);
  });

  it("sheet de dentro da página fecha, e trocar um sheet por outro não gasta voltar", async () => {
    await abrirApp();
    abrirAjustes();
    fireEvent.click(screen.getByRole("button", { name: /^Backup e dados/ }));
    await assentar();
    const empilhar = vi.spyOn(history, "pushState");
    const andar = vi.spyOn(history, "go");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Exportar/ }));
    await waitFor(() => expect(sheetAberto()).toBe("Exportar uma cópia"));
    await assentar();
    expect(empilhar).not.toHaveBeenCalled();
    expect(andar).not.toHaveBeenCalled();

    await voltarDoSistema();
    expect(sheetAberto()).toBeUndefined();
    expect(regiao("Configurações")).not.toBeNull();
    expect(history.level()).toBe(2);
  });

  it("dois voltares antes de a tela redesenhar fecham o sheet e saem da sub-tela", async () => {
    await abrirApp();
    abrirAjustes();
    await abrirModal();
    await assentar();
    await act(async () => {
      history.go(-1);
      history.go(-1);
      history.deliver();
      history.deliver();
    });
    await assentar();
    expect(sheetAberto()).toBeUndefined();
    expect(abaAtual()).toBe("Início");
    expect(history.level()).toBe(1);
  });

  it("fechar pelo X, pelo Esc e pela barra acerta a conta", async () => {
    await abrirApp();
    irParaCadastro(/^Categorias/);
    await abrirModal();
    await assentar();
    expect(history.level()).toBe(4);
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await assentar();
    expect(history.level()).toBe(3);

    await abrirModal();
    await assentar();
    // Como o Esc e o gesto do Chrome no `<dialog>`: fecha sem passar pelo histórico.
    act(() => (document.querySelector("dialog[open]") as HTMLDialogElement).close());
    await assentar();
    expect(history.level()).toBe(3);

    aba("Início");
    await assentar();
    expect(history.level()).toBe(1);
  });

  it("link da Ajuda com o app aberto abre o artigo, e os voltares desfazem até a tela de antes", async () => {
    await abrirApp();
    aba("Extrato");
    await assentar();
    history.navigate();
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
      history.replaceState(null);
      pendingHelp.value = "start-categories";
      window.dispatchEvent(new Event("hashchange"));
    });
    await waitFor(() => expect(pendingHelp.value).toBeNull());
    await assentar();
    expect(screen.getByRole("article")).toBeDefined();
    expect(history.level()).toBe(4);
    await voltarDoSistema();
    expect(regiao("Ajuda")).not.toBeNull();
    await voltarDoSistema();
    expect(abaAtual()).toBe("Extrato");
    expect(history.level()).toBe(2);
  });

  it("devolve a rolagem e a direção do botão Voltar; já animado pelo navegador, não anima", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(((o: ScrollToOptions) => {
      window.scrollY = o.top ?? 0;
    }) as typeof window.scrollTo);
    try {
      await abrirApp();
      const entrada = () =>
        regiao("Configurações")?.closest(".hf-screen")?.getAttribute("data-dir");
      const abrirCategorias = () => {
        window.scrollY = 300;
        fireEvent.click(screen.getByRole("button", { name: /^Categorias/ }));
        expect(window.scrollY).toBe(0);
      };
      abrirAjustes();
      expect(history.scrollRestoration).toBe("manual");
      abrirCategorias();
      await voltarDoSistema();
      expect(window.scrollY).toBe(300);
      expect(entrada()).toBe("back");

      abrirCategorias();
      await assentar();
      const animado = new PopStateEvent("popstate", { state: { hfDepth: 1 } });
      Object.defineProperty(animado, "hasUAVisualTransition", { value: true });
      act(() => {
        window.dispatchEvent(animado);
      });
      expect(window.scrollY).toBe(300);
      expect(entrada()).toBeNull();
    } finally {
      scrollTo.mockRestore();
      window.scrollY = 0;
    }
  });

  it("no primeiro uso não empilha nada", async () => {
    render(<App {...buildStores(novoBanco())} today="2026-08-08" />);
    await waitFor(() => expect(screen.getByLabelText(/seu nome/i)).toBeDefined());
    await assentar();
    expect(history.level()).toBe(1);
    expect(history.entries()).toHaveLength(1);
  });
});
