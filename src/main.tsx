import "./styles/app.css";
import { render } from "preact";
import { App } from "./app";
import { HomeFinanceDb } from "./data/db";
import { cryptoRandomChunk } from "./domain/ids/ulid";
import { createAssetsStore } from "./features/assets/store";
import { createBooksStore } from "./features/books/store";
import { createBudgetsStore } from "./features/budgets/store";
import { createCardsStore } from "./features/cards/store";
import { createDebtsStore } from "./features/debts/store";
import { consumeHelpLink, pendingHelp } from "./features/help/deep-link";
import { createReadPdf } from "./features/import/read-pdf";
import { createImportStore } from "./features/import/store";
import { createOnboardingStore } from "./features/onboarding/store";
import { initPrivacy } from "./features/privacy/privacy";
import { processAvatar } from "./features/profile/avatar";
import { browserAvatarDeps } from "./features/profile/avatar-canvas";
import { createProfileStore } from "./features/profile/store";
import { createRecurrenceStore } from "./features/recurrence/store";
import { createRegistryStore } from "./features/registry/store";
import { createReservesStore } from "./features/reserves/store";
import { createSession, ignoreHandled } from "./features/session/session";
import { type ResetDeps, resetDevice } from "./features/settings/reset";
import { readUsage } from "./features/settings/storage-usage";
import { consumeHubDeepLink } from "./features/sync/deep-link";
import { guessDeviceName } from "./features/sync/device-name";
import { createSyncStore } from "./features/sync/store";
import { initTheme, type ThemeStorage } from "./features/theme/theme";
import { createTransactionsStore } from "./features/transactions/store";
import { createUpdateStore, type SwContainer } from "./features/update/store";

/** Referência estável: a página refaz a leitura só quando a contagem muda. */
const estimateUsage = () => readUsage(navigator.storage);

/** Data local em 'YYYY-MM-DD'. `toISOString` daria UTC e erraria o dia à noite. */
function todayISO(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Só referenciar `localStorage` já lança em contexto sandbox — antes de
 * qualquer leitura. Sem isto o app inteiro morre por causa da preferência de
 * tema, que é a coisa menos importante da tela.
 */
function safeStorage(): ThemeStorage {
  try {
    const ls = window.localStorage;
    return {
      getItem: (key) => ls.getItem(key),
      setItem: (key, value) => {
        ls.setItem(key, value);
      },
    };
  } catch {
    const memoria = new Map<string, string>();
    return {
      getItem: (key) => memoria.get(key) ?? null,
      setItem: (key, value) => {
        memoria.set(key, value);
      },
    };
  }
}

const root = document.getElementById("app");
if (!root) {
  throw new Error("Elemento #app nao encontrado em index.html");
}

// O banco sai da expressão para o reset poder apagá-lo. Uma segunda instância
// apontando para o mesmo nome apagaria o banco certo, mas deixaria esta aberta e
// o `delete` ficaria bloqueado até o usuário fechar a aba.
const db = new HomeFinanceDb();

// Uma sessão por aparelho: relógio HLC, estado em memória e porta de escrita
// moram nela, e todas as stores de domínio a compartilham. Um relógio por store
// entrelaçaria os HLCs, e um estado por store divergiria.
const session = createSession({
  db,
  now: () => Date.now(),
  randomChunk: cryptoRandomChunk,
});

const store = createTransactionsStore(session);
const registry = createRegistryStore(session);
const profileStore = createProfileStore(session);
const recurrence = createRecurrenceStore(session);
const onboarding = createOnboardingStore(session);
const importer = createImportStore(session, recurrence);
const reserves = createReservesStore(session);
const budgets = createBudgetsStore(session);
const assets = createAssetsStore(session);
const debts = createDebtsStore(session);
const books = createBooksStore(session);
const cards = createCardsStore(session, db);

// Só referenciar `navigator.serviceWorker` já lança em contexto sandbox.
function serviceWorkerContainer(): SwContainer | undefined {
  try {
    return "serviceWorker" in navigator
      ? (navigator.serviceWorker as unknown as SwContainer)
      : undefined;
  } catch {
    return undefined;
  }
}

const update = createUpdateStore({
  serviceWorker: serviceWorkerContainer(),
  reload: () => {
    window.location.reload();
  },
  now: () => Date.now(),
  version: __BUILD_TIME__,
});

const sync = createSyncStore({
  db,
  session,
  // Seta em vez de `fetch` solto: chamado sem o `this` do window, alguns
  // navegadores lançam "Illegal invocation".
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  // Só decide a mensagem quando o chunk não baixa; o sync em si não olha
  // `onLine`, porque a LAN funciona sem internet.
  isOnline: () => navigator.onLine,
  onStale: () => void update.check(true),
  // Série recebida do outro celular pode ter ocorrência vencida que ele ainda
  // não gerou; o id é determinístico, então o que ele gerar converge na mesma linha.
  // O mesmo vale para o depósito mensal de uma reserva recebida — e ele vem
  // depois, porque é o salário recorrente que dá saldo ao mês.
  //
  // Antes de tudo, a fusão dos padrões: um aparelho ainda na versão velha
  // manda a cópia dele de "Alimentação", e ela some na linha estável.
  afterPull: async () => {
    const today = todayISO();
    // A falha de uma (já em `session.error`) não pode impedir as seguintes.
    await registry.mergeLegacyDefaults().catch(ignoreHandled);
    await recurrence.materializeDue(today).catch(ignoreHandled);
    // O pull pode trazer meses gerados por um aparelho ainda na versão que
    // carimbava o próprio usuário: voltam para o autor da série.
    await recurrence.repairAuthors().catch(ignoreHandled);
    // O pull pode trazer a série parcelada de um aparelho que ainda não grava a coluna.
    await recurrence.repairInstallments().catch(ignoreHandled);
    // O pull pode trazer a cópia v1 de uma ocorrência ou depósito que este
    // aparelho gravou em v2 (ou o contrário): fica uma só, a v1. Antes do
    // depósito, cuja falha não é engolida aqui.
    await recurrence.repairDuplicates().catch(ignoreHandled);
    await reserves.materializeDue(today);
  },
});

// Lê e limpa o fragmento antes do primeiro render: o token não fica na barra
// de endereço nem no histórico. O App abre a sub-tela quando a sessão estiver pronta.
sync.pendingDeepLink.value = consumeHubDeepLink(window.location, window.history);

// Link de pergunta da Ajuda: no boot e com o app já aberto (o fragmento muda
// sem recarregar a página).
pendingHelp.value = consumeHelpLink(window.location, window.history);
window.addEventListener("hashchange", () => {
  const id = consumeHelpLink(window.location, window.history);
  if (id !== null) pendingHelp.value = id;
  // O QR do hub lido pela câmera do celular com o app já aberto chega assim, sem recarregar.
  const hubLink = consumeHubDeepLink(window.location, window.history);
  if (hubLink !== null) sync.pendingDeepLink.value = hubLink;
});

// PWA instalado fica dias aberto sem navegar, e é na navegação que o navegador
// procura `sw.js` novo. Voltar para o app é o momento natural de perguntar — e
// de buscar o que o outro celular mandou para o hub.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  void update.check();
  void sync.sync({ auto: true });
});

const readPdf = createReadPdf({
  isOnline: () => navigator.onLine,
  onStale: () => void update.check(true),
});

// Antes do primeiro render: valor nunca aparece e some.
initPrivacy(safeStorage());
initTheme({ storage: safeStorage(), doc: document, matchMedia: (q) => window.matchMedia(q) });

render(
  <App
    session={session}
    store={store}
    registry={registry}
    profileStore={profileStore}
    recurrence={recurrence}
    reserves={reserves}
    budgets={budgets}
    assets={assets}
    debts={debts}
    books={books}
    cards={cards}
    onboarding={onboarding}
    importer={importer}
    update={update}
    sync={sync}
    deviceNameGuess={guessDeviceName(navigator.userAgent)}
    estimate={estimateUsage}
    readPdf={readPdf}
    processFile={(file) => processAvatar(file, browserAvatarDeps)}
    onExport={async () => {
      // Sob demanda: quem nunca exporta não baixa este código.
      const { exportAll } = await import("./data/export");
      await exportAll(db, Date.now(), todayISO(), { doc: document, url: URL });
    }}
    onImportPrepare={async (file) => {
      // Sob demanda, como a exportação: quem nunca importa não baixa este código.
      const { prepareImport } = await import("./data/import");
      return prepareImport(db, file);
    }}
    onImportApply={async (plan) => {
      const { applyImport } = await import("./data/import");
      await applyImport(session, plan);
    }}
    onReset={() =>
      resetDevice({
        db,
        // Só referenciar as APIs já lança em contexto sandbox — por isso o
        // typeof e o optional chaining, não um assert de presença.
        caches: typeof caches === "undefined" ? undefined : caches,
        serviceWorker:
          typeof navigator === "undefined" || !("serviceWorker" in navigator)
            ? undefined
            : (navigator.serviceWorker as ResetDeps["serviceWorker"]),
        reload: () => {
          window.location.reload();
        },
      })
    }
    today={todayISO()}
    hour={new Date().getHours()}
  />,
  root,
);
