import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { PrepareResult } from "./data/import";
import { listPickableMethods, pendingCardGroups } from "./domain/cards/migration";
import type { ImportPlan } from "./domain/export/import-data";
import type { Ulid } from "./domain/ids/ulid";
import { buildCategoryIndex } from "./domain/import/suggest-category";
import type { Asset } from "./domain/model/asset";
import { isAlive } from "./domain/model/base";
import type { Book } from "./domain/model/book";
import type { Debt } from "./domain/model/debt";
import type { Recurrence, RecurrenceRule } from "./domain/model/recurrence";
import type { ReserveKind, ReserveMovement } from "./domain/model/reserve";
import type { Transaction, TransactionDraft, TransactionKind } from "./domain/model/transaction";
import {
  findUser,
  listCategories,
  listPaymentMethods,
  listTransactions,
  resolveCategoryName,
} from "./domain/projections/selectors";
import { canEditFollowing, planSeriesEdit } from "./domain/recurrence/edit-plan";
import { recoveryCandidates } from "./domain/recurrence/recovery";
import { withDefaultDescription } from "./domain/transactions/default-description";
import { findSimilar, type SimilarQuery } from "./domain/transactions/similar";
import { AssetSheet } from "./features/assets/asset-sheet";
import type { AssetsStore } from "./features/assets/store";
import { AdjustBalanceSheet } from "./features/balance/adjust-balance-sheet";
import { createBalanceStore } from "./features/balance/store";
import { BookSheet } from "./features/books/book-sheet";
import { BusinessWizard } from "./features/books/business-wizard";
import type { BooksStore } from "./features/books/store";
import { DatabaseErrorScreen, LoadingScreen } from "./features/boot/boot-screens";
import { BudgetsPage } from "./features/budgets/budgets-page";
import type { BudgetsStore } from "./features/budgets/store";
import { BusinessPage } from "./features/business/business-page";
import { InvoicesPage } from "./features/cards/invoices-page";
import { MigrationSheet } from "./features/cards/migration-sheet";
import type { CardsStore } from "./features/cards/store";
import { cssVarForToken } from "./features/colors/color-token";
import { DashboardPage } from "./features/dashboard/dashboard-page";
import { DebtSheet } from "./features/debts/debt-sheet";
import type { DebtsStore } from "./features/debts/store";
import { ErrorBoundary } from "./features/error/error-boundary";
import { ErrorScreen } from "./features/error/error-screen";
import type { HelpTarget } from "./features/help/content";
import { pendingHelp } from "./features/help/deep-link";
import { HelpPage } from "./features/help/help-page";
import { HomePage } from "./features/home/home-page";
import { ImportSheet } from "./features/import/import-sheet";
import type { ReadPdf } from "./features/import/read-pdf";
import type { ImportStore } from "./features/import/store";
import type { OnboardingStore } from "./features/onboarding/store";
import { OnboardingWizard } from "./features/onboarding/wizard";
import { BillsView } from "./features/planning/bills-view";
import { PlanningPage, type PlanSegment } from "./features/planning/planning-page";
import { ProfilePage } from "./features/profile/profile-page";
import type { ProfileStore } from "./features/profile/store";
import { ConfirmSheet } from "./features/recurrence/confirm-sheet";
import { RecoveryBanner, RecoverySheet } from "./features/recurrence/recovery-sheet";
import { SeriesSheet } from "./features/recurrence/series-sheet";
import type { RecurrenceStore } from "./features/recurrence/store";
import { RegistryPage } from "./features/registry/registry-page";
import type { RegistryStore } from "./features/registry/store";
import { DepositSheet } from "./features/reserves/deposit-sheet";
import { EMERGENCY_LABEL } from "./features/reserves/format";
import { ReserveDetail } from "./features/reserves/reserve-detail";
import { ReserveForm, type ReserveFormStep } from "./features/reserves/reserve-form";
import { ReservesPage } from "./features/reserves/reserves-page";
import type { ReservesStore } from "./features/reserves/store";
import { WithdrawSheet } from "./features/reserves/withdraw-sheet";
import { ignoreHandled, type Session } from "./features/session/session";
import { SettingsPage, type SettingsSection } from "./features/settings/settings-page";
import { HubPage } from "./features/sync/hub-page";
import { staleSyncDay } from "./features/sync/status";
import type { SyncStore } from "./features/sync/store";
import { installmentFor } from "./features/transactions/installment-label";
import { QuickEntry } from "./features/transactions/quick-entry";
import type { EditScope } from "./features/transactions/series-scope-choice";
import { SimilarSheet } from "./features/transactions/similar-sheet";
import { StatementPage } from "./features/transactions/statement-page";
import type { TransactionsStore } from "./features/transactions/store";
import { TransactionWizard } from "./features/transactions/transaction-wizard";
import { UncategorizedSheet } from "./features/transactions/uncategorized-sheet";
import { humanError, knownError, stripUrls } from "./features/ui/human-error";
import { Modal } from "./features/ui/modal";
import { brl } from "./features/ui/money";
import { ScreenEnter } from "./features/ui/screen-enter";
import { TabBar } from "./features/ui/tab-bar";
import { UndoToast } from "./features/ui/undo-toast";
import { useFocusRescue } from "./features/ui/use-focus-rescue";
import { useScreenScroll } from "./features/ui/use-screen-scroll";
import { useSwipeNav } from "./features/ui/use-swipe-nav";
import { useSystemBack } from "./features/ui/use-system-back";
import type { UpdateStore } from "./features/update/store";
import { UpdateBanner } from "./features/update/update-banner";
import { UpdateSection } from "./features/update/update-section";
import {
  goBack,
  goToTab,
  HOME,
  leaveBook,
  markedTab,
  type Nav,
  navDepth,
  openPlace,
  type Place,
  placeId,
  remember,
  stepBack,
  TAB_IDS,
  TABS,
  type TabId,
} from "./navigation";

export interface AppProps {
  /**
   * Estado, status, erro e boot. O App só lê a sessão e chama `init`; toda
   * escrita passa pelas stores. Ler `localUserId` **dentro** do componente é o
   * que faz o cabeçalho reagir ao perfil recém-criado pelo wizard.
   */
  session: Session;
  store: TransactionsStore;
  registry: RegistryStore;
  profileStore: ProfileStore;
  recurrence: RecurrenceStore;
  reserves: ReservesStore;
  budgets: BudgetsStore;
  /** Bens e dívidas do negócio: só a conta comercial grava. */
  assets: AssetsStore;
  debts: DebtsStore;
  /** Conta comercial: criação e reparo da conta ativa. */
  books: BooksStore;
  /** Migração dos cartões por completar (adiamento local e gravação em lote). */
  cards: CardsStore;
  onboarding: OnboardingStore;
  importer: ImportStore;
  /** Versão nova do app esperando a pessoa aceitar. */
  update: UpdateStore;
  sync: SyncStore;
  /** Sugestão para "Nome deste aparelho" ao parear (`guessDeviceName`). */
  deviceNameGuess: string;
  /** Bytes usados pelo site (`readUsage`); injetado, o happy-dom não tem `navigator.storage`. */
  estimate?: () => Promise<number | null>;
  /** Leitor de PDF sob demanda. Injetado: o `happy-dom` não roda o pdf.js. */
  readPdf: ReadPdf;
  /** Pipeline da foto já ligado ao canvas. Injetado: `happy-dom` não tem um. */
  processFile: (file: Blob) => Promise<string>;
  /** Rejeita se o banco não apagou; a tela de reset mostra o motivo. */
  onReset: () => Promise<void>;
  /** Lê o banco e baixa o JSON de exportação; rejeita se falhar. */
  onExport: () => Promise<void>;
  /** Lê, valida e planeja o arquivo de importação; não grava. */
  onImportPrepare: (file: File) => Promise<PrepareResult>;
  /** Grava o plano da importação num lote atômico; rejeita sem gravar se falhar. */
  onImportApply: (plan: ImportPlan) => Promise<void>;
  /** Data de hoje em 'YYYY-MM-DD'. Vem de fora para o teste não depender do relógio. */
  today: string;
  /** Recarrega a página (limite de erro da raiz). Injetável para o teste; padrão: `location.reload`. */
  reload?: () => void;
}

/**
 * O recorte lateral segura a tela que entra ou é arrastada: sem ele o deslocamento alarga a página
 * no celular e a barra fixa estica junto. `clip`, e não `hidden`, para o `sticky` seguir colando.
 */
const SHELL = "hf-backdrop min-h-dvh overflow-x-clip text-fg";
/** Passa do fim do destaque da linha recém-salva (`.hf-fresh`, 900 ms) com folga. */
const FRESH_MS = 1_500;

/** Sheet de bem ou dívida aberto: `editing` nulo é um cadastro novo. */
interface AssetTarget {
  editing: Asset | null;
}
interface DebtTarget {
  editing: Debt | null;
}

/** Formulário de reserva aberto no sheet: `id` nulo é criar. */
interface ReserveFormTarget {
  id: Ulid | null;
  initialKind: ReserveKind;
  /** Etapa em que a edição abre; ausente = a primeira. */
  initialStep?: ReserveFormStep;
}

/** Sheet de movimento aberto: o tipo decide o sheet, `editing` nulo é um movimento novo. */
type ReserveSheet =
  | { kind: "deposit"; reserveId: Ulid; editing: ReserveMovement | null }
  | { kind: "withdraw"; reserveId: Ulid; editing: ReserveMovement | null };

/** Nome do sheet de ajuste da série: compra parcelada não é "recorrência" para quem a lê. */
function seriesTitle(series: Recurrence | undefined): string {
  return series?.installments != null ? "Ajustar parcelas" : "Ajustar repetição";
}

function reserveSheetTitle(sheet: ReserveSheet | null): string {
  if (sheet?.kind === "withdraw") return sheet.editing === null ? "Retirar" : "Editar retirada";
  return sheet?.editing ? "Editar guardado" : "Guardar";
}

/**
 * Limite da raiz: pega o que escapar do limite da tela (cabeçalho, sheets, modais,
 * wizard do primeiro uso). Mora aqui, e não em `main.tsx`, para o `onExport` vir das
 * mesmas props e o teste montar o App inteiro com o limite. Sem abas: só Recarregar e
 * Exportar.
 *
 * Sem "Tentar de novo" aqui, de propósito: remontar o `AppContent` rodaria o efeito de boot
 * outra vez, e se a primeira sequência ainda estiver em andamento ficariam duas em paralelo
 * (`session.init` recriando o relógio sem ver uma gravação a caminho, `StaleRowsError`,
 * deep link de pareamento perdido). Recarregar a página é o reinício limpo.
 */
export function App(props: AppProps) {
  return (
    <ErrorBoundary
      fallback={({ error }) => (
        <ErrorScreen
          variant="root"
          error={error}
          onReload={props.reload ?? (() => window.location.reload())}
          onExport={props.onExport}
        />
      )}
    >
      <AppContent {...props} />
    </ErrorBoundary>
  );
}

function AppContent({
  session,
  store,
  registry,
  profileStore,
  recurrence,
  reserves,
  budgets,
  assets,
  debts,
  books,
  cards,
  onboarding,
  importer,
  update,
  sync,
  deviceNameGuess,
  estimate,
  readPdf,
  processFile,
  onReset,
  onExport,
  onImportPrepare,
  onImportApply,
  today,
}: AppProps) {
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [composing, setComposing] = useState<TransactionKind | null>(null);
  // "Cadastrar salário" de Planejar abre o lançamento já como receita que se repete.
  const [composeRepeats, setComposeRepeats] = useState(false);
  // Rascunho que saiu do lançamento rápido por "Outra frequência"; abre o assistente.
  const [advancedDraft, setAdvancedDraft] = useState<TransactionDraft | null>(null);
  // Última gravação do lançamento rápido, para o aviso com "Desfazer".
  // Guarda o que gravou, e não o texto pronto: "Ocultar valores" com o aviso no ar tem de
  // mascarar o valor, e o nome da categoria segue o cadastro.
  const [saved, setSaved] = useState<{
    amountMinor: number;
    categoryId: Ulid | null;
    /** Série: "todo mês" ou "em Nx". `null` é lançamento avulso. */
    what: string | null;
    row: Transaction | null;
    key: number;
  } | null>(null);
  // Lançamento que acaba de entrar na lista. Vive menos que `saved`: preso ao aviso, trocar de
  // aba ou filtrar nesses segundos remontaria a linha e repetiria o destaque.
  const [freshId, setFreshId] = useState<Ulid | null>(null);
  useEffect(() => {
    if (freshId === null) return;
    const timer = setTimeout(() => setFreshId(null), FRESH_MS);
    return () => clearTimeout(timer);
  }, [freshId]);
  /*
   * Navegação sem router: uma dependência de roteamento não se paga contra o teto de bundle, e
   * não há URL a preservar, porque o app é local-first e abre sempre no mesmo lugar. O histórico
   * do navegador só espelha a profundidade daqui (ver `useSystemBack`). O estado guarda também a
   * conta em que valia (ver `leaveBook`).
   */
  const [stored, setStored] = useState<{ nav: Nav; book: Book }>({ nav: HOME, book: "personal" });
  // Fora da navegação de propósito: sair de Planejar e voltar cai no segmento em que se estava.
  const [plan, setPlan] = useState<{ segment: PlanSegment; month?: string }>({ segment: "contas" });
  const [importing, setImporting] = useState(false);
  // O limite de erro está mostrando a tela de erro: some a faixa da sessão.
  const [screenFailed, setScreenFailed] = useState(false);
  // Série em reajuste, ou null. Aberto a partir de uma ocorrência no
  // assistente, que fecha antes: dois <dialog> modais empilhados disputariam
  // o foco e o Esc.
  // Estimativa em confirmação, ou null. Aberta por "Precisa de atenção", no Início.
  const [confirming, setConfirming] = useState<Transaction | null>(null);
  // Ocorrência a partir da qual se ajusta a recorrência, ou null. Aberto pelo
  // Confirmar valor e pelo formulário de edição, que fecham antes.
  const [seriesOf, setSeriesOf] = useState<Transaction | null>(null);
  const [classifying, setClassifying] = useState(false);
  const [adjustingBalance, setAdjustingBalance] = useState(false);
  // A store é só a porta de escrita sobre a sessão; criá-la aqui evita uma prop nova (e uma
  // linha em main.tsx) para algo sem estado próprio.
  const balance = useMemo(() => createBalanceStore(session), [session]);
  // Ids vindos do resumo da importação: restringem o Classificar ao que acabou de entrar.
  const [classifyIds, setClassifyIds] = useState<Ulid[] | undefined>(undefined);
  // Assistente "Criar conta comercial" aberto. Só abre sem conta comercial.
  const [creatingBusiness, setCreatingBusiness] = useState(false);
  // Sheet "Trocar de conta": só escolhe a visão (meta local), não grava dado de negócio.
  const [switchingBook, setSwitchingBook] = useState(false);
  // "Migrar cartões" aberto à mão (pelas Faturas), mesmo depois de um "Depois".
  const [fixingCards, setFixingCards] = useState(false);
  // O boot (fusão dos padrões, materialização) já rodou. O aviso dos cartões
  // espera por ele: as cópias antigas do genérico ainda estão para ser fundidas, e
  // abrir antes mostraria grupos que o boot está prestes a desfazer.
  const [booted, setBooted] = useState(false);
  // A primeira rodada do sync terminou (bem ou mal), ou não há hub. O aviso da
  // folha de recuperação espera por ela: o outro aparelho pode já ter respondido ou
  // gravado a competência, e perguntar antes ofereceria recriar o que ele apagou.
  const [firstSyncSettled, setFirstSyncSettled] = useState(false);
  // Folha "Recuperar lançamentos" aberta (competências que a colisão do id engoliu).
  const [recovering, setRecovering] = useState(false);
  // Reclassificação que oferece "aplicar às semelhantes", ou null.
  const [similar, setSimilar] = useState<SimilarQuery | null>(null);
  // Cor do brilho do topo enquanto o Perfil está aberto: acompanha a cor que a
  // pessoa está escolhendo, antes mesmo de salvar.
  const [glow, setGlow] = useState<string | null>(null);
  const [reserveSheet, setReserveSheet] = useState<ReserveSheet | null>(null);
  // Fora da navegação: o formulário é um sheet por cima da lista ou do
  // detalhe, e fechar devolve para onde ele foi aberto sem ter que lembrar.
  const [reserveForm, setReserveForm] = useState<ReserveFormTarget | null>(null);
  // Sheets de bem e de dívida (tela Negócio). Montados só enquanto abertos.
  const [assetSheet, setAssetSheet] = useState<AssetTarget | null>(null);
  const [debtSheet, setDebtSheet] = useState<DebtTarget | null>(null);

  const reservesById = session.state.value.reserves;
  const activeBook = session.activeBook.value;

  // Decidido no render, e não num efeito: depois da pintura a pessoa já teria visto, por um
  // quadro, a tela em branco ou o cartão da outra conta. O efeito só grava o que foi decidido,
  // para o detalhe não ressuscitar se a linha for revivida depois.
  let nav = stored.book === activeBook ? stored.nav : leaveBook(stored.nav, activeBook);
  // Reserva apagada por baixo (sync, outra aba) com o detalhe aberto: volta para a lista.
  if (nav.place.screen === "reserve" && !isAlive(reservesById[nav.place.id])) nav = goBack(nav);
  const settled = nav === stored.nav && activeBook === stored.book;
  useEffect(() => {
    // Pela ref: um toque entre a pintura e este efeito já pode ter levado a pessoa a outra tela.
    if (!settled) setStored({ nav: navNow.current, book: activeBook });
  }, [settled]);
  // A tela de agora, para quem termina depois de esperar (salvar o perfil) e para dois passos
  // no mesmo toque.
  const navNow = useRef(nav);
  navNow.current = nav;
  const navigate = (next: Nav) => {
    navNow.current = next;
    setStored({ nav: next, book: activeBook });
  };
  const { place } = nav;

  // Formulário ou sheet de uma reserva apagada por baixo: fecha.
  const sheetReserveGone = reserveSheet !== null && !isAlive(reservesById[reserveSheet.reserveId]);
  const formReserveGone =
    reserveForm !== null && reserveForm.id !== null && !isAlive(reservesById[reserveForm.id]);
  // O título do sheet é o nome do diálogo: acompanha o que o formulário mostra no topo
  // ("Emergência", o mesmo rótulo do card), para o leitor de tela ouvir o que está na tela.
  const reserveFormTitle =
    reserveForm?.id != null
      ? reservesById[reserveForm.id]?.kind === "emergency"
        ? EMERGENCY_LABEL
        : "Editar caixinha"
      : reserveForm?.initialKind === "emergency"
        ? EMERGENCY_LABEL
        : "Nova caixinha";
  useEffect(() => {
    if (sheetReserveGone) setReserveSheet(null);
  }, [sheetReserveGone]);
  useEffect(() => {
    if (formReserveGone) setReserveForm(null);
  }, [formReserveGone]);

  // Bem ou dívida em edição que sumiu por baixo (sync, outra aba): o sheet fecha em vez
  // de gravar sobre uma linha apagada.
  const assetsById = session.state.value.assets;
  const debtsById = session.state.value.debts;
  const editingAssetId = assetSheet?.editing?.id ?? null;
  const editingDebtId = debtSheet?.editing?.id ?? null;
  const assetGone = editingAssetId !== null && !isAlive(assetsById[editingAssetId]);
  const debtGone = editingDebtId !== null && !isAlive(debtsById[editingDebtId]);
  useEffect(() => {
    if (assetGone) setAssetSheet(null);
  }, [assetGone]);
  useEffect(() => {
    if (debtGone) setDebtSheet(null);
  }, [debtGone]);

  useEffect(() => {
    // Materializa depois do init: o boot e o "virar do mês" são o mesmo caminho.
    // Sem isto, o salário de março só existiria se o usuário abrisse a tela de
    // edição da série — o extrato ficaria mentindo por omissão.
    //
    // Depois, a ligação com o hub vem do disco e, se existir, a primeira rodada
    // é automática (com throttle e silenciosa); o `afterPull` da store
    // materializa de novo o que uma série recebida trouxer. A falha da
    // materialização (já em `session.error`) não pode deixar o hub sem ler.
    //
    // Recorrências antes das reservas: o salário recorrente materializado
    // primeiro é o que dá saldo ao mês para o depósito mensal sair dele.
    //
    // A fusão dos padrões duplicados vem antes de tudo: a série materializada
    // já nasce apontando para a categoria que vai ficar.
    void session
      .init()
      .then(() => cards.init())
      .then(() => registry.mergeLegacyDefaults().catch(ignoreHandled))
      .then(() => recurrence.materializeDue(today).catch(ignoreHandled))
      .then(() => reserves.materializeDue(today).catch(ignoreHandled))
      // Duplicata v1/v2 que um sync anterior deixou (o pull já repara, mas o app
      // pode ter fechado antes): fica a v1.
      .then(() => recurrence.repairDuplicates().catch(ignoreHandled))
      .then(() => setBooted(true))
      // Falha do `init` ou da rodada não pode esconder o aviso para sempre (hub
      // desligado): "assentou" é terminar, não dar certo. Sem hub, `sync` volta na
      // hora. A falha do `init` segue adiante (o reparo de autoria não roda sem sync).
      .then(() =>
        sync
          .init()
          .then(() => sync.sync({ auto: true }).catch(ignoreHandled))
          .finally(() => setFirstSyncSettled(true)),
      )
      // Ocorrências que nasceram com o autor do aparelho (versões anteriores à
      // coluna `userId` na série) voltam para quem criou a série. Depois do
      // sync, e não antes: com dados parciais o autor deduzido poderia sair
      // errado, e uma vez gravado na série ele não é mais deduzido.
      .then(() => recurrence.repairAuthors().catch(ignoreHandled))
      // Séries parceladas de antes da coluna `installments` ganham o número de parcelas.
      .then(() => recurrence.repairInstallments().catch(ignoreHandled))
      .catch(ignoreHandled);
  }, [session, registry, recurrence, reserves, sync, cards, today]);

  // Deep link do QR: espera a sessão e o primeiro uso, porque o pareamento
  // manda o perfil local e o wizard ainda não o criou.
  const deepLink = sync.pendingDeepLink.value;
  const canPair = session.status.value === "ready" && !onboarding.needsOnboarding.value;
  // E espera a ligação ser lida: o link sem token vai para a troca de endereço só
  // num aparelho pareado, e antes do `sync.init` todo aparelho parece não pareado.
  const hubLoaded = sync.loaded.value;
  useEffect(() => {
    if (deepLink === null || !canPair || !hubLoaded) return;
    openSection("hub");
  }, [deepLink, canPair, hubLoaded]);

  // Link de uma pergunta da Ajuda (`#ajuda=<id>`): mesma espera do deep link
  // do hub. A própria HelpPage lê o pedido e o zera.
  const helpRequest = pendingHelp.value;
  useEffect(() => {
    if (helpRequest === null || !canPair) return;
    openSection("help");
  }, [helpRequest, canPair]);

  // Conta ativa comercial sem linha `books` viva (removida, ou a meta de uma conta que
  // este aparelho não tem) volta para a pessoal. Efeito e não render: precisa gravar
  // a meta, e reage também a uma linha apagada que chegue depois pelo sync.
  const business = books.business.value;
  const ready = session.status.value === "ready";
  useEffect(() => {
    if (!ready || activeBook !== "business" || business !== null) return;
    void books.repairActiveBook().catch(ignoreHandled);
  }, [books, ready, activeBook, business]);

  // Competências perdidas pela colisão do id (spec do id estável, §6). Só depois
  // do boot (antes da materialização, o mês corrente ainda não foi gravado) e da
  // primeira rodada do sync (o que o outro aparelho já gravou na linha). Some
  // sozinho quando a pessoa (ou o outro aparelho, pelo sync) responde. Memo: varre
  // as tabelas inteiras, e o App renderiza a cada quadro do arraste.
  const fullState = session.fullState.value;
  const lost = useMemo(
    () => (booted && firstSyncSettled ? recoveryCandidates(fullState, activeBook, today) : []),
    [booted, firstSyncSettled, fullState, activeBook, today],
  );

  // Sheets de bem e dívida só valem na comercial (as stores recusam na pessoal).
  useEffect(() => {
    if (activeBook === "business") return;
    setAssetSheet(null);
    setDebtSheet(null);
  }, [activeBook]);

  // Uma condição só para os dois casos: o modal está aberto para criar
  // (`editing` nulo) ou para editar. Dois estados independentes permitiriam
  // abrir os dois ao mesmo tempo.
  const modalOpen = composing !== null || editing !== null;
  // Criar é uma tela só; o assistente fica para editar, para "Cadastrar salário" (que já
  // nasce como repetição) e para "Outra frequência".
  const quickOpen =
    composing !== null && editing === null && !composeRepeats && advancedDraft === null;

  // Um só lugar para "há sheet por cima": sheet novo entra aqui, ou a página trocaria de aba por
  // baixo dele.
  const sheetOpen =
    modalOpen ||
    importing ||
    confirming !== null ||
    seriesOf !== null ||
    similar !== null ||
    classifying ||
    adjustingBalance ||
    (recovering && lost.length > 0) ||
    creatingBusiness ||
    switchingBook ||
    reserveSheet !== null ||
    reserveForm !== null ||
    assetSheet !== null ||
    debtSheet !== null;
  // Gatilho derivado do estado: some sozinho quando o último grupo é atribuído.
  const hasPendingCards = pendingCardGroups(session.state.value).length > 0;
  // Não interrompe quem está no meio de um formulário: o aviso espera ele fechar.
  const migrationOpen =
    booted && hasPendingCards && !sheetOpen && (fixingCards || !cards.deferred.value);
  const anySheetOpen = sheetOpen || migrationOpen;

  function showTab(tab: TabId) {
    navigate(goToTab(navNow.current, tab));
    // O segmento fica lembrado; o mês, que veio do aviso do Resumo, vale só aquela ida.
    setPlan(({ segment }) => ({ segment }));
  }
  const open = (next: Place) => navigate(openPlace(navNow.current, next));
  /** Voltar das sub-telas: devolve a pessoa à tela de onde ela veio. */
  const back = () => navigate(goBack(navNow.current));

  // Pela ref: dois voltares seguidos chegam antes de a tela redesenhar.
  useSystemBack(
    () => navDepth(navNow.current),
    (animated) => {
      const from = navNow.current;
      const next = stepBack(from);
      navigate(animated && next !== from ? { ...next, dir: "none" } : next);
      // Como o Voltar do Perfil e a troca de aba: a cor em prova e o mês do aviso não ficam.
      setGlow(null);
      if (from.place.screen === "planejar") setPlan(({ segment }) => ({ segment }));
    },
  );

  /** O Planejar tem três telas numa: a que quebrar não leva junto o seletor nem as outras duas. */
  const guardSegment = (content: ComponentChildren) => (
    <ErrorBoundary
      onFailedChange={setScreenFailed}
      fallback={({ error, reset }) => (
        <ErrorScreen
          variant="screen"
          nested
          error={error}
          onRetry={reset}
          onReload={() => window.location.reload()}
          onExport={onExport}
        />
      )}
    >
      {content}
    </ErrorBoundary>
  );

  function openSection(section: SettingsSection) {
    setGlow(null);
    open({ screen: "section", section });
  }

  function openInvoices(cardId: string | null, month: string | null = null) {
    open({ screen: "invoices", cardId, month });
  }

  function showPlan(segment: PlanSegment, month?: string) {
    showTab("planejar");
    setPlan({ segment, month });
  }

  const screenId = placeId(place);
  const tab = markedTab(place);
  useScreenScroll(screenId, nav.trail.map(placeId));
  const main = useRef<HTMLElement>(null);
  const focusRescue = useFocusRescue(main);

  // Hook antes de qualquer return: arraste só nas abas. Sheet ou sub-tela desliga o gesto para
  // não trocar de aba no meio de um formulário.
  const swipe = useSwipeNav({
    screens: TAB_IDS,
    screen: tab ?? "inicio",
    enabled:
      session.status.value === "ready" &&
      !onboarding.needsOnboarding.value &&
      nav.trail.length === 0 &&
      !anySheetOpen,
    onChange: showTab,
  });

  if (session.status.value === "loading") return <LoadingScreen />;

  if (session.status.value === "error") {
    return (
      <DatabaseErrorScreen
        message={session.error.value}
        // Recarregar refaz a abertura do zero, inclusive o pedido de armazenamento.
        onRetry={() => window.location.reload()}
      />
    );
  }

  // Renderiza **no lugar** do app, não sobre ele: não há tela por trás do wizard
  // que faça sentido sem um autor, e um modal deixaria a lista consultável por
  // baixo dele.
  if (onboarding.needsOnboarding.value) {
    return (
      // Sem o brilho de fundo do `SHELL`: a prancha do primeiro uso é chapada.
      <div class="min-h-dvh bg-bg text-fg">
        <OnboardingWizard onComplete={onboarding.complete} processFile={processFile} />
      </div>
    );
  }

  const state = session.state.value;
  const profile = findUser(state, session.localUserId.value);
  const items = listTransactions(state);
  const categories = listCategories(state);
  const paymentMethods = listPaymentMethods(state);
  // O genérico que ninguém usa não é oferecido ao lançar (ver `unusedGenericCard`).
  const pickableMethods = listPickableMethods(state);
  // O `<dialog>` dispara `close` também quando fecha por ter migrado: só adia se
  // ainda há pendência, senão um grupo que o sync trouxer depois nunca avisaria.
  function closeMigration() {
    setFixingCards(false);
    if (hasPendingCards) void cards.defer();
  }

  function closeModal() {
    setComposing(null);
    setComposeRepeats(false);
    setAdvancedDraft(null);
    setEditing(null);
  }

  // O chip abre o sheet "Trocar de conta"; a escolha chama `setActiveBook` e fecha.
  function handleSwitchBook() {
    setSwitchingBook(true);
  }

  function pickBook(book: Book) {
    setSwitchingBook(false);
    if (book !== activeBook) void session.setActiveBook(book).catch(ignoreHandled);
  }

  // Escritas fire-and-forget: a falha já aparece pelo `session.error`, no
  // alerta logo abaixo do cabeçalho; `ignoreHandled` só evita a rejeição solta.
  function handleSubmit(
    draft: TransactionDraft,
    recurrenceRule: RecurrenceRule | null,
    scope?: EditScope,
  ) {
    if (editing === null) {
      if (recurrenceRule !== null) {
        void recurrence.createSeries(draft, recurrenceRule, today).catch(ignoreHandled);
      } else {
        void store.add(draft).catch(ignoreHandled);
      }
      closeModal();
      return;
    }

    // O draft vai inteiro: o repositório não grava quando nada mudou.
    const reclassified =
      draft.categoryId !== null && draft.categoryId !== editing.categoryId
        ? draft.categoryId
        : null;
    const editedId = editing.id;
    // "Este e os próximos" grava a ocorrência e a série num lote só; "Só este" (e
    // a edição sem pergunta) é a edição de sempre.
    const edited: Promise<unknown> =
      scope === "following"
        ? recurrence.editFollowing(editedId, draft)
        : store.edit(
            editedId,
            editing.recurrenceId === null ? withDefaultDescription(state, editing, draft) : draft,
          );
    if (reclassified === null) {
      void edited.catch(ignoreHandled);
    } else {
      // Só oferece depois de gravar, e só se sobrou alguém para mudar: a lista
      // vem do estado vivo, então o próprio lançamento já gravado não entra.
      void edited
        .then(() => {
          const query = {
            sourceId: editedId,
            description: draft.description,
            kind: draft.kind,
            categoryId: reclassified,
          };
          if (findSimilar(session.state.value, query).length > 0) setSimilar(query);
        })
        .catch(ignoreHandled);
    }
    closeModal();
  }

  /** Espera gravar para fechar: o aviso com "Desfazer" só existe depois da confirmação. */
  async function handleQuick(draft: TransactionDraft, rule: RecurrenceRule | null) {
    const key = (saved?.key ?? 0) + 1;
    if (rule !== null) {
      await recurrence.createSeries(draft, rule, today);
      const what = rule.installments ? `em ${rule.installments}x` : "todo mês";
      setSaved({ amountMinor: draft.amountMinor, categoryId: null, what, row: null, key });
    } else {
      const row = await store.add(draft);
      setFreshId(row.id);
      setSaved({
        amountMinor: row.amountMinor,
        categoryId: row.categoryId,
        what: null,
        row,
        key,
      });
    }
    closeModal();
  }

  function handleDelete(id: Ulid) {
    if (editing?.id === id) closeModal();
    void store.remove(id).catch(ignoreHandled);
  }

  /** O botão "Abrir …" do fim de um artigo da Ajuda: leva à tela de que ele fala. */
  function openHelpTarget(target: HelpTarget) {
    switch (target) {
      case "inicio":
      case "extrato":
      case "dashboard":
        return showTab(target);
      case "bills":
        return showPlan("contas");
      case "budget":
        return showPlan("limites");
      case "reserves":
        return showPlan("reservas");
      case "invoices":
        return openInvoices(null);
      case "config":
        return open({ screen: "config" });
      default:
        return openSection(target);
    }
  }

  function closeReserveSheet() {
    setReserveSheet(null);
  }

  // O sinal do movimento decide o sheet: retirada tem motivo, guardado não.
  function openMovement(movement: ReserveMovement) {
    setReserveSheet({
      kind: movement.amountMinor < 0 ? "withdraw" : "deposit",
      reserveId: movement.reserveId,
      editing: movement,
    });
  }

  const sheetReserve =
    reserveSheet === null || sheetReserveGone
      ? null
      : (reservesById[reserveSheet.reserveId] ?? null);

  function dismissGlobalError() {
    session.error.value = null;
  }

  function renderReserve(id: Ulid) {
    return (
      <ReserveDetail
        key={id}
        state={state}
        reserveId={id}
        today={today}
        onBack={back}
        onEdit={(initialStep) =>
          setReserveForm({ id, initialKind: reservesById[id]?.kind ?? "goal", initialStep })
        }
        onDeposit={() => setReserveSheet({ kind: "deposit", reserveId: id, editing: null })}
        onWithdraw={() => setReserveSheet({ kind: "withdraw", reserveId: id, editing: null })}
        onOpenMovement={openMovement}
        onOpenExpense={setEditing}
      />
    );
  }

  function renderReserves() {
    return (
      <ReservesPage
        state={state}
        today={today}
        onOpen={(id) => open({ screen: "reserve", id })}
        onNew={(kind) => setReserveForm({ id: null, initialKind: kind })}
        onDeposit={(id) => setReserveSheet({ kind: "deposit", reserveId: id, editing: null })}
        onWithdraw={(id) => setReserveSheet({ kind: "withdraw", reserveId: id, editing: null })}
        onEdit={(id) => setReserveForm({ id, initialKind: "emergency" })}
        business={activeBook === "business"}
        onCreateEmergency={(multiple, essentialOverrideMinor) => {
          void reserves
            .create(
              {
                kind: "emergency",
                name: "",
                icon: "lifebuoy",
                color: "violet",
                targetMinor: null,
                multiple,
                essentialOverrideMinor,
                deadline: null,
                recurringAmountMinor: null,
              },
              today,
            )
            .catch(ignoreHandled);
        }}
      />
    );
  }

  function renderAssetSheet(target: AssetTarget) {
    const row = target.editing;
    return (
      <AssetSheet
        key={row?.id ?? "novo"}
        editing={row}
        today={today}
        onSubmit={(input) => (row === null ? assets.create(input) : assets.edit(row.id, input))}
        onDelete={row === null ? undefined : () => assets.remove(row.id)}
        onClose={() => setAssetSheet(null)}
      />
    );
  }

  function renderDebtSheet(target: DebtTarget) {
    const row = target.editing;
    return (
      <DebtSheet
        key={row?.id ?? "nova"}
        editing={row}
        today={today}
        onSubmit={(input) => (row === null ? debts.create(input) : debts.edit(row.id, input))}
        onDelete={row === null ? undefined : () => debts.remove(row.id)}
        onClose={() => setDebtSheet(null)}
      />
    );
  }

  const editingAuthor = editing === null ? null : findUser(state, editing.userId);
  const editingSeriesId = editing?.recurrenceId ?? null;

  function renderSection(section: SettingsSection) {
    switch (section) {
      case "profile":
        return (
          profile !== null && (
            <ProfilePage
              profile={profile}
              store={profileStore}
              processFile={processFile}
              onColorPreview={setGlow}
              onDismissGlobalError={dismissGlobalError}
              onBack={() => {
                setGlow(null);
                // Salvar volta só depois de gravar: quem já trocou de tela não é puxado.
                if (placeId(navNow.current.place) === "section:profile") back();
              }}
            />
          )
        );
      case "help":
        return (
          <HelpPage
            onBack={back}
            onOpenTarget={openHelpTarget}
            article={place.screen === "section" ? place.article : null}
            onArticle={(article) =>
              navigate(remember(navNow.current, { screen: "section", section: "help", article }))
            }
            footer={<UpdateSection update={update} />}
          />
        );
      case "hub":
        return (
          <HubPage
            sync={sync}
            deviceNameGuess={deviceNameGuess}
            onBack={back}
            onHome={() => showTab("inicio")}
            onStale={() => void update.check(true)}
          />
        );
      default:
        return (
          <RegistryPage
            entity={section}
            state={state}
            items={items}
            today={today}
            store={registry}
            onBack={back}
            onFixCards={() => setFixingCards(true)}
          />
        );
    }
  }

  function renderPlace() {
    switch (place.screen) {
      case "inicio":
        return (
          <HomePage
            // `key` pela conta, como nas outras abas: o que a página guarda (o recorte da lista, o
            // mês, a linha aberta) é da conta de onde se saiu.
            key={activeBook}
            book={activeBook}
            businessName={business?.name ?? null}
            businessIcon={business?.icon ?? null}
            onSwitchBook={handleSwitchBook}
            banner={update.ready.value && <UpdateBanner onApply={update.apply} />}
            items={items}
            state={state}
            profile={profile}
            freshId={freshId}
            live={booted}
            today={today}
            onCompose={setComposing}
            onImport={() => setImporting(true)}
            onEdit={setEditing}
            onConfirm={setConfirming}
            onClassify={() => setClassifying(true)}
            onAdjustBalance={() => setAdjustingBalance(true)}
            onOpenBudgets={() => showPlan("limites")}
            onOpenSettings={() => open({ screen: "config" })}
            onOpenStatement={() => showTab("extrato")}
            onOpenBills={() => showPlan("contas")}
            onOpenInvoices={openInvoices}
            onOpenSummary={() => showTab("dashboard")}
            // Relógio de verdade, como na tela do hub: "24 h" não se mede com o meio-dia de `today`.
            staleSync={staleSyncDay(sync.lastSyncAt.value, new Date(), sync.revoked.value)}
          />
        );
      case "extrato":
        return (
          <StatementPage
            key={activeBook}
            items={items}
            state={state}
            today={today}
            currentUserId={profile?.id ?? null}
            freshId={freshId}
            onEdit={setEditing}
            onCompose={() => setComposing("expense")}
            onImport={() => setImporting(true)}
          />
        );
      case "planejar":
        return (
          <PlanningPage
            key={activeBook}
            segment={plan.segment}
            onSegment={(segment) => setPlan({ segment })}
            bills={guardSegment(
              <BillsView
                state={state}
                items={items}
                today={today}
                business={activeBook === "business"}
                onOpenInvoices={openInvoices}
                onAddCard={() => openSection("paymentMethod")}
                onRegisterIncome={() => {
                  setComposeRepeats(true);
                  setComposing("income");
                }}
                onEdit={setEditing}
              />,
            )}
            limits={guardSegment(
              <BudgetsPage
                initialMonth={plan.month}
                state={state}
                items={items}
                today={today}
                store={budgets}
                onDismissGlobalError={dismissGlobalError}
              />,
            )}
            reserves={guardSegment(renderReserves())}
          />
        );
      case "dashboard":
        return (
          <DashboardPage
            key={activeBook}
            initialMonth={place.month}
            onMonth={(month) => navigate(remember(navNow.current, { screen: "dashboard", month }))}
            items={items}
            state={state}
            today={today}
            onGoHome={() => showTab("inicio")}
            onOpenBudgets={(month) => showPlan("limites", month)}
            onOpenBusiness={() => open({ screen: "negocio" })}
            currentUserId={profile?.id ?? null}
            onEdit={setEditing}
            business={activeBook === "business"}
          />
        );
      case "negocio":
        return (
          <BusinessPage
            state={state}
            today={today}
            onNewAsset={() => setAssetSheet({ editing: null })}
            onEditAsset={(asset) => setAssetSheet({ editing: asset })}
            onNewDebt={() => setDebtSheet({ editing: null })}
            onEditDebt={(debt) => setDebtSheet({ editing: debt })}
            onSwitchBook={handleSwitchBook}
            businessName={business?.name ?? null}
            businessIcon={business?.icon ?? null}
            onBack={back}
          />
        );
      case "invoices":
        return (
          <InvoicesPage
            // Cartão e mês só são lidos ao montar.
            key={screenId}
            state={state}
            today={today}
            initialCardId={place.cardId}
            initialMonth={place.month}
            onBack={back}
            onFixCards={() => setFixingCards(true)}
            onOpenPayments={() => openSection("paymentMethod")}
            store={cards}
            onDismissGlobalError={dismissGlobalError}
          />
        );
      case "reserve":
        return renderReserve(place.id);
      case "config":
        return (
          <SettingsPage
            categoryCount={categories.length}
            paymentMethodCount={paymentMethods.length}
            profile={profile}
            onOpen={openSection}
            onReset={onReset}
            // O arquivo exporta o banco inteiro (as duas contas): a prévia conta o
            // estado completo, e não a visão filtrada pela conta ativa.
            state={session.fullState.value}
            today={today}
            onExport={onExport}
            onImportPrepare={onImportPrepare}
            onImportApply={onImportApply}
            sync={sync}
            deviceName={sync.link.value?.deviceName || deviceNameGuess}
            transactionCount={
              Object.values(session.fullState.value.transactions).filter(
                (row) => row.deletedAt === null,
              ).length
            }
            book={activeBook}
            businessName={business?.name ?? null}
            businessIcon={business?.icon ?? null}
            onSwitchBook={handleSwitchBook}
            estimate={estimate}
            onBack={back}
          />
        );
      case "section":
        return renderSection(place.section);
    }
  }

  return (
    <div
      class={SHELL}
      style={
        glow === null || screenId !== "section:profile"
          ? undefined
          : { "--hf-glow": cssVarForToken(glow) }
      }
    >
      {/*
        O padding inferior reserva a altura da barra mais o safe area. Sem ele o
        último item da lista fica permanentemente sob a barra, inalcançável.
      */}
      {activeBook === "business" && business !== null && (
        // Filete da cor do negócio no topo, em todas as abas: o aviso discreto de que
        // a pessoa está na conta comercial. Token da paleta, nunca hex.
        <div
          aria-hidden="true"
          data-testid="business-accent"
          class="pointer-events-none fixed inset-x-0 top-0 z-20 h-0.5"
          style={{ backgroundColor: cssVarForToken(business.color) }}
        />
      )}
      <main
        ref={main}
        {...focusRescue}
        class="hf-swipe mx-auto w-full max-w-md px-5 pt-[max(1.25rem,env(safe-area-inset-top))]
          pb-[calc(var(--hf-nav-h)+env(safe-area-inset-bottom)+6rem)]"
        onPointerDown={(event) => {
          // O sheet de uma página mora aqui dentro: deslizar sobre ele não troca a aba por baixo.
          if (event.target instanceof Element && event.target.closest("dialog") !== null) return;
          swipe.onPointerDown(event);
        }}
        onPointerMove={swipe.onPointerMove}
        onPointerUp={swipe.onPointerUp}
        onPointerCancel={swipe.onPointerCancel}
        data-swiping={swipe["data-swiping"]}
        data-committed={swipe["data-committed"]}
        style={swipe.style}
      >
        {update.ready.value && place.screen !== "inicio" && <UpdateBanner onApply={update.apply} />}

        {lost.length > 0 && (
          <RecoveryBanner count={lost.length} onOpen={() => setRecovering(true)} />
        )}

        {/* Com a tela de erro no ar, a faixa só repetiria o que "Detalhes do erro" já guarda. */}
        {session.error.value !== null && !screenFailed && (
          <div role="alert" class="mb-4 rounded-lg bg-expense/10 p-3 text-sm text-expense-fg">
            <p>{humanError(session.error.value)}</p>
            {/* O texto cru (inglês técnico) só aparece aqui dentro, sem endereços. */}
            {knownError(session.error.value) === null && (
              <details class="mt-1.5">
                <summary class="cursor-pointer py-1 font-semibold">Detalhes do erro</summary>
                <p class="mt-1 break-words whitespace-pre-wrap opacity-80 select-all">
                  {stripUrls(session.error.value)}
                </p>
              </details>
            )}
          </div>
        )}

        {/*
          Só o conteúdo da aba: a barra de abas fica fora e segue de pé, e é por ela que a
          pessoa sai da tela quebrada (trocar de aba ou sub-tela limpa o erro).
        */}
        <ErrorBoundary
          resetKey={place.screen === "planejar" ? `${screenId}:${plan.segment}` : screenId}
          onFailedChange={setScreenFailed}
          fallback={({ error, reset }) => (
            <ErrorScreen
              variant="screen"
              error={error}
              onRetry={reset}
              onReload={() => window.location.reload()}
              onExport={onExport}
            />
          )}
        >
          <ScreenEnter id={screenId} dir={nav.dir}>
            {renderPlace()}
          </ScreenEnter>
        </ErrorBoundary>
      </main>

      <TabBar
        tabs={TABS}
        current={tab}
        onSelect={showTab}
        onCompose={() => setComposing("expense")}
      />

      {/* Acima da barra de abas. `z-[9]`: abaixo dela (z-10), é de trás dela que o aviso sobe e é
          para lá que volta. */}
      {/* A região fica sempre montada e o aviso entra nela depois: é a inserção numa região
          que já existia que o leitor de tela anuncia. */}
      <div
        role="status"
        class="pointer-events-none fixed inset-x-0 z-[9] bottom-[calc(var(--hf-nav-h)+max(1.125rem,env(safe-area-inset-bottom))+0.75rem)]"
      >
        {saved !== null && !anySheetOpen && (
          <div class="mx-auto w-full max-w-md px-5">
            <UndoToast
              key={saved.key}
              text={
                saved.what === null
                  ? `${brl(saved.amountMinor)} em ${resolveCategoryName(state, saved.categoryId)}`
                  : `${brl(saved.amountMinor)} ${saved.what}`
              }
              onUndo={
                saved.row === null
                  ? undefined
                  : () => {
                      const { row } = saved;
                      if (row !== null) void store.undoAdd(row).catch(ignoreHandled);
                    }
              }
              // Pela `key`: o fim do aviso anterior não pode levar embora o que veio depois.
              onGone={() => setSaved((now) => (now?.key === saved.key ? null : now))}
            />
          </div>
        )}
      </div>

      <Modal
        open={importing}
        title="Importar fatura ou extrato"
        onClose={() => setImporting(false)}
      >
        {/* Montada só enquanto aberta: fechar descarta a revisão pela metade. */}
        {importing && (
          <ImportSheet
            state={state}
            fullState={session.fullState.value}
            book={session.activeBook.value}
            today={today}
            readPdf={readPdf}
            onCreateCard={registry.addPaymentMethod}
            onImport={(plan) => importer.commit(plan, today)}
            onClassify={(ids) => {
              setImporting(false);
              setClassifyIds(ids);
              setClassifying(true);
            }}
            onClose={() => setImporting(false)}
          />
        )}
      </Modal>

      <Modal
        open={modalOpen}
        title={editing === null ? "Novo lançamento" : "Editar lançamento"}
        onClose={closeModal}
      >
        {/*
          Montada só enquanto aberta, com `key` derivada do registro: trocar de
          registro remonta a wizard e os inicializadores de `useState` releem as
          props. Um `useEffect` de reset rodaria depois do DOM ficar consultável
          e sobrescreveria o que o usuário já digitou.
        */}
        {quickOpen && composing !== null && (
          <QuickEntry
            state={state}
            today={today}
            userId={session.localUserId.value}
            initialKind={composing}
            categories={categories}
            paymentMethods={pickableMethods}
            onSubmit={handleQuick}
            onAdvanced={setAdvancedDraft}
            onCreateCategory={registry.addCategory}
            onCreateCard={registry.addPaymentMethod}
            onClose={closeModal}
          />
        )}
        {modalOpen && !quickOpen && (
          <TransactionWizard
            key={editing?.id ?? "novo"}
            editing={editing}
            onSubmit={handleSubmit}
            askScope={
              editing === null || !canEditFollowing(state, editing.id)
                ? undefined
                : (draft) => {
                    const plan = planSeriesEdit(state, editing.id, draft);
                    return plan === null
                      ? null
                      : { fields: plan.fields, following: plan.following.length };
                  }
            }
            onCancel={closeModal}
            categoryIndex={buildCategoryIndex(state)}
            today={today}
            initialKind={composing ?? undefined}
            initialRepeats={composeRepeats}
            initialDraft={advancedDraft ?? undefined}
            categories={categories}
            paymentMethods={pickableMethods}
            onCreateCard={registry.addPaymentMethod}
            installment={editing === null ? null : installmentFor(state, editing)}
            author={
              editingAuthor === null
                ? null
                : { name: editingAuthor.name, color: editingAuthor.color }
            }
            onDelete={editing === null ? undefined : () => handleDelete(editing.id)}
            onCreateCategory={registry.addCategory}
            onAdjustRecurrence={
              editing === null || editingSeriesId === null
                ? undefined
                : () => {
                    closeModal();
                    setSeriesOf(editing);
                  }
            }
          />
        )}
      </Modal>

      <Modal
        open={similar !== null}
        title="Aplicar às semelhantes"
        onClose={() => setSimilar(null)}
      >
        {similar !== null && (
          <SimilarSheet
            state={state}
            query={similar}
            onApply={(ids, categoryId) => store.setCategory(ids, categoryId)}
            onClose={() => setSimilar(null)}
          />
        )}
      </Modal>

      <Modal
        open={recovering && lost.length > 0}
        title="Recuperar lançamentos"
        onClose={() => setRecovering(false)}
      >
        {/* Montada só enquanto aberta: fechar descarta as escolhas pela metade. */}
        {recovering && lost.length > 0 && (
          <RecoverySheet
            lost={lost}
            onApply={recurrence.recoverOccurrences}
            onClose={() => setRecovering(false)}
          />
        )}
      </Modal>

      <Modal
        open={classifying}
        title="Sem categoria"
        onClose={() => {
          setClassifying(false);
          setClassifyIds(undefined);
        }}
      >
        {classifying && (
          <UncategorizedSheet
            state={state}
            ids={classifyIds}
            onApply={(ids, categoryId) => store.setCategory(ids, categoryId)}
            onClose={() => {
              setClassifying(false);
              setClassifyIds(undefined);
            }}
          />
        )}
      </Modal>

      <Modal
        open={adjustingBalance}
        title="Ajustar saldo"
        onClose={() => setAdjustingBalance(false)}
      >
        {/* Montada só enquanto aberta: fechar descarta o que foi digitado pela metade. */}
        {adjustingBalance && (
          <AdjustBalanceSheet
            state={state}
            today={today}
            onAdjust={(target) => balance.adjust(target, today)}
            onRemove={balance.remove}
            currentUserId={profile?.id ?? null}
            onClose={() => setAdjustingBalance(false)}
          />
        )}
      </Modal>

      <Modal open={switchingBook} title="Trocar de conta" onClose={() => setSwitchingBook(false)}>
        {switchingBook && (
          <BookSheet
            activeBook={activeBook}
            business={business}
            users={Object.values(session.fullState.value.users)}
            localUserId={session.localUserId.value}
            onPick={pickBook}
            onCreate={() => {
              setSwitchingBook(false);
              setCreatingBusiness(true);
            }}
            onClose={() => setSwitchingBook(false)}
          />
        )}
      </Modal>

      <Modal
        open={creatingBusiness}
        title="Criar conta comercial"
        onClose={() => setCreatingBusiness(false)}
      >
        {/* Montada só enquanto aberta: fechar descarta as escolhas pela metade. */}
        {creatingBusiness && (
          <BusinessWizard
            onCreate={books.createBusiness}
            onClose={() => setCreatingBusiness(false)}
            hubPaired={sync.link.value !== null}
          />
        )}
      </Modal>

      <Modal open={migrationOpen} title="Migrar cartões" onClose={closeMigration}>
        {/* Montada só enquanto aberta: fechar descarta as escolhas pela metade. */}
        {migrationOpen && (
          <MigrationSheet
            state={state}
            onMigrate={(choices) => cards.migrate(choices)}
            onDefer={closeMigration}
            onExport={onExport}
            onReload={() => session.reload()}
            onDone={() => setFixingCards(false)}
          />
        )}
      </Modal>

      <Modal open={confirming !== null} title="Confirmar valor" onClose={() => setConfirming(null)}>
        {confirming !== null && (
          <ConfirmSheet
            key={confirming.id}
            record={confirming}
            today={today}
            onConfirm={(actual) => {
              const id = confirming.id;
              setConfirming(null);
              void store.confirm(id, actual).catch(ignoreHandled);
            }}
            onAdjust={() => {
              const record = confirming;
              setConfirming(null);
              setSeriesOf(record);
            }}
            onClose={() => setConfirming(null)}
          />
        )}
      </Modal>

      {/*
        Este Modal tem que ficar DEPOIS do de lançamento: os efeitos rodam na ordem do JSX, e o
        `close()` do lançamento (que devolve o foco) precisa rodar antes do `showModal()` deste.
      */}
      <Modal
        open={seriesOf !== null}
        title={seriesTitle(
          seriesOf === null ? undefined : state.recurrences[seriesOf.recurrenceId ?? ""],
        )}
        onClose={() => setSeriesOf(null)}
      >
        {/* Montada só enquanto aberta: fechar descarta as escolhas pela metade. */}
        {seriesOf !== null && (
          <SeriesSheet
            key={seriesOf.id}
            state={state}
            record={seriesOf}
            today={today}
            paymentMethods={pickableMethods}
            onSave={(change) => {
              // O reajuste é gravado na série, e não na ocorrência aberta.
              if (change.readjust !== null) return recurrence.adjustSeries(change.readjust);
              return change.scope === "following"
                ? recurrence.editFollowing(seriesOf.id, change.draft, change.extras)
                : store.edit(seriesOf.id, change.draft);
            }}
            onRemoveAdjustment={(id) => {
              void recurrence.removeAdjustment(id).catch(ignoreHandled);
            }}
            onClose={() => setSeriesOf(null)}
          />
        )}
      </Modal>

      {/*
        Depois dos modais acima pelo mesmo motivo da ordem dos efeitos. Montado
        só enquanto aberto, com `key` do movimento: trocar de movimento remonta
        o sheet e os `useState` releem as props.
      */}
      <Modal
        open={reserveSheet !== null}
        title={reserveSheetTitle(reserveSheet)}
        onClose={closeReserveSheet}
      >
        {reserveSheet?.kind === "deposit" && sheetReserve !== null && (
          <DepositSheet
            key={reserveSheet.editing?.id ?? "novo"}
            state={state}
            reserve={sheetReserve}
            today={today}
            editing={reserveSheet.editing}
            onSubmit={(input, setRecurring) => {
              const { reserveId, editing: movement } = reserveSheet;
              closeReserveSheet();
              const write =
                movement === null
                  ? reserves.deposit(input.reserveId ?? reserveId, input, setRecurring)
                  : reserves.editMovement(movement.id, { ...input, reason: null });
              void write.catch(ignoreHandled);
            }}
            onDelete={() => {
              const movement = reserveSheet.editing;
              closeReserveSheet();
              if (movement !== null) void reserves.removeMovement(movement.id).catch(ignoreHandled);
            }}
            onClose={closeReserveSheet}
          />
        )}
        {reserveSheet?.kind === "withdraw" && sheetReserve !== null && (
          <WithdrawSheet
            key={reserveSheet.editing?.id ?? "novo"}
            state={state}
            reserve={sheetReserve}
            today={today}
            editing={reserveSheet.editing}
            onSubmit={(input) => {
              const { reserveId, editing: movement } = reserveSheet;
              closeReserveSheet();
              const write =
                movement === null
                  ? reserves.withdraw(input.reserveId ?? reserveId, input)
                  : reserves.editMovement(movement.id, input);
              void write.catch(ignoreHandled);
            }}
            onDelete={() => {
              const movement = reserveSheet.editing;
              closeReserveSheet();
              if (movement !== null) void reserves.removeMovement(movement.id).catch(ignoreHandled);
            }}
            onClose={closeReserveSheet}
          />
        )}
      </Modal>

      {/*
        Por último, pelo mesmo motivo da ordem dos efeitos. Montado só enquanto
        aberto, com `key` da reserva: abrir outra remonta o formulário e os
        `useState` releem as props. Criar fecha e fica na lista; editar fecha e
        fica no detalhe; excluir fecha e volta para a lista, já que o detalhe
        ficaria vazio.
      */}
      <Modal
        open={reserveForm !== null}
        title={reserveFormTitle}
        onClose={() => setReserveForm(null)}
      >
        {reserveForm !== null && !formReserveGone && (
          <ReserveForm
            key={reserveForm.id ?? "nova"}
            state={state}
            today={today}
            editing={reserveForm.id === null ? null : (reservesById[reserveForm.id] ?? null)}
            initialKind={reserveForm.initialKind}
            initialStep={reserveForm.initialStep}
            onSubmit={(input) => {
              const id = reserveForm.id;
              setReserveForm(null);
              const write =
                id === null ? reserves.create(input, today) : reserves.edit(id, input, today);
              void write.catch(ignoreHandled);
            }}
            onDelete={() => {
              const id = reserveForm.id;
              setReserveForm(null);
              if (place.screen === "reserve") back();
              if (id !== null) void reserves.remove(id, today).catch(ignoreHandled);
            }}
            onCancel={() => setReserveForm(null)}
          />
        )}
      </Modal>

      {/*
        Bem e dívida por último, pelo mesmo motivo da ordem dos efeitos. Montados só
        enquanto abertos, com `key` da linha: abrir outra remonta o sheet e os
        `useState` releem as props. O sheet espera a gravação e só então fecha: falhou,
        ele continua aberto com o motivo e as escolhas.
      */}
      <Modal
        open={assetSheet !== null}
        title={assetSheet?.editing ? "Editar bem" : "Novo bem"}
        onClose={() => setAssetSheet(null)}
      >
        {assetSheet !== null && !assetGone && renderAssetSheet(assetSheet)}
      </Modal>

      <Modal
        open={debtSheet !== null}
        title={debtSheet?.editing ? "Editar dívida" : "Nova dívida"}
        onClose={() => setDebtSheet(null)}
      >
        {debtSheet !== null && !debtGone && renderDebtSheet(debtSheet)}
      </Modal>
    </div>
  );
}
