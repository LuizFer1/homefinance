import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { budgetReport } from "../../domain/budgets/status";
import { cardDetail, isCreditCard } from "../../domain/cards/card";
import type { Ulid } from "../../domain/ids/ulid";
import { buildCategoryIndex, matchCategory } from "../../domain/import/suggest-category";
import type { AppState } from "../../domain/model/app-state";
import type { Category, CategoryDraft } from "../../domain/model/category";
import type { PaymentMethod, PaymentMethodDraft } from "../../domain/model/payment-method";
import type { RecurrenceRule } from "../../domain/model/recurrence";
import type {
  ReportState,
  TransactionDraft,
  TransactionKind,
} from "../../domain/model/transaction";
import { appendKey, maskDigits, minorOf, onlyDigits } from "../../domain/money/mask";
import { dayMonth, monthOf, shortDate } from "../../domain/projections/periods";
import { listTransactions } from "../../domain/projections/selectors";
import { spendDirection } from "../../domain/projections/spend-direction";
import {
  installmentRule,
  MAX_INSTALLMENTS,
  maxInstallmentsFor,
  splitInstallments,
} from "../../domain/recurrence/installments";
import { nextOccurrences } from "../../domain/recurrence/upcoming";
import { lastMethodId } from "../../domain/transactions/last-method";
import { topCategories } from "../../domain/transactions/top-categories";
import { NewCardButton, QuickCardSheet } from "../cards/quick-card-sheet";
import { Icon } from "../icons/icon";
import { hideValues } from "../privacy/privacy";
import { RegistryWizard } from "../registry/registry-wizard";
import { ignoreHandled } from "../session/session";
import { Button } from "../ui/button";
import { RadioChip } from "../ui/chip";
import { DateChips } from "../ui/date-field";
import { FIELD_ERROR, FIELD_PAGE, HINT, LABEL } from "../ui/field";
import { FieldRow } from "../ui/field-row";
import { humanError } from "../ui/human-error";
import { SheetFooter, SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { MoneyKeypad } from "../ui/money-keypad";
import { Segmented } from "../ui/segmented";
import { amountFontClass } from "./amount-size";
import { CategoryTile, MethodRow } from "./choice-tiles";
import { directionText } from "./direction-text";
import { InstallmentStepper } from "./transaction-wizard";

export interface QuickEntryProps {
  /** Visão da conta ativa: histórico, limites e cadastros são os dela. */
  state: AppState;
  today: string;
  /** Perfil deste aparelho: de quem é a "última forma de pagamento". */
  userId: Ulid | null;
  initialKind: TransactionKind;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  /** Resolve com o lançamento gravado; rejeitar mantém o sheet aberto, com o motivo. */
  onSubmit: (draft: TransactionDraft, rule: RecurrenceRule | null) => Promise<unknown>;
  /** "Outra frequência": segue no assistente completo, com o que já foi preenchido. */
  onAdvanced: (draft: TransactionDraft) => void;
  onCreateCategory: (draft: CategoryDraft) => Promise<Category>;
  onCreateCard: (draft: PaymentMethodDraft) => Promise<PaymentMethod>;
  onClose: () => void;
}

const KINDS = [
  { value: "expense", label: "Despesa" },
  { value: "income", label: "Receita" },
] as const;

const TOP_COUNT = 4;

type CountMode = "counts" | ReportState;

const COUNT_OPTIONS = [
  { value: "counts", label: "Sim" },
  { value: "transfer", label: "Transferência" },
  { value: "hidden", label: "Não mostrar" },
] as const;

type Row = "method" | "installments" | "date" | "repeat" | "count";
type Problem = { field: "amount" | "category" | "save"; message: string };

/**
 * Lançamento numa tela só: valor, categoria, e o resto já respondido em linhas.
 *
 * É a exceção à regra dos formulários em etapas, só para a criação (a edição segue no
 * `TransactionWizard`, que já salva da primeira etapa). A categoria fica aberta, e não
 * numa linha, porque é ela que diz para onde o dinheiro foi: escondida, o lançamento
 * ficaria mais rápido e a casa enxergaria menos.
 */
export function QuickEntry({
  state,
  today,
  userId,
  initialKind,
  categories,
  paymentMethods,
  onSubmit,
  onAdvanced,
  onCreateCategory,
  onCreateCard,
  onClose,
}: QuickEntryProps) {
  const [kind, setKind] = useState<TransactionKind>(initialKind);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  // `undefined` = a pessoa ainda não escolheu: vale a sugestão (categoria) ou a última
  // usada (forma). `null` é escolha: "sem categoria", "sem forma de pagamento".
  const [pickedCategory, setPickedCategory] = useState<Ulid | null | undefined>(undefined);
  const [pickedMethod, setPickedMethod] = useState<Ulid | null | undefined>(undefined);
  const [occurredOn, setOccurredOn] = useState(today);
  const [installmentsChoice, setInstallmentsChoice] = useState(1);
  const [monthly, setMonthly] = useState(false);
  const [countMode, setCountMode] = useState<CountMode>("counts");
  const [row, setRow] = useState<Row | null>(null);
  const [allCategories, setAllCategories] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(true);
  // Conta as escolhas de categoria: é o que faz a frase de direção entrar de novo. Presa ao
  // texto ou à categoria sugerida, ela piscaria a cada tecla.
  const [picks, setPicks] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  // Ref, e não estado: o primário nunca fica `disabled` (regra dos formulários numa tela),
  // então é isto que ignora o segundo toque, mesmo no mesmo quadro.
  const busy = useRef(false);
  const amountButton = useRef<HTMLButtonElement>(null);
  const categoryBox = useRef<HTMLFieldSetElement>(null);
  // "Todo mês" faz a linha já aberta crescer atrás do rodapé fixo; a `FieldRow` só rola ao abrir.
  const repeatPreview = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (monthly) repeatPreview.current?.scrollIntoView?.({ block: "nearest" });
  }, [monthly]);
  // Cadastro no lugar do formulário, não por cima: o rascunho vive nos estados daqui.
  const [creating, setCreating] = useState<"category" | "card" | null>(null);

  const index = useMemo(() => buildCategoryIndex(state), [state]);
  const offered = categories.filter((item) => item.kind === kind || item.kind === "both");
  const match = matchCategory(index, description, kind);
  const matched = offered.find((item) => item.id === match?.categoryId) ?? null;
  // Só a descrição inteira marca sozinha; a primeira palavra junta lojas diferentes.
  const suggestedId = match?.exact === true ? (matched?.id ?? null) : null;
  const categoryId = pickedCategory === undefined ? suggestedId : pickedCategory;
  const category = offered.find((item) => item.id === categoryId) ?? null;

  // Por [state, kind]: a cada tecla do valor a tela redesenha, e estas contas varrem o histórico.
  const top = useMemo(() => topCategories(state, kind, today, TOP_COUNT), [state, kind, today]);
  // A escolhida e a pista da primeira palavra vão para a frente só quando não estão entre as
  // mais usadas: já à vista, mudá-las de lugar trocaria as fichas sob o dedo de quem toca.
  const inTop = (item: Category | null) =>
    item !== null && top.some((other) => other.id === item.id);
  const front = [category, category === null ? matched : null].filter((item) => !inTop(item));
  const chips = [...front, ...top].filter(
    (item, at, list): item is Category =>
      item !== null && list.findIndex((other) => other?.id === item.id) === at,
  );

  const lastMethod = useMemo(
    () => lastMethodId(state, userId, kind, paymentMethods),
    [state, userId, kind, paymentMethods],
  );
  const methodId = pickedMethod === undefined ? lastMethod : pickedMethod;
  const method = paymentMethods.find((item) => item.id === methodId) ?? null;

  const amountMinor = minorOf(amount);
  const canParcel = kind === "expense" && method?.kind === "credit";
  const maxInstallments = Math.min(
    MAX_INSTALLMENTS,
    amountMinor >= 2 ? maxInstallmentsFor(amountMinor) : 1,
  );
  // O número que vale é limitado pelo total e pela forma, sem apagar a escolha.
  const installments = canParcel ? Math.min(installmentsChoice, maxInstallments) : 1;
  const split = installments > 1 ? splitInstallments(amountMinor, installments) : null;

  const month = monthOf(occurredOn);
  const report = useMemo(() => {
    // Só alimenta a frase do limite. Um registro estragado já tira a tela do ar; aqui tiraria também
    // o "+", que a barra mantém em toda tela, e com ele o app inteiro.
    try {
      return budgetReport(listTransactions(state), state, month);
    } catch {
      return null;
    }
  }, [state, month]);
  const direction =
    kind === "expense" && countMode === "counts" && report !== null && !hideValues.value
      ? spendDirection(state, report, {
          categoryId,
          amountMinor: split?.firstAmountMinor ?? amountMinor,
          month,
        })
      : null;

  const shown = amount === "" ? "0,00" : maskDigits(amount);

  function changeAmount(next: string | ((current: string) => string)) {
    setAmount(next);
    setProblem(null);
  }

  function changeKind(next: TransactionKind) {
    setKind(next);
    // Categoria e forma pertencem ao tipo: "Salário" não serve a uma despesa.
    setPickedCategory(undefined);
    setPickedMethod(undefined);
    setRow(null);
  }

  function pickCategory(id: Ulid | null) {
    setPickedCategory(id);
    setPicks((count) => count + 1);
    setAllCategories(false);
    setKeypadOpen(false);
    setProblem(null);
  }

  const toggle = (name: Row) => () => {
    setRow((open) => (open === name ? null : name));
    setKeypadOpen(false);
  };

  /** Teclado físico: dígitos vão para o valor, menos com o foco num campo de texto. */
  function handleKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLInputElement | null;
    if (target?.tagName === "INPUT" && target.type === "text") return;
    if (event.key === "Backspace") {
      event.preventDefault();
      changeAmount((current) => onlyDigits(current.slice(0, -1)));
    } else if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      changeAmount((current) => appendKey(current, event.key));
    }
  }

  function draftOrProblem(): TransactionDraft | Problem {
    if (amountMinor === 0) return { field: "amount", message: "Informe um valor maior que zero." };
    const text = description.trim();
    if (text === "" && category === null) {
      return { field: "category", message: "Escolha a categoria ou escreva uma descrição." };
    }
    return {
      kind,
      description: text === "" ? (category?.name ?? "") : text,
      amountMinor,
      currency: "BRL",
      categoryId,
      paymentMethodId: methodId,
      cashbackMinor: null,
      occurredOn,
      recurrenceId: null,
      occurrenceKey: null,
      ...(countMode === "counts" ? {} : { reportState: countMode }),
    };
  }

  /** O erro leva o foco ao campo: o botão nunca desabilita, então é assim que ele responde. */
  function show(found: Problem) {
    setProblem(found);
    if (found.field === "amount") {
      setKeypadOpen(true);
      amountButton.current?.focus();
    } else if (found.field === "category") {
      categoryBox.current?.querySelector<HTMLElement>("input, button")?.focus();
    }
  }

  function rule(): RecurrenceRule | null {
    if (split !== null) return { ...installmentRule(occurredOn, installments), installments };
    if (!monthly) return null;
    return {
      frequency: "monthly",
      scheduleType: "dayOfMonth",
      scheduleN: Number(occurredOn.slice(8, 10)),
      endOn: null,
      variable: false,
    };
  }

  async function save(event: Event) {
    event.preventDefault();
    if (busy.current) return;
    const result = draftOrProblem();
    if ("field" in result) {
      show(result);
      return;
    }
    busy.current = true;
    setProblem(null);
    try {
      await onSubmit(result, rule());
    } catch (cause) {
      setProblem({ field: "save", message: `Não foi salvo. ${humanError(cause)}` });
      busy.current = false;
    }
  }

  if (creating === "category") {
    return (
      <RegistryWizard
        entity="category"
        editing={null}
        existingNames={categories.map((item) => item.name)}
        initialKind={kind}
        onSubmit={(draft) => {
          onCreateCategory(draft as CategoryDraft)
            .then((created) => {
              pickCategory(created.id);
              setCreating(null);
            })
            .catch(ignoreHandled);
        }}
        onCancel={() => setCreating(null)}
      />
    );
  }

  if (creating === "card") {
    return (
      <QuickCardSheet
        existingNames={paymentMethods.map((item) => item.name)}
        onCreate={onCreateCard}
        onCreated={(card) => {
          setPickedMethod(card.id);
          setCreating(null);
        }}
        onCancel={() => setCreating(null)}
      />
    );
  }

  return (
    <form onSubmit={(event) => void save(event)} onKeyDown={handleKeyDown} class="flex flex-col">
      <SheetHeader title={kind === "income" ? "Nova receita" : "Nova despesa"} onClose={onClose} />
      <div class="mt-3">
        <Segmented
          name="kind"
          legend="Tipo"
          options={KINDS}
          value={kind}
          onChange={changeKind}
          dense
        />
      </div>

      {/* biome-ignore lint/a11y/useSemanticElements: fieldset quebraria o alinhamento do valor */}
      <div role="group" aria-label="Valor" class="mt-3 text-center">
        <button
          ref={amountButton}
          type="button"
          aria-label="Mostrar teclado"
          aria-expanded={keypadOpen}
          onClick={() => setKeypadOpen(true)}
          class={`hf-num inline-flex max-w-full items-baseline justify-center gap-1.5 bg-transparent
            leading-[1.1] font-bold tracking-[-0.03em] ${amountFontClass(shown)}`}
        >
          <span aria-hidden="true" class="text-[0.6em] font-medium text-muted">
            R$
          </span>
          <span aria-hidden="true" class={amount === "" ? "text-muted" : ""}>
            {shown}
          </span>
        </button>
        <output aria-live="polite" class="sr-only">
          {amount === "" ? "" : `R$ ${shown}`}
        </output>
      </div>
      {problem?.field === "amount" && (
        <p role="alert" class={`${FIELD_ERROR} justify-center`}>
          {problem.message}
        </p>
      )}

      <fieldset ref={categoryBox} class="mt-3">
        <legend class={LABEL}>Categoria</legend>
        {allCategories ? (
          <div class="mt-2 grid grid-cols-3 gap-2 min-[414px]:grid-cols-4">
            <CategoryTile
              name="Sem categoria"
              icon="prohibit"
              color={null}
              checked={categoryId === null}
              onSelect={() => pickCategory(null)}
            />
            {offered.map((item) => (
              <CategoryTile
                key={item.id}
                name={item.name}
                icon={item.icon}
                color={item.color}
                checked={item.id === categoryId}
                onSelect={() => pickCategory(item.id)}
              />
            ))}
            <button
              type="button"
              onClick={() => setCreating("category")}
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
          </div>
        ) : (
          <div class="mt-2 flex flex-wrap gap-2">
            {chips.map((item) => (
              <RadioChip
                key={item.id}
                name="quick-category"
                value={item.id}
                checked={item.id === categoryId}
                color={item.color}
                onSelect={() => pickCategory(item.id)}
              >
                {item.name}
              </RadioChip>
            ))}
            <button
              type="button"
              onClick={() => {
                setAllCategories(true);
                setKeypadOpen(false);
              }}
              class="hf-press h-11 rounded-full px-3 text-sm font-semibold text-accent-300"
            >
              Todas
            </button>
          </div>
        )}
        {problem?.field === "category" && (
          <p role="alert" class={FIELD_ERROR}>
            {problem.message}
          </p>
        )}
      </fieldset>

      {/*
        O espaço fica reservado em toda despesa (duas linhas; em tela baixa, uma, ou a última
        fileira do teclado desceria sob o rodapé): a frase aparece no toque da categoria, e
        abrir espaço nesse momento empurraria o teclado sob o dedo.
      */}
      {kind === "expense" && (
        <p
          aria-live="polite"
          class="mt-2 min-h-[2lh] text-[13px] shorter:min-h-[1lh] shorter:text-xs"
        >
          {/* Montado mesmo vazio: o primeiro dígito depois da categoria troca o texto a seco. */}
          <span key={picks} class="hf-direction block">
            {direction !== null && (
              <span
                data-testid="spend-direction"
                data-kind={direction.kind}
                class={`transition-colors duration-150 ${
                  direction.kind === "over" ? "text-warning-fg" : "text-muted"
                }`}
              >
                {directionText(direction)}
              </span>
            )}
          </span>
        </p>
      )}

      {/*
        Fechado, o teclado segue montado para poder recolher; `inert` tira as teclas do foco e
        do toque, e `aria-hidden` cobre o leitor de tela que não respeita `inert`.
      */}
      <div
        data-testid="keypad"
        data-open={keypadOpen ? "true" : "false"}
        inert={!keypadOpen}
        aria-hidden={!keypadOpen}
        class="hf-collapse"
      >
        <div class="hf-collapse-body">
          <div class="px-1 pt-3 pb-1">
            <MoneyKeypad digits={amount} onDigits={changeAmount} compact />
          </div>
        </div>
      </div>

      <label class={`${LABEL} mt-4`} for="description">
        Descrição
      </label>
      <input
        id="description"
        type="text"
        autocomplete="off"
        placeholder={
          category === null ? "Mercado, aluguel, salário..." : `Opcional: ${category.name}`
        }
        class={`${FIELD_PAGE} mt-2`}
        value={description}
        onFocus={() => setKeypadOpen(false)}
        onInput={(event) => {
          setDescription(event.currentTarget.value);
          setProblem(null);
        }}
      />

      <div class="mt-4 rounded-2xl bg-surface-2 px-4">
        <FieldRow
          label={kind === "income" ? "Recebido em" : "Pagamento"}
          value={method?.name ?? "Não informado"}
          open={row === "method"}
          onToggle={toggle("method")}
        >
          <MethodRow
            first
            name="Não informado"
            icon="prohibit"
            color={null}
            checked={methodId === null}
            onSelect={() => {
              setPickedMethod(null);
              setRow(null);
            }}
          />
          {paymentMethods.map((item) => (
            <MethodRow
              key={item.id}
              name={item.name}
              icon={item.icon}
              color={item.color}
              credit={isCreditCard(item)}
              detail={cardDetail(item)}
              checked={item.id === methodId}
              onSelect={() => {
                setPickedMethod(item.id);
                setRow(null);
              }}
            />
          ))}
          {kind === "expense" && <NewCardButton class="mt-3" onClick={() => setCreating("card")} />}
        </FieldRow>

        {canParcel && (
          <FieldRow
            label="Parcelas"
            value={installments === 1 ? "À vista" : `${installments}x`}
            open={row === "installments"}
            onToggle={toggle("installments")}
          >
            <InstallmentStepper
              count={installments}
              max={maxInstallments}
              split={split}
              firstOn={occurredOn}
              onCount={setInstallmentsChoice}
            />
          </FieldRow>
        )}

        <FieldRow
          label="Quando"
          value={occurredOn === today ? "Hoje" : shortDate(occurredOn, today)}
          open={row === "date"}
          onToggle={toggle("date")}
        >
          <DateChips value={occurredOn} today={today} onChange={setOccurredOn} />
        </FieldRow>

        {split === null && (
          <FieldRow
            label="Repetir"
            value={monthly ? `Todo mês, dia ${Number(occurredOn.slice(8, 10))}` : "Não repete"}
            open={row === "repeat"}
            onToggle={toggle("repeat")}
          >
            <div class="flex flex-wrap gap-2">
              <RadioChip
                name="quick-repeat"
                value="once"
                checked={!monthly}
                onSelect={() => setMonthly(false)}
              >
                Não repete
              </RadioChip>
              <RadioChip
                name="quick-repeat"
                value="monthly"
                checked={monthly}
                onSelect={() => setMonthly(true)}
              >
                Todo mês
              </RadioChip>
              <button
                type="button"
                onClick={() => {
                  const result = draftOrProblem();
                  if ("field" in result) show(result);
                  else onAdvanced(result);
                }}
                class="hf-press h-11 rounded-full px-3 text-sm font-semibold text-accent-300"
              >
                Outra frequência
              </button>
            </div>
            {/* Como a prévia das parcelas: as datas e o valor que a série vai gravar. */}
            {monthly && (
              <ul
                ref={repeatPreview}
                data-testid="repeat-preview"
                aria-label="Próximas vezes"
                class="mt-2 scroll-mb-[calc(5.5rem+env(safe-area-inset-bottom))]"
              >
                {nextOccurrences(
                  {
                    startOn: occurredOn,
                    frequency: "monthly",
                    scheduleType: "dayOfMonth",
                    scheduleN: Number(occurredOn.slice(8, 10)),
                  },
                  3,
                ).map((date) => (
                  <li
                    key={date}
                    class="flex justify-between border-b border-divider py-2 text-sm last:border-b-0"
                  >
                    <span class="hf-num">{dayMonth(date)}</span>
                    <span class="hf-num font-medium">{brl(amountMinor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </FieldRow>
        )}

        <FieldRow
          label="Entra nos totais"
          value={COUNT_OPTIONS.find((item) => item.value === countMode)?.label ?? "Sim"}
          open={row === "count"}
          onToggle={toggle("count")}
        >
          <Segmented
            name="count-mode"
            legend="Entra nos totais"
            dense
            options={COUNT_OPTIONS}
            value={countMode}
            onChange={setCountMode}
          />
          <p class={HINT}>
            Transferência é movimento entre contas suas: não é receita nem despesa.
          </p>
        </FieldRow>
      </div>

      {problem?.field === "save" && (
        <p role="alert" class={FIELD_ERROR}>
          {problem.message}
        </p>
      )}

      <SheetFooter>
        <Button type="submit" icon="check" iconSide="left" class="flex-1">
          {split !== null
            ? `Lançar ${installments}x`
            : kind === "income"
              ? "Salvar receita"
              : "Salvar despesa"}
        </Button>
      </SheetFooter>
    </form>
  );
}
