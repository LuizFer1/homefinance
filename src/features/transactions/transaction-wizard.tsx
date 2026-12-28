import { useEffect, useRef, useState } from "preact/hooks";
import { cardDetail, isCreditCard } from "../../domain/cards/card";
import type { Ulid } from "../../domain/ids/ulid";
import { type CategoryIndex, suggestCategory } from "../../domain/import/suggest-category";
import type { Category, CategoryDraft } from "../../domain/model/category";
import type { PaymentMethod, PaymentMethodDraft } from "../../domain/model/payment-method";
import {
  FREQUENCY_LABELS,
  OFFERED_FREQUENCIES,
  type RecurrenceFrequency,
  type RecurrenceRule,
  SCHEDULE_TYPE_LABELS,
  SCHEDULE_TYPES,
  type ScheduleType,
  VARIABLE_COPY,
} from "../../domain/model/recurrence";
import {
  REPORT_STATES,
  type ReportState,
  type Transaction,
  type TransactionDraft,
  type TransactionKind,
} from "../../domain/model/transaction";
import { appendKey, digitsOf, maskDigits, minorOf, onlyDigits } from "../../domain/money/mask";
import { dayMonth } from "../../domain/projections/periods";
import {
  type InstallmentPosition,
  installmentPlan,
  installmentRule,
  MAX_INSTALLMENTS,
  maxInstallmentsFor,
  type PlannedInstallment,
  splitInstallments,
} from "../../domain/recurrence/installments";
import { isDayStep } from "../../domain/recurrence/schedule";
import { nextOccurrences } from "../../domain/recurrence/upcoming";
import { offersCashback } from "../../domain/transactions/cashback";
import { NewCardButton, QuickCardSheet } from "../cards/quick-card-sheet";
import { Icon } from "../icons/icon";
import { MiniAvatar } from "../profile/avatar-view";
import { RegistryWizard } from "../registry/registry-wizard";
import { ignoreHandled } from "../session/session";
import { Button } from "../ui/button";
import { RadioChip } from "../ui/chip";
import { DateButton, DateChips } from "../ui/date-field";
import { FIELD_SHEET, HINT, LABEL } from "../ui/field";
import { Field, focusField } from "../ui/form-field";
import { HoldToDelete } from "../ui/hold-button";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { MoneyKeypad } from "../ui/money-keypad";
import { Progress } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { StepCarets } from "../ui/step-carets";
import { Toggle } from "../ui/toggle";
import { useSwipeNav } from "../ui/use-swipe-nav";
import { amountFontClass } from "./amount-size";
import { CategoryTile, MethodRow } from "./choice-tiles";
import { firstDetailsProblem } from "./details-validation";
import { type EditScope, SeriesScopeChoice, type SeriesScopeSummary } from "./series-scope-choice";

export interface TransactionWizardProps {
  /** Registro em edição, ou null para criação. Montado com `key` pelo App. */
  editing: Transaction | null;
  /**
   * `recurrence` é a regra de série pedida na criação; null = lançamento avulso.
   * `scope` só vem na edição de ocorrência em que a escolha foi feita.
   */
  onSubmit: (draft: TransactionDraft, recurrence: RecurrenceRule | null, scope?: EditScope) => void;
  /**
   * Só em ocorrência de série que admite "este e os próximos": diz, para o
   * rascunho a salvar, o que mudaria na série, ou null para salvar direto.
   */
  askScope?: (draft: TransactionDraft) => SeriesScopeSummary | null;
  onCancel: () => void;
  today: string;
  /** Tipo pré-selecionado na criação. Ignorado na edição, onde o registro manda. */
  initialKind?: TransactionKind;
  /**
   * Abre a etapa "Repetir" já em "Repetir todo mês". Para quem chega de um convite do
   * tipo "Cadastrar salário"; ignorado na edição, que não mexe na regra da série.
   */
  initialRepeats?: boolean;
  /**
   * Rascunho vindo do lançamento rápido ("Outra frequência"): abre já preenchido na
   * etapa "Repetir", com a repetição ligada. Ignorado na edição.
   */
  initialDraft?: TransactionDraft;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  /** Só na edição: segurar a lixeira do cabeçalho exclui o lançamento. */
  onDelete?: () => void;
  /** Autor do registro em edição ("Criado por Luiz"). */
  author?: { name: string; color: string } | null;
  /**
   * Grava uma categoria nova (a escrita do cadastro). Presente, a grade de categorias oferece
   * "Nova": o cadastro abre no lugar do formulário, já com o tipo do lançamento, e volta com a
   * categoria criada marcada. Valor e descrição digitados vivem neste componente e não se perdem.
   */
  onCreateCategory?: (draft: CategoryDraft) => Promise<Category>;
  /** Só em ocorrência de série: abre o "Ajustar repetição" (valor, dia, forma, fim). */
  onAdjustRecurrence?: () => void;
  /**
   * Índice descrição → categoria do histórico (o mesmo da importação de PDF).
   * Sem ele não há sugestão: o formulário funciona igual.
   */
  categoryIndex?: CategoryIndex;
  /**
   * Grava um cartão de crédito novo (a escrita do cadastro). Presente, o passo de
   * pagamento oferece "Novo cartão de crédito" e seleciona o cartão salvo.
   */
  onCreateCard?: (draft: PaymentMethodDraft) => Promise<PaymentMethod>;
  /** Só na edição: qual parcela é o registro ("Parcela 3 de 10", em leitura). */
  installment?: InstallmentPosition | null;
}

/**
 * Criação tem etapa própria de recorrência; edição não — mudar a regra da série
 * (frequência, dia, data final) não é o mesmo que editar uma ocorrência, e
 * misturar os dois no mesmo fluxo esconderia qual decisão o usuário está tomando.
 * Os dados que a série copia (categoria, valor...) vão para ela só pela escolha
 * "Este e os próximos" ao salvar.
 */
//
// "Repetir" é a última: parcelar depende do valor já digitado e é a decisão que
// muda quantos lançamentos o botão final vai criar.
const CREATE_STEPS = ["Dados", "Categoria", "Pagamento", "Repetir"] as const;
const EDIT_STEPS = ["Dados", "Categoria", "Pagamento"] as const;
const INSTALLED_STEPS = ["Dados", "Categoria", "Pagamento", "Parcelas"] as const;

// Sem `tone`: na prancha o segmentado de tipo usa o mesmo realce `accent` dos outros.
const KINDS = [
  { value: "expense", label: "Despesa" },
  { value: "income", label: "Receita" },
] as const;

// O título do sheet é fixo (a ação); o nome da etapa mora só no `aria-label` de cada
// segmento do `Progress`. Um título que muda a cada etapa fazia este sheet seguir uma
// regra diferente de todos os outros.

/**
 * Parcelar e repetir são exclusivos: juntos permitiriam parcelamento com valor
 * variável ou data final própria, combinações sem sentido. As parcelas vivem no
 * passo Pagamento; aqui só resta repetir ou não.
 */
type RepeatMode = "once" | "repeats";

const REPEAT_HINTS: Record<RepeatMode, string> = {
  once: "Acontece uma vez só.",
  repeats: "Gera as próximas vezes sozinho.",
};

/** Como o lançamento entra nas contas; `counts` é a ausência de `reportState`. */
type CountMode = "counts" | ReportState;

function countModeOf(source: Pick<TransactionDraft, "reportState"> | null): CountMode {
  const state = source?.reportState ?? "";
  return (REPORT_STATES as readonly string[]).includes(state) ? (state as ReportState) : "counts";
}

const COUNT_OPTIONS: readonly { value: CountMode; label: string }[] = [
  { value: "counts", label: "Sim" },
  { value: "transfer", label: "Transferência" },
  { value: "hidden", label: "Não mostrar" },
];

const COUNT_HINTS: Record<CountMode, string> = {
  counts: "Entra no saldo, na receita ou na despesa e nos gráficos.",
  transfer: "Movimento entre contas suas, como pagar a fatura. Não é receita nem despesa.",
  hidden: "Continua na lista, mas fica fora de saldo, gráficos e relatórios.",
};

/** Rótulo curto da tag do cashback: de onde ele foi liberado. */
const CASHBACK_SOURCE: Record<string, string> = {
  credit: "liberado pelo crédito",
  debit: "liberado pelo débito",
};

/**
 * Formulário de lançamento em etapas.
 *
 * A wizard guarda o rascunho inteiro e emite **um único submit**, no fim. Isso não
 * é preferência de estilo: a regra do cashback depende de dois eixos que vivem em
 * etapas diferentes — o tipo do lançamento e a forma de pagamento. Com submit por
 * etapa, voltar e trocar para receita deixaria de limpar o cashback, que é
 * exatamente o dado sujo permanente que a regra existe para prevenir.
 */
export function TransactionWizard({
  editing,
  onSubmit,
  onCancel,
  today,
  initialKind,
  initialRepeats = false,
  initialDraft,
  categories,
  paymentMethods,
  onDelete,
  author,
  onCreateCategory,
  onAdjustRecurrence,
  categoryIndex,
  onCreateCard,
  askScope,
  installment,
}: TransactionWizardProps) {
  // Na criação o rascunho recebido ocupa o lugar do registro em edição, só como valor
  // inicial dos campos: `editing` segue nulo e é ele que decide criar ou editar.
  const seed = editing ?? initialDraft ?? null;
  const [step, setStep] = useState(
    editing === null && initialDraft !== undefined ? CREATE_STEPS.length - 1 : 0,
  );
  // Rascunho à espera de "só este / este e os próximos". A escolha substitui o
  // formulário (como o cadastro de cartão) e "Voltar" devolve tudo como estava.
  const [pending, setPending] = useState<{
    draft: TransactionDraft;
    summary: SeriesScopeSummary;
  } | null>(null);
  // Sheet do cartão no lugar do formulário (não por cima): o rascunho do lançamento
  // vive nos estados deste componente e sobrevive a abrir e fechar o cadastro.
  const [creatingCard, setCreatingCard] = useState(false);
  // Idem para a categoria nova: o cadastro ocupa o lugar do formulário, não o fecha.
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [description, setDescription] = useState(seed?.description ?? "");
  // Dígitos, não texto formatado: a máscara é quem decide como o número aparece.
  const [amount, setAmount] = useState(seed === null ? "" : String(seed.amountMinor));
  // O teclado do app recolhe com o foco na Descrição, para não empilhar com o do
  // sistema; tocar no valor o traz de volta.
  const [keypadOpen, setKeypadOpen] = useState(true);
  // Na edição o registro manda; na criação, o botão que abriu o sheet.
  const [kind, setKind] = useState<TransactionKind>(seed?.kind ?? initialKind ?? "expense");
  const [occurredOn, setOccurredOn] = useState(seed?.occurredOn ?? today);
  const [categoryId, setCategoryId] = useState<Ulid | null>(seed?.categoryId ?? null);
  const [paymentMethodId, setPaymentMethodId] = useState<Ulid | null>(
    seed?.paymentMethodId ?? null,
  );
  const [cashback, setCashback] = useState(
    editing?.cashbackMinor == null ? "" : String(editing.cashbackMinor),
  );
  // Série só na criação: editar ocorrência materializada não reescreve a regra.
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(
    editing === null && (initialRepeats || initialDraft !== undefined) ? "repeats" : "once",
  );
  // 1 é à vista. O valor guardado é a escolha; o que vale é limitado ao total e à
  // forma de pagamento (`installmentCount`), sem apagar a escolha.
  const [installmentsChoice, setInstallmentsChoice] = useState(1);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("monthly");
  const [scheduleType, setScheduleType] = useState<ScheduleType>("dayOfMonth");
  const [scheduleN, setScheduleN] = useState(() => Number(occurredOn.slice(8, 10)) || 1);
  const [variable, setVariable] = useState(false);
  const [hasEnd, setHasEnd] = useState(false);
  const [endOn, setEndOn] = useState(today);
  // Valor que esta versão não conhece (vindo do sync) aparece como "Conta", que é
  // como ele é tratado; e só é regravado se o usuário escolher outra opção.
  const initialCount = countModeOf(editing);
  // A escolha parte também do rascunho de "Outra frequência", mas `initialCount` não: o
  // rascunho ainda não está gravado, e igualar os dois faria o envio achar que nada mudou.
  const [countMode, setCountMode] = useState<CountMode>(() => countModeOf(seed));
  // Um erro por campo, desenhado sob o próprio campo: depois do teclado ele ficava
  // abaixo da dobra e "Continuar" parecia travado.
  const [amountError, setAmountError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  // `n` faz um segundo toque no mesmo campo culpado levar o foco de novo.
  const [focusRequest, setFocusRequest] = useState<{ id: string; n: number } | null>(null);
  // Sugestão dispensada, por categoria: mudar a descrição para outra loja pode
  // sugerir outra categoria, e essa o usuário ainda não viu.
  const [dismissedSuggestion, setDismissedSuggestion] = useState<Ulid | null>(null);
  // "Mais opções" da etapa Pagamento (Nas contas e cashback): aberto de saída só quando a
  // edição já traz um valor fora do padrão, para ele não ficar escondido de quem o conferiria.
  const [moreOpen, setMoreOpen] = useState(
    editing !== null && (initialCount !== "counts" || editing.cashbackMinor != null),
  );

  const selectedMethod = paymentMethods.find((method) => method.id === paymentMethodId) ?? null;
  const showsCashback = offersCashback(selectedMethod?.kind ?? null, kind);
  const canConfigureRecurrence = editing === null;
  // "Repetir" só existe na criação e vem por último, então não desloca os outros.
  const categoryStep = 1;
  const paymentStep = 2;
  const recurrenceStep = 3;

  /*
    Filtra pelo tipo do lançamento, e o filtro é reativo: trocar de despesa para
    receita na etapa 1 troca a grade da categoria. "Salário" oferecido numa
    despesa é a razão de `kind` existir na categoria.

    A escolha já feita **não** é limpa ao trocar o tipo — isso apagaria em
    silêncio uma decisão do usuário por causa de um toque no segmento. Ela é
    reanexada à grade: sem isso a grade a trataria como referência morta e a
    rotularia "Categoria removida", que seria mentira.
  */
  const offered = categories.filter(
    (category) => category.kind === kind || category.kind === "both",
  );
  const chosenCategory = categories.find((category) => category.id === categoryId) ?? null;
  const categoryItems =
    chosenCategory !== null && !offered.some((category) => category.id === chosenCategory.id)
      ? [...offered, chosenCategory]
      : offered;
  /*
    Só aparece enquanto não há categoria escolhida e nunca é gravada sozinha:
    quem decide é o toque em "Usar". Escolha já feita (inclusive a de uma edição)
    não é substituída. Precisa servir ao tipo atual: a grade oferecida é quem
    sabe se a categoria serve a ele.
  */
  const suggestedId =
    categoryIndex === undefined || categoryId !== null
      ? null
      : suggestCategory(categoryIndex, description, kind);
  const suggestedCategory =
    suggestedId === null || suggestedId === dismissedSuggestion
      ? null
      : (offered.find((category) => category.id === suggestedId) ?? null);
  const suggestionChip =
    suggestedCategory === null ? null : (
      <div
        class="flex items-center gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-3"
        data-testid="category-suggestion"
      >
        <Icon name="sparkle" size={16} class="shrink-0 text-accent" />
        <p class="min-w-0 flex-1 text-sm">
          Sugestão: <span class="font-semibold">{suggestedCategory.name}</span>
        </p>
        <button
          type="button"
          onClick={() => setCategoryId(suggestedCategory.id)}
          class="hf-press rounded-md px-2 py-1 text-[13px] font-semibold text-accent"
        >
          Usar
        </button>
        <button
          type="button"
          aria-label="Dispensar sugestão"
          onClick={() => setDismissedSuggestion(suggestedCategory.id)}
          class="hf-press grid size-7 place-items-center rounded-md text-muted"
        >
          <Icon name="x" size={14} />
        </button>
      </div>
    );
  const categoryIsDead = categoryId !== null && chosenCategory === null;
  const methodIsDead = paymentMethodId !== null && selectedMethod === null;

  const trimmed = description.trim();
  // Valor inválido deixou de ser estado possível: a máscara só admite dígitos.
  const amountMinor = minorOf(amount);
  const detailsValid = firstDetailsProblem(amountMinor, description) === null;
  const clampedN = Math.min(31, Math.max(1, Math.trunc(scheduleN) || 1));
  // Mudar o valor depois de escolher as vezes não pode deixar parcela de zero
  // centavo: o número efetivo é limitado pelo total, sem apagar a escolha.
  const canSplit = amountMinor >= 2;
  const maxInstallments = canSplit ? maxInstallmentsFor(amountMinor) : 1;
  // Dinheiro, Pix e débito não parcelam: a escolha some e volta a 1x (a prévia
  // e o submit leem a contagem efetiva, nunca o estado cru).
  // Receita também não parcela: "Parcelas 1× À vista" numa venda lia como se o cliente pagasse
  // em vezes, e o atalho de cartão novo só serve a quem paga.
  const offersInstallments =
    canConfigureRecurrence &&
    kind === "expense" &&
    (selectedMethod === null ||
      selectedMethod.kind === "credit" ||
      selectedMethod.kind === "other");
  const installmentCount = offersInstallments
    ? Math.min(MAX_INSTALLMENTS, maxInstallments, Math.max(1, installmentsChoice))
    : 1;
  const parcelled = installmentCount > 1;
  const split = parcelled && canSplit ? splitInstallments(amountMinor, installmentCount) : null;
  // Parcelado, a última etapa deixa de ser "Repetir" (as parcelas já se repetem todo mês) e
  // vira a prévia das parcelas: o número de etapas é o mesmo, só o nome e o conteúdo mudam.
  const steps: readonly string[] = !canConfigureRecurrence
    ? EDIT_STEPS
    : parcelled
      ? INSTALLED_STEPS
      : CREATE_STEPS;
  // Depois de "Dados", o resto não bloqueia: repetir, categoria e pagamento são opcionais.
  const maxReachable = detailsValid ? steps.length - 1 : 0;

  /**
   * Marca o campo culpado (valor primeiro, a ordem da tela), leva o foco a ele e
   * devolve `false`. O foco roda depois da pintura (efeito), porque ao validar do
   * fim do assistente a etapa 1 ainda nem está montada.
   */
  function validateDetails(): boolean {
    const problem = firstDetailsProblem(amountMinor, description);
    setAmountError(problem?.field === "amount" ? problem.message : null);
    setDescriptionError(problem?.field === "description" ? problem.message : null);
    if (problem === null) return true;
    setFocusRequest((current) => ({ id: problem.field, n: (current?.n ?? 0) + 1 }));
    return false;
  }

  useEffect(() => {
    if (focusRequest !== null) focusField(focusRequest.id);
  }, [focusRequest]);

  const stepBox = useRef<HTMLDivElement>(null);
  // "Outra frequência" abre direto na etapa Repetir, com o sheet herdando a rolagem do
  // lançamento rápido: sem voltar ao topo, o título e a etapa ficavam cortados acima. O foco
  // vai à opção marcada, e não à primeira: num grupo de rádios, focar outra faria a primeira
  // seta do teclado trocar a escolha.
  useEffect(() => {
    if (editing !== null || initialDraft === undefined) return;
    const body = stepBox.current?.closest<HTMLElement>("[data-sheet-body]");
    if (body) body.scrollTop = 0;
    const target =
      stepBox.current?.querySelector<HTMLElement>("input:checked") ??
      stepBox.current?.querySelector<HTMLElement>(
        "input:not([disabled]), button:not([disabled]), select",
      );
    target?.focus({ preventScroll: true });
  }, []);

  /** Mexer no valor tira o erro dele na hora, sem pedir novo toque em "Continuar". */
  function changeAmount(next: string | ((current: string) => string)) {
    setAmount(next);
    setAmountError(null);
  }

  /**
   * Teclado físico (desktop): dígitos e Backspace na etapa do valor vão para o
   * valor, menos quando o foco está num campo de texto. Sem isso o teclado do app
   * seria o único jeito de digitar, e a Descrição engoliria os números.
   */
  function handleKeyDown(event: KeyboardEvent) {
    if (step !== 0 || event.ctrlKey || event.metaKey || event.altKey) return;
    // Só campos de texto ficam com as teclas; rádio e checkbox (Despesa/Receita
    // depois de tocados) não digitam nada e não podem calar o teclado físico.
    const target = event.target as HTMLInputElement | null;
    if (target?.tagName === "TEXTAREA") return;
    if (target?.tagName === "INPUT" && !["radio", "checkbox", "button"].includes(target.type)) {
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      changeAmount((current) => onlyDigits(current.slice(0, -1)));
      return;
    }
    if (!/^[0-9]$/.test(event.key)) return;
    event.preventDefault();
    changeAmount((current) => appendKey(current, event.key));
  }

  /**
   * Enter num campo de texto avança de etapa em vez de enviar o formulário: o
   * envio nativo gravaria o lançamento já na primeira etapa, sem categoria nem
   * pagamento. Na última etapa o Enter envia, como o botão.
   */
  function handleEnter(event: KeyboardEvent) {
    const target = event.target as HTMLInputElement | null;
    if (event.key !== "Enter" || target?.tagName !== "INPUT" || target.type !== "text") return;
    if (step >= steps.length - 1) return;
    event.preventDefault();
    goTo(step + 1);
  }

  /** Forma que não parcela zera a escolha: voltar ao crédito não ressuscita o 10x. */
  function selectMethod(id: Ulid | null) {
    const next = paymentMethods.find((method) => method.id === id);
    if (next !== undefined && next.kind !== "credit" && next.kind !== "other") {
      setInstallmentsChoice(1);
    }
    setPaymentMethodId(id);
  }

  function goTo(index: number) {
    // Sair da etapa 1 valida na hora, com o erro junto do campo. Validar só no
    // fim mostraria o problema a duas telas de distância de onde ele nasceu.
    if (step === 0 && index > 0 && !validateDetails()) return;
    setDir(index < step ? "back" : "next");
    setStep(index);
  }

  function recurrenceInput(): RecurrenceRule {
    // Semanal/quinzenal ignoram "Quando"/"Dia": grava o padrão, não o que sobrou
    // de uma escolha feita antes de trocar a frequência.
    const byDays = isDayStep(frequency);
    return {
      frequency,
      scheduleType: byDays ? "dayOfMonth" : scheduleType,
      scheduleN: byDays ? Number(occurredOn.slice(8, 10)) || 1 : clampedN,
      endOn: hasEnd ? endOn : null,
      variable,
    };
  }

  function recurrenceForSubmit(): RecurrenceRule | null {
    if (!canConfigureRecurrence) return null;
    // A store recalcula a regra a partir de `installments`; mandar a regra
    // completa mantém o contrato de `onSubmit` para quem só lê a regra.
    if (parcelled) {
      return { ...installmentRule(occurredOn, installmentCount), installments: installmentCount };
    }
    return repeatMode === "repeats" ? recurrenceInput() : null;
  }

  function handleSubmit(event: Event) {
    event.preventDefault();
    if (!validateDetails()) {
      setStep(0);
      return;
    }

    const draft: TransactionDraft = {
      kind,
      description: trimmed,
      amountMinor,
      currency: "BRL",
      categoryId,
      paymentMethodId,
      // A limpeza acontece aqui, no draft, e não escondendo o campo. Um cashback
      // pendurado numa despesa em dinheiro seria dado sujo permanente: invisível
      // na tela, presente no export, replicado pelo sync.
      // Campo vazio continua sendo `null`, não zero: "não houve cashback" e
      // "voltou R$ 0,00" são coisas diferentes, e o banco guarda as duas.
      cashbackMinor: showsCashback && cashback !== "" ? minorOf(cashback) : null,
      occurredOn,
      // Avulso: a série e a competência só entram pela materialização.
      recurrenceId: editing?.recurrenceId ?? null,
      occurrenceKey: editing?.occurrenceKey ?? null,
      // Salvar uma estimativa pelo assistente é confirmá-la, mesmo sem mudar
      // o valor: abrir e salvar é um ato deliberado, e deixá-la estimada
      // depois de mexer na data seria um limbo sem explicação.
      ...(editing?.estimated === true ? { estimated: false } : {}),
      // Só quando mudou: criar sem escolher não grava a coluna, e abrir e salvar
      // uma linha com valor futuro não o apaga.
      ...(countMode !== initialCount
        ? { reportState: countMode === "counts" ? null : countMode }
        : {}),
    };
    // Só pergunta se algum campo que a série também guarda mudou; data, "Nas
    // contas" ou confirmar a estimativa gravam direto.
    const summary = editing === null || askScope === undefined ? null : askScope(draft);
    if (summary !== null) {
      setPending({ draft, summary });
      return;
    }
    onSubmit(draft, recurrenceForSubmit());
  }

  const isLast = step === steps.length - 1;
  const swipe = useSwipeNav({
    screens: steps,
    screen: steps[step] ?? "Dados",
    enabled: true,
    onChange: (label) => goTo(steps.indexOf(label)),
  });
  // O arraste do app inteiro mora no <main>: sem parar a propagação, arrastar o
  // sheet trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };
  const upcoming = nextOccurrences(
    {
      startOn: occurredOn,
      frequency,
      scheduleType,
      scheduleN: clampedN,
      endOn: hasEnd ? endOn : null,
    },
    4,
  );
  // Texto que o valor mostra; o corpo da fonte desce por degraus conforme o comprimento.
  const amountShown = amount === "" ? "0,00" : maskDigits(amount);
  const amountTone = kind === "income" ? "text-income-fg" : "";

  if (pending !== null) {
    return (
      <SeriesScopeChoice
        summary={pending.summary}
        onChoose={(scope) => onSubmit(pending.draft, null, scope)}
        onBack={() => setPending(null)}
      />
    );
  }

  if (creatingCategory && onCreateCategory !== undefined) {
    return (
      <RegistryWizard
        entity="category"
        editing={null}
        existingNames={categories.map((category) => category.name)}
        initialKind={kind}
        onSubmit={(draft) => {
          // Só marca e volta quando a escrita deu certo: se falhar, o cadastro continua aberto
          // (a falha já aparece na faixa de erro do app) e nada é marcado por engano.
          onCreateCategory(draft as CategoryDraft)
            .then((created) => {
              setCategoryId(created.id);
              setCreatingCategory(false);
            })
            .catch(ignoreHandled);
        }}
        onCancel={() => setCreatingCategory(false)}
      />
    );
  }

  if (creatingCard && onCreateCard !== undefined) {
    return (
      <QuickCardSheet
        existingNames={paymentMethods.map((method) => method.name)}
        onCreate={onCreateCard}
        onCreated={(card) => {
          setPaymentMethodId(card.id);
          setCreatingCard(false);
        }}
        onCancel={() => setCreatingCard(false)}
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        handleEnter(event);
        handleKeyDown(event);
      }}
      class="flex flex-col"
    >
      <SheetHeader
        title={editing === null ? "Novo lançamento" : "Editar lançamento"}
        onClose={onCancel}
        actions={
          editing !== null && onDelete !== undefined ? (
            <HoldToDelete label={`Excluir ${editing.description}`} onConfirm={onDelete} />
          ) : undefined
        }
      />

      <div class="mt-5 short:mt-4 shorter:mt-3">
        <Progress
          steps={steps}
          current={step}
          maxReachable={maxReachable}
          onGo={goTo}
          aside={<StepCarets current={step} maxReachable={maxReachable} onGo={goTo} />}
        />
      </div>

      {/*
        A `key` é o que faz a etapa remontar, e a remontagem é o que dispara a
        animação de entrada. Sem ela o Preact reaproveitaria o nó e a troca
        continuaria instantânea.
      */}
      <div
        class="touch-pan-y"
        onPointerDown={stop(swipe.onPointerDown)}
        onPointerMove={stop(swipe.onPointerMove)}
        onPointerUp={stop(swipe.onPointerUp)}
        onPointerCancel={stop(swipe.onPointerCancel)}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        <div key={step} ref={stepBox} data-dir={dir} class="hf-step mt-5 short:mt-4 shorter:mt-3">
          {step === 0 && (
            <>
              <Segmented
                name="kind"
                legend="Tipo"
                options={KINDS}
                value={kind}
                onChange={setKind}
              />

              {/*
              Valor em grupo e não em <input>: quem digita é o teclado do app, e o
              <output> anuncia o número mascarado. O cursor é só desenho.
            */}
              <Field
                id="amount"
                label="Valor"
                error={amountError}
                class="mt-4 py-2.5 text-center short:mt-3 short:py-1 shorter:mt-1 shorter:py-0"
                labelClass="mb-0"
                errorClass="mt-0 justify-center leading-4"
              >
                {(control) => (
                  <>
                    {/* biome-ignore lint/a11y/useSemanticElements: fieldset quebraria o alinhamento do valor */}
                    <div role="group" aria-label="Valor" class="mt-1.5">
                      <button
                        {...control}
                        type="button"
                        aria-label="Mostrar teclado"
                        aria-expanded={keypadOpen}
                        onClick={() => setKeypadOpen(true)}
                        class={`hf-num inline-flex items-baseline justify-center gap-1.5 bg-transparent
                    max-w-full font-bold tracking-[-0.03em] ${amountFontClass(amountShown)} leading-[1.1] ${amountTone}`}
                      >
                        <span aria-hidden="true" class="text-[0.6em] font-medium text-muted">
                          R$
                        </span>
                        <span aria-hidden="true" class={amount === "" ? "text-muted" : ""}>
                          {amountShown}
                        </span>
                        <span
                          aria-hidden="true"
                          class="ml-0.5 inline-block h-[0.85em] w-[3px] translate-y-[0.1em] self-center bg-accent"
                        />
                      </button>
                      <output aria-live="polite" class="sr-only">
                        {amount === "" ? "" : `R$ ${maskDigits(amount)}`}
                      </output>
                    </div>
                  </>
                )}
              </Field>

              <Field
                id="description"
                label="Descrição"
                error={descriptionError}
                class="mt-4 shorter:mt-3"
              >
                {(control) => (
                  <div
                    class="flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-surface-2 px-4
                    shadow-[inset_0_0_0_1px_var(--color-divider)] transition-shadow duration-150
                    focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]
                    has-[[aria-invalid=true]]:shadow-[inset_0_0_0_2px_var(--color-danger)]"
                  >
                    <Icon name="pencil-simple" size={18} class="text-muted" />
                    <input
                      {...control}
                      name="description"
                      type="text"
                      autocomplete="off"
                      placeholder="Mercado, aluguel, salário..."
                      class="min-w-0 flex-1 bg-transparent py-3 text-base font-medium outline-none
                      placeholder:text-muted focus-visible:outline-none"
                      value={description}
                      onFocus={() => setKeypadOpen(false)}
                      onInput={(event) => {
                        setDescription(event.currentTarget.value);
                        setDescriptionError(null);
                      }}
                    />
                  </div>
                )}
              </Field>

              {suggestionChip !== null && <div class="mt-4">{suggestionChip}</div>}

              {/*
                Autor e "Mais campos" dividem uma linha só: em linhas separadas a última fileira do
                teclado descia 20px para baixo do rodapé em 360x800 (#142, regressão do #156/#159).
                O autor trunca no que sobra ao lado do link; o contador e as setas ficam de fora
                dela, como pede a #156 (LAN-9). O link tem 44px de toque mas `-my-2` tira 16px da
                linha: a conta de "cabe acima do rodapé" se mede contra a borda do rodapé fixo, não
                contra o topo do botão, e com a linha de 44px o teclado ainda descia 31px em 360x776.
              */}
              {editing !== null && (
                <div class="mt-2 flex min-w-0 items-center gap-3">
                  {author != null && (
                    <p class="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted">
                      <MiniAvatar name={author.name} color={author.color} />
                      <span class="min-w-0 truncate">Criado por {author.name}</span>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => goTo(1)}
                    class="hf-press -my-2 ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2
                      text-[13px] font-semibold text-accent hover:bg-fg/[0.06]"
                  >
                    Mais campos
                    <Icon name="caret-right" size={14} />
                  </button>
                </div>
              )}

              {keypadOpen && (
                <div class={editing === null ? "mt-4 shorter:mt-2" : "mt-2"}>
                  <MoneyKeypad digits={amount} onDigits={changeAmount} compact={editing !== null} />
                </div>
              )}

              {editing?.recurrenceId != null && (
                <p class={`${HINT} flex items-center gap-1.5`}>
                  <Icon name="repeat" size={14} />
                  {askScope === undefined
                    ? "Faz parte de uma repetição. Alterar aqui muda só esta ocorrência."
                    : "Faz parte de uma repetição. Ao salvar, você escolhe se a mudança vale só para este ou também para os próximos."}
                </p>
              )}
              {/*
              `type="button"`: dentro do <form>, um botão sem tipo é submit e
              gravaria a edição em curso no caminho para o reajuste.
            */}
              {editing?.estimated === true && (
                <p class={`${HINT} flex items-center gap-1.5`}>
                  <Icon name="info" size={14} />
                  Valor estimado. Salvar confirma este lançamento.
                </p>
              )}
              {editing?.recurrenceId != null && onAdjustRecurrence !== undefined && (
                <div class="mt-2 flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={onAdjustRecurrence}
                    class="hf-press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2
                    text-[13px] font-semibold text-accent hover:bg-fg/[0.06]"
                  >
                    <Icon name="repeat" size={14} />
                    {/* O sheet que abre se chama "Ajustar parcelas" numa compra parcelada. */}
                    {installment != null ? "Ajustar parcelas" : "Ajustar repetição"}
                  </button>
                </div>
              )}
            </>
          )}

          {canConfigureRecurrence && step === recurrenceStep && parcelled && split !== null && (
            <InstallmentSchedule
              plan={installmentPlan(occurredOn, amountMinor, installmentCount)}
              totalMinor={amountMinor}
              kind={kind}
            />
          )}

          {canConfigureRecurrence && step === recurrenceStep && !parcelled && (
            <fieldset>
              <legend class="sr-only">Repetição</legend>

              {/* Prévia do que o botão final grava: tudo o que foi decidido nas etapas anteriores. */}
              <p
                class="mb-5 flex items-start gap-2 rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px] text-muted"
                data-testid="launch-summary"
              >
                <Icon name="info" size={16} class="mt-0.5 shrink-0" />
                <span class="min-w-0">
                  {kind === "income" ? "Receita de" : "Despesa de"}{" "}
                  <span class="hf-num font-bold text-fg">{brl(amountMinor)}</span> ·{" "}
                  <span class="text-fg">{trimmed}</span> · {chosenCategory?.name ?? "Sem categoria"}{" "}
                  · {selectedMethod?.name ?? "Sem forma de pagamento"} · {dayMonth(occurredOn)}
                </span>
              </p>

              <div>
                <Segmented
                  name="repeat-mode"
                  legend="Repetir"
                  options={[
                    { value: "once", label: "Não repete" },
                    { value: "repeats", label: "Repete" },
                  ]}
                  value={repeatMode}
                  onChange={(mode) => {
                    if (mode === "repeats" && repeatMode !== "repeats") {
                      setScheduleN(Number(occurredOn.slice(8, 10)) || 1);
                    }
                    setRepeatMode(mode);
                  }}
                />
                <p class={HINT}>{REPEAT_HINTS[repeatMode]}</p>
              </div>

              {repeatMode === "repeats" && (
                <div key="recurrence-fields" class="hf-disclose mt-5 space-y-5">
                  <div>
                    <p class={LABEL}>Frequência</p>
                    {/* biome-ignore lint/a11y/useSemanticElements: fieldset quebraria o flex dos chips no Safari */}
                    <div role="group" aria-label="Frequência" class="mt-2 flex flex-wrap gap-2">
                      {OFFERED_FREQUENCIES.map((value) => (
                        <RadioChip
                          key={value}
                          name="frequency"
                          value={value}
                          checked={frequency === value}
                          onSelect={() => setFrequency(value)}
                        >
                          {FREQUENCY_LABELS[value]}
                        </RadioChip>
                      ))}
                    </div>
                  </div>

                  {isDayStep(frequency) ? (
                    <p class={HINT}>
                      {frequency === "weekly"
                        ? "Repete a cada 7 dias, a partir da data do lançamento."
                        : "Repete a cada 14 dias, a partir da data do lançamento."}
                    </p>
                  ) : (
                    <div>
                      <div class="grid grid-cols-[1.4fr_1fr] gap-3">
                        <div>
                          <label class={LABEL} for="recurrence-schedule-type">
                            Quando
                          </label>
                          <div class="relative mt-2">
                            <select
                              id="recurrence-schedule-type"
                              class={`${FIELD_SHEET} appearance-none pr-9 text-[15px]`}
                              value={scheduleType}
                              onChange={(event) =>
                                setScheduleType(event.currentTarget.value as ScheduleType)
                              }
                            >
                              {SCHEDULE_TYPES.map((value) => (
                                <option key={value} value={value}>
                                  {SCHEDULE_TYPE_LABELS[value]}
                                </option>
                              ))}
                            </select>
                            <Icon
                              name="caret-down"
                              size={16}
                              class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
                            />
                          </div>
                        </div>

                        <div>
                          <label class={LABEL} for="recurrence-schedule-n">
                            {scheduleType === "nthBusinessDay" ? "Nº do dia útil" : "Dia"}
                          </label>
                          {/*
                      Stepper em vez do teclado: o valor quase sempre anda um ou
                      dois dias a partir da data do lançamento.
                    */}
                          <div class="mt-2 flex h-12 items-center rounded-[18px] border border-divider bg-surface-2">
                            <button
                              type="button"
                              aria-label="Diminuir dia"
                              onClick={() => setScheduleN(Math.max(1, clampedN - 1))}
                              class="hf-press grid h-full w-10 place-items-center text-muted"
                            >
                              <Icon name="minus" size={16} />
                            </button>
                            <input
                              id="recurrence-schedule-n"
                              type="number"
                              min={1}
                              max={31}
                              inputMode="numeric"
                              class="hf-num w-full min-w-0 appearance-none bg-transparent text-center text-base
                          outline-none [&::-webkit-inner-spin-button]:appearance-none"
                              value={scheduleN}
                              onInput={(event) =>
                                setScheduleN(Number(event.currentTarget.value) || 1)
                              }
                            />
                            <button
                              type="button"
                              aria-label="Aumentar dia"
                              onClick={() => setScheduleN(Math.min(31, clampedN + 1))}
                              class="hf-press grid h-full w-10 place-items-center text-muted"
                            >
                              <Icon name="plus" size={16} />
                            </button>
                          </div>
                        </div>
                      </div>
                      <p class={HINT}>
                        {scheduleType === "nthBusinessDay"
                          ? "Dia útil = segunda a sexta (sem feriados nesta versão)."
                          : "Se o mês for mais curto, usa o último dia."}
                      </p>
                    </div>
                  )}

                  <div class="rounded-[18px] bg-surface-2 px-4 py-3">
                    <Toggle
                      label={VARIABLE_COPY[frequency].label}
                      hint={
                        variable
                          ? VARIABLE_COPY[frequency].hintOn
                          : VARIABLE_COPY[frequency].hintOff
                      }
                      checked={variable}
                      onChange={setVariable}
                    />
                  </div>

                  <fieldset>
                    <legend class={LABEL}>Termina</legend>
                    <EndOption checked={!hasEnd} onSelect={() => setHasEnd(false)}>
                      Sem data final
                    </EndOption>
                    <EndOption checked={hasEnd} onSelect={() => setHasEnd(true)}>
                      Em uma data
                    </EndOption>
                    {hasEnd && (
                      <div key="recurrence-end" class="hf-disclose mt-1 pb-1">
                        <DateButton
                          id="recurrence-end"
                          label="Termina em"
                          value={endOn}
                          today={today}
                          onChange={setEndOn}
                        />
                      </div>
                    )}
                  </fieldset>

                  <div>
                    <span class={LABEL}>Próximas vezes</span>
                    {upcoming.length === 0 ? (
                      <p class={HINT}>Nenhuma antes da data final.</p>
                    ) : (
                      <ul class="mt-1">
                        {upcoming.map((date) => (
                          <li
                            key={date}
                            class="flex justify-between border-b border-divider py-2 text-sm"
                          >
                            <span class="hf-num">{dayMonth(date)}</span>
                            {!variable && (
                              <span class="hf-num font-medium">{brl(amountMinor)}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </fieldset>
          )}

          {step === categoryStep && (
            <fieldset>
              {suggestionChip}

              <div
                class={`${suggestionChip === null ? "" : "mt-4"} flex items-center justify-between`}
              >
                <legend class={LABEL}>Categoria</legend>
              </div>

              {/* Grade de 3 colunas abaixo de 414 px: em 4, "Investimentos" e "Transferência" não
                  cabem numa célula de ~70 px e viravam reticências. Medido em 345 a 413 px: o
                  corte de 380 px, que a #144 sugeria, ainda cortava em 390, 393 e 412. */}
              {categories.length === 0 && !categoryIsDead ? (
                <div class="mt-2 rounded-2xl bg-surface-2 px-3.5 py-3 text-sm text-muted">
                  <p>
                    Nenhuma categoria ainda.
                    {onCreateCategory === undefined && " Cadastre em Categorias."}
                  </p>
                  {onCreateCategory !== undefined && (
                    <button
                      type="button"
                      onClick={() => setCreatingCategory(true)}
                      class="hf-press mt-2 inline-flex min-h-11 items-center gap-1.5 text-[13px]
                        font-semibold text-accent"
                    >
                      <Icon name="plus" size={16} />
                      Nova categoria
                    </button>
                  )}
                </div>
              ) : (
                <div class="mt-2 grid grid-cols-3 gap-2 min-[414px]:grid-cols-4">
                  <CategoryTile
                    name="Sem categoria"
                    icon="prohibit"
                    color={null}
                    checked={categoryId === null}
                    onSelect={() => setCategoryId(null)}
                  />
                  {categoryIsDead && (
                    <CategoryTile
                      name="Categoria removida"
                      icon="tag"
                      color={null}
                      checked
                      onSelect={() => setCategoryId(categoryId)}
                    />
                  )}
                  {categoryItems.map((category) => (
                    <CategoryTile
                      key={category.id}
                      name={category.name}
                      icon={category.icon}
                      color={category.color}
                      checked={categoryId === category.id}
                      onSelect={() => setCategoryId(category.id)}
                    />
                  ))}
                  {onCreateCategory !== undefined && (
                    <button
                      type="button"
                      onClick={() => setCreatingCategory(true)}
                      class="hf-press flex min-w-0 flex-col items-center gap-1.5 px-1 py-3 text-xs
                      font-semibold text-muted"
                    >
                      <span
                        aria-hidden="true"
                        class="grid size-10 place-items-center rounded-full border border-dashed border-muted"
                      >
                        <Icon name="plus" size={18} />
                      </span>
                      Nova
                    </button>
                  )}
                </div>
              )}

              {/* O resumo do que já foi digitado: a prancha o põe sob a grade. */}
              <p class="mt-4 flex items-center gap-2 text-[13px] text-muted">
                <Icon name="info" size={16} />
                <span class="min-w-0 truncate">
                  {kind === "income" ? "Receita de" : "Despesa de"}{" "}
                  <span class="hf-num font-bold text-fg">{brl(amountMinor)}</span> ·{" "}
                  <span>{trimmed}</span>
                </span>
              </p>
            </fieldset>
          )}

          {step === paymentStep && (
            <>
              {/* O que foi decidido na etapa anterior, no mesmo registro da linha da etapa 2. */}
              <p class="flex items-center gap-2 text-[13px] text-muted">
                <Icon name="info" size={16} />
                <span class="min-w-0 truncate">
                  <span>{chosenCategory?.name ?? "Sem categoria"}</span> ·{" "}
                  <span class="hf-num font-bold text-fg">{brl(amountMinor)}</span> ·{" "}
                  <span>{trimmed}</span>
                </span>
              </p>

              {/*
                A data vem antes da lista de formas: a lista cresce com os cartões e a data
                (Hoje / Ontem / Outra data) ficava abaixo da dobra, escondida de quem lança a
                despesa de ontem.
              */}
              <div class="mt-4">
                <DateChips
                  value={occurredOn}
                  today={today}
                  onChange={(next) => {
                    setOccurredOn(next);
                    // Na etapa Repetir, o dia default acompanha a data escolhida aqui.
                    if (repeatMode !== "repeats") setScheduleN(Number(next.slice(8, 10)) || 1);
                  }}
                />
              </div>

              <fieldset class="mt-5">
                <legend class={LABEL}>
                  {kind === "income" ? "Forma de recebimento" : "Forma de pagamento"}
                </legend>
                {paymentMethods.length === 0 && !methodIsDead ? (
                  <p class="mt-2 rounded-2xl bg-surface-2 px-3.5 py-3 text-sm text-muted">
                    Nenhuma forma de pagamento ainda. Cadastre em Ajustes, Formas de pagamento.
                  </p>
                ) : (
                  <div class="mt-1">
                    <MethodRow
                      first
                      name={
                        kind === "income" ? "Sem forma de recebimento" : "Sem forma de pagamento"
                      }
                      icon="prohibit"
                      color={null}
                      checked={paymentMethodId === null}
                      onSelect={() => selectMethod(null)}
                    />
                    {methodIsDead && (
                      <MethodRow
                        name="Forma removida"
                        icon="wallet"
                        color={null}
                        checked
                        onSelect={() => setPaymentMethodId(paymentMethodId)}
                      />
                    )}
                    {paymentMethods.map((method) => (
                      <MethodRow
                        key={method.id}
                        name={method.name}
                        icon={method.icon}
                        color={method.color}
                        credit={isCreditCard(method)}
                        detail={cardDetail(method)}
                        checked={paymentMethodId === method.id}
                        onSelect={() => selectMethod(method.id)}
                      />
                    ))}
                  </div>
                )}
                {onCreateCard !== undefined && kind === "expense" && (
                  <NewCardButton class="mt-3" onClick={() => setCreatingCard(true)} />
                )}
              </fieldset>

              {offersInstallments && (
                <InstallmentStepper
                  count={installmentCount}
                  max={maxInstallments}
                  split={split}
                  firstOn={occurredOn}
                  onCount={setInstallmentsChoice}
                />
              )}
              {editing !== null && installment != null && (
                <p class={`${HINT} flex items-center gap-1.5`} data-testid="installment-position">
                  <Icon name="repeat" size={14} />
                  Parcela {installment.k} de {installment.n}
                </p>
              )}

              {/*
                "Entra nos totais" e cashback são exceções: quase todo lançamento conta como está e
                não tem cashback. Recolhidos, a etapa decide só o que a maioria decide; abertos
                de saída quando a edição já traz um valor fora do padrão.
              */}
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-controls="more-options"
                onClick={() => setMoreOpen(!moreOpen)}
                class="hf-press mt-5 flex min-h-11 w-full items-center gap-2 rounded-lg text-left
                  text-sm font-semibold text-accent"
              >
                <span class="min-w-0 flex-1 truncate">
                  Mais opções
                  {!moreOpen && countMode !== "counts" && (
                    <span class="font-normal text-muted">
                      {" "}
                      · {COUNT_OPTIONS.find((option) => option.value === countMode)?.label}
                    </span>
                  )}
                  {!moreOpen && showsCashback && cashback !== "" && (
                    <span class="font-normal text-muted"> · cashback</span>
                  )}
                </span>
                <Icon name={moreOpen ? "caret-up" : "caret-down"} size={16} />
              </button>

              {moreOpen && (
                <div id="more-options" class="hf-disclose">
                  <fieldset class="mt-5">
                    <legend class={LABEL}>Entra nos totais</legend>
                    <Segmented
                      name="count-mode"
                      legend="Entra nos totais"
                      dense
                      class="mt-2"
                      options={COUNT_OPTIONS}
                      value={countMode}
                      onChange={setCountMode}
                    />
                    <p class={HINT}>{COUNT_HINTS[countMode]}</p>
                  </fieldset>

                  {showsCashback && (
                    <div class="hf-disclose mt-5">
                      <div class="flex items-center gap-2">
                        <label class={LABEL} for="cashback">
                          Cashback
                        </label>
                        <span class="rounded bg-accent-900 px-1.5 py-0.5 text-[10px] font-semibold text-accent-200">
                          {CASHBACK_SOURCE[selectedMethod?.kind ?? ""] ?? ""}
                        </span>
                      </div>
                      <div class="relative mt-2">
                        <span
                          aria-hidden="true"
                          class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted"
                        >
                          R$
                        </span>
                        <input
                          id="cashback"
                          name="cashback"
                          type="text"
                          inputMode="numeric"
                          autocomplete="off"
                          placeholder="0,00"
                          class={`${FIELD_SHEET} hf-num pl-10`}
                          value={maskDigits(cashback)}
                          onInput={(event) => setCashback(digitsOf(event.currentTarget))}
                        />
                      </div>
                      <p class={HINT}>
                        Quanto voltou. Não entra no saldo — fica registrado na despesa.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/*
        Ações presas no rodapé do sheet: o polegar as acha no mesmo lugar em
        todos os passos, por mais que o conteúdo acima cresça.

        As `key` distintas não são decoração. Sem elas o Preact reaproveita o nó
        e só troca o `type`; como o navegador executa a activation behavior
        depois do handler, o clique em "Continuar" gravava o lançamento em vez
        de avançar.
      */}
      <SheetFooter>
        {step > 0 ? (
          <FooterBack key="voltar" compact={isLast} onClick={() => goTo(step - 1)} />
        ) : (
          // A esquerda sempre sai, também na edição: antes o cinza dali era o "Salvar".
          <Button key="cancelar" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        {isLast ? (
          <Button
            key="enviar"
            type="submit"
            icon="check"
            iconSide="left"
            class="min-w-0 flex-1 whitespace-nowrap"
          >
            {editing !== null
              ? "Salvar lançamento"
              : parcelled && split !== null
                ? `Lançar ${installmentCount}x`
                : kind === "income"
                  ? "Adicionar receita"
                  : "Adicionar despesa"}
          </Button>
        ) : editing !== null && step === 0 ? (
          // Edição costuma ser um campo só: o primário salva direto, sem percorrer as
          // etapas. Os outros campos ficam no link "Mais campos", logo abaixo da descrição.
          <Button key="salvar-direto" type="submit" icon="check" iconSide="left" class="flex-1">
            Salvar
          </Button>
        ) : (
          <Button key="avancar" class="flex-1" onClick={() => goTo(step + 1)}>
            Continuar
          </Button>
        )}
      </SheetFooter>
    </form>
  );
}

interface InstallmentStepperProps {
  count: number;
  max: number;
  /** `null`: à vista, ou o total não chega a um centavo por parcela. */
  split: { amountMinor: number; firstAmountMinor: number } | null;
  /** Data da compra, que é a da 1ª parcela. */
  firstOn: string;
  onCount: (count: number) => void;
}

const STEP_BUTTON =
  "hf-press grid size-10 place-items-center rounded-full bg-surface-3 text-fg disabled:opacity-40";

/**
 * "Parcelas": de À vista (1x) a 48x, com a prévia de quanto fica cada uma e
 * quando caem. O valor digitado é o total, e a prévia usa a mesma aritmética da
 * materialização: o que ela promete é o que será gravado.
 */
export function InstallmentStepper({
  count,
  max,
  split,
  firstOn,
  onCount,
}: InstallmentStepperProps) {
  const rule = installmentRule(firstOn, count);
  const last = rule.endOn ?? firstOn;
  return (
    <div class="mt-5">
      <div class="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3.5">
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold">Parcelas</p>
          <p class="text-[13px] text-muted">{count === 1 ? "À vista" : `Em ${count} vezes`}</p>
        </div>
        <button
          type="button"
          aria-label="Menos parcelas"
          disabled={count <= 1}
          onClick={() => onCount(count - 1)}
          class={STEP_BUTTON}
        >
          <Icon name="minus" size={16} />
        </button>
        <output aria-live="polite" class="hf-num w-9 text-center text-base font-medium">
          {count}x
        </output>
        <button
          type="button"
          aria-label="Mais parcelas"
          disabled={count >= max}
          onClick={() => onCount(count + 1)}
          class={STEP_BUTTON}
        >
          <Icon name="plus" size={16} />
        </button>
      </div>

      {split !== null && (
        <div class="mt-3 rounded-2xl bg-surface-2 px-4 py-3" data-testid="installment-preview">
          <p class="hf-num text-[15px] font-medium">
            {count}x de {brl(split.amountMinor)} · 1ª em {dayMonth(firstOn)}, última em{" "}
            {dayMonth(last)} {last.slice(0, 4)}
          </p>
          {split.firstAmountMinor !== split.amountMinor && (
            <p class={HINT}>
              1ª parcela de {brl(split.firstAmountMinor)}, com os centavos que sobram.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Última etapa de uma compra parcelada: cada parcela com a data e o valor que será gravado
 * (a mesma aritmética da materialização, `installmentPlan`). É a prévia do botão "Lançar Nx":
 * antes dela o botão gravava a série inteira sem mostrar nada.
 */
function InstallmentSchedule({
  plan,
  totalMinor,
  kind,
}: {
  plan: readonly PlannedInstallment[];
  totalMinor: number;
  kind: TransactionKind;
}) {
  const count = plan.length;
  const first = plan[0];
  const rest = plan[1];
  const yearOf = (date: string) => date.slice(0, 4);
  return (
    <div data-testid="installment-schedule">
      <p class={LABEL}>Parcelas</p>
      <p class="mt-1 text-[15px]">
        {kind === "income" ? "Receita" : "Despesa"} de{" "}
        <span class="hf-num font-semibold">{brl(totalMinor)}</span> em{" "}
        <span class="hf-num">{count}x</span>, uma por mês.
      </p>
      <ul class="mt-2" aria-label="Parcelas e datas">
        {plan.map((item) => (
          <li
            key={item.k}
            class="flex items-baseline justify-between gap-3 border-b border-divider py-2 text-sm"
          >
            <span class="min-w-0">
              <span class="hf-num text-muted">
                {item.k}/{count}
              </span>{" "}
              <span class="hf-num">
                {dayMonth(item.on)} {yearOf(item.on)}
              </span>
            </span>
            <span class="hf-num shrink-0 font-medium">{brl(item.amountMinor)}</span>
          </li>
        ))}
      </ul>
      {first !== undefined && rest !== undefined && first.amountMinor !== rest.amountMinor && (
        <p class={HINT}>1ª parcela com os centavos que sobram da divisão.</p>
      )}
      <p class={HINT}>
        Confira e toque em “Lançar {count}x” para gravar as {count} parcelas.
      </p>
    </div>
  );
}

/** Rádio de "Termina": linha de 48px com o anel da prancha; o rádio nativo fica escondido. */
function EndOption({
  checked,
  onSelect,
  children,
}: {
  checked: boolean;
  onSelect: () => void;
  children: string;
}) {
  return (
    <label
      class="flex min-h-12 cursor-pointer items-center gap-3 has-[:focus-visible]:outline-2
        has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
    >
      <input
        type="radio"
        name="end-mode"
        value={children}
        checked={checked}
        onChange={onSelect}
        class="sr-only"
      />
      <span
        aria-hidden="true"
        class="size-[22px] shrink-0 rounded-full"
        style={{
          boxShadow: checked
            ? "inset 0 0 0 2px var(--color-accent), inset 0 0 0 6px var(--color-surface), inset 0 0 0 11px var(--color-accent)"
            : "inset 0 0 0 2px var(--color-muted)",
        }}
      />
      <span class="flex-1 text-[15px]">{children}</span>
    </label>
  );
}
