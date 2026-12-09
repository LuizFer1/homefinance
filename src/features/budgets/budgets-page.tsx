import { useState } from "preact/hooks";
import { budgetableCategories, budgetOf, isBudgetable } from "../../domain/budgets/list";
import {
  type BudgetStatus,
  budgetReport,
  levelOf,
  type UnbudgetedSpend,
} from "../../domain/budgets/status";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { digitsOf, maskDigits, minorOf } from "../../domain/money/mask";
import { dayMonth, monthLabelShort, monthOf } from "../../domain/projections/periods";
import { listCategoriesFor, resolvePaymentMethodName } from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { ignoreHandled } from "../session/session";
import { CategoryTile } from "../transactions/choice-tiles";
import { CentsLegend, needsCentsLegend } from "../ui/amount-field";
import { BudgetBar } from "../ui/budget-bar";
import { Button } from "../ui/button";
import { FIELD_ERROR, HINT } from "../ui/field";
import { Field } from "../ui/form-field";
import { HoldToDelete } from "../ui/hold-button";
import { FooterBack, Modal, SheetFooter, SheetHeader } from "../ui/modal";
import { brl, Money } from "../ui/money";
import { MonthPicker } from "../ui/month-picker";
import { PageHeader } from "../ui/page-header";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { IconTile } from "../ui/tile";
import { useFieldFocus } from "../ui/use-field-focus";
import { useSwipeNav } from "../ui/use-swipe-nav";
import type { BudgetsStore } from "./store";

export interface BudgetsPageProps {
  state: AppState;
  /** Lançamentos visíveis (já sem os apagados). */
  items: Transaction[];
  today: string;
  store: BudgetsStore;
  onBack: () => void;
}

/** `categoryId` nulo = meta nova, com a categoria a escolher no sheet. */
interface SheetTarget {
  categoryId: Ulid | null;
}

function countLabel(count: number): string {
  return count === 1 ? "1 lançamento" : `${count} lançamentos`;
}

const PREVIEW_COUNT = 3;

function ExpenseLine({
  item,
  state,
  first,
}: {
  item: Transaction;
  state: AppState;
  first: boolean;
}) {
  const method =
    item.paymentMethodId === null ? null : resolvePaymentMethodName(state, item.paymentMethodId);
  return (
    <li class="relative flex min-h-12 items-center gap-3 py-2">
      {!first && <span aria-hidden="true" class="absolute inset-x-0 top-0 h-px bg-divider" />}
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium">{item.description}</span>
        <span class="mt-0.5 block truncate text-xs text-muted">
          {[dayMonth(item.occurredOn), method].filter((part) => part !== null).join(" · ")}
        </span>
      </span>
      <span class="hf-num shrink-0 text-sm font-semibold">{brl(item.amountMinor)}</span>
    </li>
  );
}

/**
 * A meta em linha da prancha: tile, nome, gasto e "de limite", barra de 6px e, embaixo,
 * a porcentagem e o que sobra (ou quanto passou). Tocar na linha abre os lançamentos
 * que formam o gasto. Editar é um botão à parte, para o toque de expandir não abrir
 * o formulário por engano.
 *
 * Passar da meta é informação, não erro: a barra enche em `warning` e o texto diz
 * quanto passou, com o ícone — a gravidade não depende só da cor.
 */
function BudgetRow({
  row,
  state,
  onEdit,
}: {
  row: BudgetStatus;
  state: AppState;
  onEdit: () => void;
}) {
  const { category } = row;
  const over = row.level === "over";
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const listId = `budget-items-${row.budget.id}`;
  const shown = showAll ? row.items : row.items.slice(0, PREVIEW_COUNT);

  return (
    <li data-level={row.level} class="relative px-4 py-3.5">
      <div class="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-controls={listId}
          aria-label={`Lançamentos de ${category.name}`}
          class="hf-press flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
        >
          <IconTile
            shape="circle"
            icon={category.icon}
            color={category.color}
            size={36}
            iconSize={18}
          />
          <span class="min-w-0 flex-1 truncate text-[15px] font-medium">{category.name}</span>
          <span class="shrink-0 text-right">
            <span class="hf-num block text-[15px] font-semibold">{brl(row.spentMinor)}</span>
            <span class="hf-num block text-xs text-muted">de {brl(row.limitMinor)}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Editar meta de ${category.name}`}
          class="hf-press -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted"
        >
          <Icon name="pencil-simple" size={16} />
        </button>
      </div>

      <div class="mt-2">
        <BudgetBar ratio={row.usedRatio} level={row.level} label={`Meta de ${category.name}`} />
      </div>

      <p class="hf-num mt-2 flex items-center justify-between text-xs text-muted">
        <span>
          {Math.floor(row.usedRatio * 100)}%
          {row.level === "warning" && (
            <span class="font-semibold text-warning-fg"> · perto da meta</span>
          )}
          <span class="opacity-80"> · {countLabel(row.count)}</span>
        </span>
        {over ? (
          <span class="inline-flex items-center gap-1 font-semibold text-warning-fg">
            <Icon name="warning" size={13} />
            passou {brl(row.overMinor)}
          </span>
        ) : (
          <span>sobram {brl(row.remainingMinor)}</span>
        )}
      </p>

      {expanded && (
        <div id={listId} class="mt-3 border-t border-divider pt-1">
          {row.items.length === 0 ? (
            <p class="py-3 text-sm text-muted">Nenhum lançamento neste mês.</p>
          ) : (
            <>
              <ul aria-label={`Lançamentos de ${category.name}`}>
                {shown.map((item, index) => (
                  <ExpenseLine key={item.id} item={item} state={state} first={index === 0} />
                ))}
              </ul>
              {row.items.length > PREVIEW_COUNT && (
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  class="hf-press mt-1 flex min-h-11 w-full items-center justify-center text-[13px] font-semibold text-accent-300"
                >
                  {showAll ? "Ver menos" : `Ver todos (${row.items.length})`}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

function UnbudgetedRow({
  spend,
  month,
  onDefine,
}: {
  spend: UnbudgetedSpend;
  month: string;
  onDefine: () => void;
}) {
  const { category } = spend;
  const name = category?.name ?? "Sem categoria";

  return (
    <li class="relative flex min-h-16 items-center gap-3 px-4">
      {category === null ? (
        // Sem categoria não é uma categoria: tile tracejado, sem cor de paleta.
        <span class="grid size-9 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-muted bg-transparent text-muted">
          <Icon name="tag" size={18} />
        </span>
      ) : (
        <IconTile
          shape="circle"
          icon={category.icon ?? "tag"}
          color={category.color ?? null}
          size={36}
          iconSize={18}
        />
      )}
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[15px] font-medium">{name}</span>
        <span class="hf-num block truncate text-[13px] text-muted">
          {brl(spend.spentMinor)} em {monthLabelShort(month)}
        </span>
      </span>
      {/* "Sem categoria" não é uma categoria, e transferência/investimento não são gasto: sem meta. */}
      {category !== null && isBudgetable(category) && (
        <Button
          variant="small"
          icon="plus"
          iconSide="left"
          onClick={onDefine}
          aria-label={`Definir meta para ${name}`}
        >
          Definir meta
        </Button>
      )}
    </li>
  );
}

const STEPS = ["Categoria", "Limite", "Prévia"] as const;
type Step = (typeof STEPS)[number];

interface BudgetSheetProps {
  state: AppState;
  items: Transaction[];
  /** Mês em exibição na página: é contra o gasto dele que a prévia compara o limite. */
  month: string;
  categoryId: Ulid | null;
  onSave: (categoryId: Ulid, limitMinor: number) => void;
  onRemove: (categoryId: Ulid) => void;
  onClose: () => void;
}

/**
 * Cria ou edita a meta de uma categoria em três etapas: categoria, limite e prévia.
 * Só a prévia grava, depois de mostrar o gasto do mês contra o novo limite.
 * Excluir segue o resto do app: segurar a lixeira.
 */
function BudgetSheet({
  state,
  items,
  month,
  categoryId,
  onSave,
  onRemove,
  onClose,
}: BudgetSheetProps) {
  const current = categoryId === null ? null : budgetOf(state, categoryId);
  const [chosen, setChosen] = useState<Ulid | null>(categoryId);
  const [digits, setDigits] = useState(current === null ? "" : String(current.limitMinor));
  // Com a categoria já definida (edição ou convite "Definir meta") a escolha não
  // tem o que decidir: abre direto no limite.
  const [step, setStep] = useState<Step>(categoryId === null ? "Categoria" : "Limite");
  const [dir, setDir] = useState<"next" | "back">("next");
  // Etapa onde o toque em "Continuar" foi barrado: o erro mora nela e some quando a
  // pessoa corrige (escolhe a categoria ou digita o limite).
  const [blocked, setBlocked] = useState<Step | null>(null);
  const requestFocus = useFieldFocus();

  const editing = current !== null;
  const taken = new Set(
    listCategoriesFor(state, "expense")
      .filter((category) => budgetOf(state, category.id) !== null)
      .map((category) => category.id),
  );
  // Só o que é gasto de verdade: transferência e investimento não têm meta (regra no domínio).
  const choices = budgetableCategories(state).filter((category) => !taken.has(category.id));
  const limitMinor = minorOf(digits);
  const category = chosen === null ? null : (state.categories[chosen] ?? null);
  const name = category?.name ?? null;

  // Sem categoria não há limite a digitar; sem limite não há prévia a mostrar.
  const maxReachable = category === null ? 0 : limitMinor > 0 ? 2 : 1;
  const index = STEPS.indexOf(step);

  function goTo(next: Step) {
    const requested = STEPS.indexOf(next);
    const target = Math.min(requested, maxReachable);
    // O botão não trava: o toque sem categoria ou sem limite explica o que falta.
    const stopped = target < requested ? (STEPS[target] ?? null) : null;
    setBlocked(stopped);
    if (stopped === "Limite") requestFocus("budget-limit");
    setDir(target < index ? "back" : "next");
    setStep(STEPS[target] ?? step);
  }

  const swipe = useSwipeNav({ screens: STEPS, screen: step, enabled: true, onChange: goTo });
  // O arraste do app inteiro mora no <main>, que contém este sheet: sem parar a
  // propagação, arrastar o formulário trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  // O gasto não depende do limite: vem da linha da meta atual ou, sendo meta nova,
  // da lista "sem meta". Usar o mesmo `budgetReport` da página evita discordar dela.
  const report = budgetReport(items, state, month);
  const spentMinor =
    category === null
      ? 0
      : (report.rows.find((row) => row.category.id === category.id)?.spentMinor ??
        report.unbudgeted.find((spend) => spend.category?.id === category.id)?.spentMinor ??
        0);
  const ratio = limitMinor > 0 ? spentMinor / limitMinor : 0;
  const level = levelOf(spentMinor, limitMinor);

  return (
    <div class="flex flex-col">
      <SheetHeader
        title={editing ? `Meta de ${name ?? "categoria"}` : "Definir meta"}
        subtitle={step}
        onClose={onClose}
        actions={
          editing && categoryId !== null ? (
            <HoldToDelete
              label={`Excluir meta de ${name ?? "categoria"}`}
              onConfirm={() => onRemove(categoryId)}
            />
          ) : undefined
        }
      />

      <div class="mt-2.5">
        <Progress
          steps={STEPS}
          current={index}
          maxReachable={maxReachable}
          onGo={(i) => goTo(STEPS[i] ?? step)}
          aside={
            <StepCarets
              current={index}
              maxReachable={maxReachable}
              onGo={(i) => goTo(STEPS[i] ?? step)}
            />
          }
        />
      </div>

      <div
        class="touch-pan-y"
        onPointerDown={stop(swipe.onPointerDown)}
        onPointerMove={stop(swipe.onPointerMove)}
        onPointerUp={stop(swipe.onPointerUp)}
        onPointerCancel={stop(swipe.onPointerCancel)}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        <div key={step} data-dir={dir} class="hf-step mt-4">
          {step === "Categoria" &&
            (editing && category !== null ? (
              // Trocar a categoria de uma meta existente seria criar outra: fica travada.
              <fieldset>
                <legend class="sr-only">Categoria</legend>
                <div class="grid grid-cols-3 gap-2 min-[414px]:grid-cols-4">
                  <CategoryTile
                    group="budget-category"
                    name={category.name}
                    icon={category.icon}
                    color={category.color}
                    checked
                    onSelect={() => undefined}
                  />
                </div>
                <p class={HINT}>
                  A categoria de uma meta não muda. Exclua e crie outra, se preciso.
                </p>
              </fieldset>
            ) : (
              <fieldset
                aria-describedby={
                  blocked === "Categoria" && category === null ? "budget-category-error" : undefined
                }
              >
                <legend class="sr-only">Categoria</legend>
                {blocked === "Categoria" && category === null && (
                  <p id="budget-category-error" role="alert" class={`${FIELD_ERROR} mb-3`}>
                    Escolha uma categoria.
                  </p>
                )}
                {choices.length === 0 ? (
                  <p class="rounded-[18px] bg-surface-2 px-4 py-3 text-sm text-muted">
                    Toda categoria de despesa já tem meta.
                  </p>
                ) : (
                  <div class="grid grid-cols-3 gap-2 min-[414px]:grid-cols-4">
                    {choices.map((choice) => (
                      <CategoryTile
                        key={choice.id}
                        group="budget-category"
                        name={choice.name}
                        icon={choice.icon}
                        color={choice.color}
                        checked={chosen === choice.id}
                        onSelect={() => setChosen(choice.id)}
                      />
                    ))}
                  </div>
                )}
              </fieldset>
            ))}

          {step === "Limite" && (
            <div>
              {category !== null && (
                <div class="flex items-center gap-3">
                  <IconTile
                    shape="circle"
                    icon={category.icon}
                    color={category.color}
                    size={44}
                    iconSize={22}
                  />
                  <p class="min-w-0 flex-1 truncate text-base font-semibold">{category.name}</p>
                </div>
              )}
              <Field
                id="budget-limit"
                label="Meta por mês"
                error={blocked === "Limite" && limitMinor <= 0 ? "Informe o limite do mês." : null}
                class="py-4 text-center"
                labelClass="mb-0"
                errorClass="justify-center"
              >
                {(control) => (
                  <div class="mt-1.5 flex items-baseline justify-center gap-2.5">
                    <span aria-hidden="true" class="text-[24px] font-medium text-muted">
                      R$
                    </span>
                    {/* Espelho invisível na mesma célula: o input ganha a largura do texto sem `style`. */}
                    <span class="inline-grid max-w-full min-w-0">
                      <span
                        aria-hidden="true"
                        class="hf-num invisible col-start-1 row-start-1 pr-0.5 text-[40px] leading-[1.1]
                        font-bold tracking-[-0.03em] whitespace-pre"
                      >
                        {maskDigits(digits) || "0,00"}
                      </span>
                      <input
                        {...control}
                        type="text"
                        inputMode="numeric"
                        autocomplete="off"
                        placeholder="0,00"
                        value={maskDigits(digits)}
                        onInput={(event) => setDigits(digitsOf(event.currentTarget))}
                        class="hf-num col-start-1 row-start-1 w-0 min-w-full bg-transparent p-0
                      text-center text-[40px] leading-[1.1] font-bold tracking-[-0.03em] text-fg
                      caret-accent outline-none placeholder:text-muted focus-visible:outline-none"
                      />
                    </span>
                  </div>
                )}
              </Field>
              {needsCentsLegend(digits) && <CentsLegend />}
              <p class="flex items-start gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px] text-muted">
                <Icon name="info" size={16} class="mt-px shrink-0" />
                <span>Vale todo mês, até você mudar ou excluir.</span>
              </p>
            </div>
          )}

          {step === "Prévia" && category !== null && (
            <div>
              <div class="flex items-center gap-3 rounded-[18px] bg-surface-2 px-3.5 py-3">
                <IconTile
                  shape="circle"
                  icon={category.icon}
                  color={category.color}
                  size={44}
                  iconSize={22}
                />
                <p class="min-w-0 flex-1 truncate text-base font-semibold">{category.name}</p>
                <p class="hf-num shrink-0 text-[15px] font-semibold">{brl(limitMinor)}</p>
              </div>

              <div
                data-testid="budget-preview"
                class="mt-3 rounded-[18px] bg-surface-2 px-3.5 py-3"
              >
                <p class="hf-num text-sm text-muted">
                  Gasto no mês: {brl(spentMinor)} de {brl(limitMinor)}
                  <span class={level === "over" ? " font-semibold text-warning-fg" : ""}>
                    {" "}
                    · {Math.floor(ratio * 100)}%
                  </span>
                </p>
                <div class="mt-2.5">
                  <BudgetBar
                    ratio={ratio}
                    level={level}
                    label={`Prévia da meta de ${category.name}`}
                  />
                </div>
                <p class="hf-num mt-2 text-[13px] text-muted">
                  {level === "over"
                    ? `Passaria ${brl(spentMinor - limitMinor)} da meta`
                    : `Restariam ${brl(limitMinor - spentMinor)}`}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <SheetFooter>
        {index === 0 ? (
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        ) : (
          <FooterBack compact={index === 2} onClick={() => goTo(STEPS[index - 1] ?? step)} />
        )}
        {index < 2 ? (
          <Button key="avancar" class="flex-1" onClick={() => goTo(STEPS[index + 1] ?? step)}>
            Continuar
          </Button>
        ) : (
          <Button
            key="salvar"
            class="flex-1"
            onClick={() => {
              if (chosen !== null && limitMinor > 0) onSave(chosen, limitMinor);
              else goTo("Prévia");
            }}
          >
            Salvar meta
          </Button>
        )}
      </SheetFooter>
    </div>
  );
}

/**
 * Orçamento: a meta mensal de cada categoria contra o que já se gastou no mês.
 *
 * Estourar a meta é informação, não erro — a barra passa de 100% e o texto diz
 * quanto passou. Categoria que tem gasto e não tem meta aparece à parte, com o
 * convite para definir uma.
 */
export function BudgetsPage({ state, items, today, store, onBack }: BudgetsPageProps) {
  const current = monthOf(today);
  const [month, setMonth] = useState(current);
  const [target, setTarget] = useState<SheetTarget | null>(null);

  const { rows, unbudgeted } = budgetReport(items, state, month);
  const empty = rows.length === 0 && unbudgeted.length === 0;
  const spent = rows.reduce((sum, row) => sum + row.spentMinor, 0);
  const limit = rows.reduce((sum, row) => sum + row.limitMinor, 0);
  const over = rows.filter((row) => row.level === "over").length;
  const unbudgetedTotal = unbudgeted.reduce((sum, spend) => sum + spend.spentMinor, 0);
  const usedPercent = limit > 0 ? Math.floor((spent / limit) * 100) : 0;

  function closeSheet() {
    setTarget(null);
  }

  return (
    <section aria-label="Orçamento">
      <PageHeader
        title="Orçamento"
        subtitle="Meta por categoria · vale todo mês"
        onBack={onBack}
        action={
          <button
            type="button"
            aria-label="Nova meta"
            onClick={() => setTarget({ categoryId: null })}
            class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface
              text-fg shadow-[var(--hf-card-ring)]"
          >
            <Icon name="plus" size={20} />
          </button>
        }
      />

      <div class="mt-2 flex flex-col gap-3">
        <div class="flex">
          <MonthPicker month={month} current={current} onChange={setMonth} />
        </div>

        {empty && (
          <section aria-label="Sem metas" class="mt-4">
            <h2 class="text-xl font-bold tracking-[-0.01em]">Defina quanto gastar por categoria</h2>
            <p class="mt-2 max-w-[20rem] text-sm leading-normal text-muted text-pretty">
              A meta é um teto mensal: o app mostra quanto já foi, quanto resta e avisa quando chega
              perto. Nada é bloqueado.
            </p>
            <div class="mt-4">
              <Button icon="plus" iconSide="left" onClick={() => setTarget({ categoryId: null })}>
                Definir meta
              </Button>
            </div>
          </section>
        )}

        {/* Resumo: o gasto de todas as metas juntas contra a soma dos limites. */}
        {rows.length > 0 && (
          <section
            aria-label="Resumo das metas"
            class="flex flex-col gap-2.5 rounded-3xl bg-surface p-5 shadow-[var(--hf-card-ring)]"
          >
            <p class="text-sm text-muted">Gasto nas categorias com meta</p>
            <p class="flex flex-wrap items-baseline gap-2">
              <Money minor={spent} size={30} />
              <span class="hf-num text-sm text-muted">de {brl(limit)}</span>
            </p>
            <div
              role="img"
              aria-label={`${usedPercent}% das metas`}
              class="h-2.5 overflow-hidden rounded-full bg-surface-2"
            >
              <div
                class="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, usedPercent)}%` }}
              />
            </div>
            <p class="text-[13px] text-muted">
              {usedPercent}% usado
              {over > 0 &&
                ` · ${over === 1 ? "1 categoria passou" : `${over} categorias passaram`} da meta`}
            </p>
          </section>
        )}

        {rows.length > 0 && (
          <>
            <h2 class="mx-1 mt-3 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
              Com meta
            </h2>
            <ul
              aria-label="Metas"
              class="divide-y divide-divider overflow-hidden rounded-[20px] bg-surface shadow-[var(--hf-card-ring)]"
            >
              {rows.map((row) => (
                <BudgetRow
                  key={row.budget.id}
                  row={row}
                  state={state}
                  onEdit={() => setTarget({ categoryId: row.category.id })}
                />
              ))}
            </ul>
          </>
        )}

        {unbudgeted.length > 0 && (
          <section aria-label="Gastos sem meta" class="flex flex-col gap-3">
            <div class="mx-1 mt-3 flex items-baseline justify-between">
              <h2 class="text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
                Gastos sem meta
              </h2>
              <span class="hf-num text-[13px] font-semibold text-muted">
                {brl(unbudgetedTotal)}
              </span>
            </div>
            <ul class="divide-y divide-divider overflow-hidden rounded-[20px] bg-surface shadow-[var(--hf-card-ring)]">
              {unbudgeted.map((spend) => (
                <UnbudgetedRow
                  key={spend.category?.id ?? "none"}
                  spend={spend}
                  month={month}
                  onDefine={() => setTarget({ categoryId: spend.category?.id ?? null })}
                />
              ))}
            </ul>
          </section>
        )}
      </div>

      <Modal open={target !== null} title="Meta" onClose={closeSheet}>
        {target !== null && (
          <BudgetSheet
            // A `key` remonta o formulário ao trocar de categoria: o campo parte do valor dela.
            key={target.categoryId ?? "new"}
            state={state}
            items={items}
            month={month}
            categoryId={target.categoryId}
            onSave={(categoryId, limitMinor) => {
              closeSheet();
              void store.set(categoryId, limitMinor).catch(ignoreHandled);
            }}
            onRemove={(categoryId) => {
              closeSheet();
              void store.remove(categoryId).catch(ignoreHandled);
            }}
            onClose={closeSheet}
          />
        )}
      </Modal>
    </section>
  );
}
