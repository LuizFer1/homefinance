import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { budgetableCategories, isBudgetable } from "../../domain/budgets/list";
import { type BudgetStatus, budgetReport, type UnbudgetedSpend } from "../../domain/budgets/status";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { dayMonth, monthLabelShort, monthOf } from "../../domain/projections/periods";
import { resolvePaymentMethodName } from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { BudgetBar } from "../ui/budget-bar";
import { GrowFill } from "../ui/grow-fill";
import { brl, Money } from "../ui/money";
import { MonthPicker } from "../ui/month-picker";
import { PageHeader } from "../ui/page-header";
import { ScreenEnter } from "../ui/screen-enter";
import { IconTile } from "../ui/tile";
import { useHoldPlace } from "../ui/use-hold-place";
import { LimitEditor } from "./limit-editor";
import type { BudgetsStore } from "./store";

export interface BudgetsPageProps {
  state: AppState;
  /** Lançamentos visíveis (já sem os apagados). */
  items: Transaction[];
  today: string;
  store: BudgetsStore;
  /** Volta da sub-tela. Embutida em Planejar não há para onde voltar. */
  onBack?: () => void;
  /** Dentro de Planejar, que já tem título: sai só o cabeçalho próprio. */
  embedded?: boolean;
  /** Limpa o erro global quando o editor do limite já mostra o motivo. */
  onDismissGlobalError?: () => void;
}

/**
 * A única linha aberta da página. `with` faz parte da chave porque, ao gravar, a categoria troca
 * de seção antes de a gravação responder: sem ele o editor abriria de novo na linha nova.
 */
interface OpenRow {
  categoryId: Ulid;
  with: "items" | "edit" | "define";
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
        <span class="line-clamp-2 break-words text-sm font-medium">{item.description}</span>
        <span class="mt-0.5 line-clamp-2 break-words text-xs text-muted">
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
 * que formam o gasto. Editar é um botão à parte, que abre o limite na própria linha: um
 * fecha o outro.
 *
 * Passar da meta é informação, não erro: a barra enche em `warning` e o texto diz
 * quanto passou, com o ícone — a gravidade não depende só da cor.
 */
function BudgetRow({
  row,
  state,
  open,
  onToggle,
  editor,
}: {
  row: BudgetStatus;
  state: AppState;
  open: "items" | "edit" | null;
  onToggle: (what: "items" | "edit", button: HTMLElement) => void;
  editor: ComponentChildren;
}) {
  const { category } = row;
  const over = row.level === "over";
  const expanded = open === "items";
  const editing = open === "edit";
  const [showAll, setShowAll] = useState(false);
  const listId = `budget-items-${row.budget.id}`;
  const shown = showAll ? row.items : row.items.slice(0, PREVIEW_COUNT);

  return (
    <li
      data-level={row.level}
      data-category={category.id}
      class="relative scroll-mt-4 scroll-mb-[calc(6rem+env(safe-area-inset-bottom))] px-4 py-3.5"
    >
      <div class="flex items-center gap-1">
        <button
          type="button"
          onClick={(event) => onToggle("items", event.currentTarget)}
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
          {/*
            O valor nunca encolhe, então quem cedia era o nome: com R$ 1.000.000,00 "Transporte"
            virava "Trans…" em 360 px. Sem lugar para os dois, o valor desce para a linha de baixo.
          */}
          <span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
            <span class="max-w-full min-w-0 text-[15px] font-medium break-words">
              {category.name}
            </span>
            <span class="ml-auto text-right">
              <span class="hf-num block text-[15px] font-semibold">{brl(row.spentMinor)}</span>
              <span class="hf-num block text-xs text-muted">de {brl(row.limitMinor)}</span>
            </span>
          </span>
        </button>
        <button
          type="button"
          data-edit=""
          onClick={(event) => onToggle("edit", event.currentTarget)}
          aria-expanded={editing}
          aria-label={`Editar limite de ${category.name}`}
          class="hf-press -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted"
        >
          <Icon name={editing ? "x" : "pencil-simple"} size={16} />
        </button>
      </div>

      <div class="mt-2">
        <BudgetBar ratio={row.usedRatio} level={row.level} label={`Limite de ${category.name}`} />
      </div>

      {/*
        A contagem de lançamentos só aparece com a linha expandida: na recolhida ela empurrava
        "sobram R$ X" para duas linhas em 345 px. O valor da direita nunca quebra.
      */}
      <p class="hf-num mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span class="min-w-0">
          {Math.floor(row.usedRatio * 100)}%
          {row.level === "warning" && (
            <span class="font-semibold text-warning-fg"> · perto do limite</span>
          )}
          {expanded && <span> · {countLabel(row.count)}</span>}
        </span>
        {over ? (
          <span class="inline-flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap text-warning-fg">
            <Icon name="warning" size={13} />
            passou {brl(row.overMinor)} do limite
          </span>
        ) : (
          <span class="shrink-0 whitespace-nowrap">sobram {brl(row.remainingMinor)}</span>
        )}
      </p>

      {editing && editor}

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
  open,
  onToggle,
  editor,
}: {
  spend: UnbudgetedSpend;
  month: string;
  open: boolean;
  onToggle: (button: HTMLElement) => void;
  editor: ComponentChildren;
}) {
  const { category } = spend;
  const name = category?.name ?? "Sem categoria";

  const canDefine = category !== null && isBudgetable(category);
  const content = (
    <>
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
        <span class="line-clamp-2 break-words text-[15px] font-medium">{name}</span>
        <span class="hf-num block truncate text-[13px] text-muted">
          {spend.spentMinor === 0 ? "Sem gasto" : brl(spend.spentMinor)} em {monthLabelShort(month)}
        </span>
      </span>
      {canDefine && (
        // O "+" é só a cara do convite: a linha inteira é o botão (seis botões "Definir meta"
        // de ~135 px espremiam o nome e o valor da linha).
        <span
          aria-hidden="true"
          class="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-accent-300"
        >
          <Icon
            name="plus"
            size={18}
            class={`transition-[rotate] duration-200 ease-out-soft ${open ? "rotate-45" : ""}`}
          />
        </span>
      )}
    </>
  );

  // "Sem categoria" não é uma categoria, e transferência/investimento não são gasto: sem meta,
  // e então a linha nem é botão.
  if (!canDefine) {
    return <li class="relative flex min-h-16 items-center gap-3 px-4">{content}</li>;
  }

  return (
    <li
      data-category={category.id}
      class="relative scroll-mt-4 scroll-mb-[calc(6rem+env(safe-area-inset-bottom))]"
    >
      <button
        type="button"
        data-define=""
        onClick={(event) => onToggle(event.currentTarget)}
        aria-expanded={open}
        aria-label={`Definir limite para ${name}`}
        class="hf-press flex min-h-16 w-full items-center gap-3 px-4 text-left
          focus-visible:-outline-offset-2"
      >
        {content}
      </button>
      {open && <div class="px-4 pb-3.5">{editor}</div>}
    </li>
  );
}

/**
 * Orçamento: a meta mensal de cada categoria contra o que já se gastou no mês.
 *
 * Estourar a meta é informação, não erro — a barra passa de 100% e o texto diz
 * quanto passou. As categorias sem limite ficam à parte, todas, com gasto ou não: a linha
 * inteira é o convite para definir um.
 */
export function BudgetsPage({
  state,
  items,
  today,
  store,
  onBack,
  embedded = false,
  onDismissGlobalError,
}: BudgetsPageProps) {
  const current = monthOf(today);
  // Mês e lado numa atualização só: separados, o conteúdo entraria uma vez pelo lado antigo.
  const [view, setView] = useState<{ month: string; dir: "next" | "back" }>({
    month: current,
    dir: "next",
  });
  const { month } = view;
  const [open, setOpen] = useState<OpenRow | null>(null);
  const openNow = useRef(open);
  openNow.current = open;
  // Linha que deve receber o foco: a que acabou de mudar de seção, ou a que abriu o editor.
  const [landing, setLanding] = useState<{ categoryId: Ulid; at: "row" | "opener" } | null>(null);
  const page = useRef<HTMLElement>(null);
  const holdPlace = useHoldPlace();

  const { rows, unbudgeted } = budgetReport(items, state, month);
  const empty = rows.length === 0 && unbudgeted.length === 0;
  const listed = new Set([...rows, ...unbudgeted].map((item) => item.category?.id));
  const withoutLimit: UnbudgetedSpend[] = [
    ...unbudgeted,
    ...budgetableCategories(state)
      .filter((category) => !listed.has(category.id))
      .map((category) => ({ category, spentMinor: 0, count: 0 })),
  ];
  const canDefine = withoutLimit.some(
    ({ category }) => category !== null && isBudgetable(category),
  );
  const spent = rows.reduce((sum, row) => sum + row.spentMinor, 0);
  const limit = rows.reduce((sum, row) => sum + row.limitMinor, 0);
  const over = rows.filter((row) => row.level === "over").length;
  const unbudgetedTotal = unbudgeted.reduce((sum, spend) => sum + spend.spentMinor, 0);
  const usedPercent = limit > 0 ? Math.floor((spent / limit) * 100) : 0;

  useEffect(() => {
    if (landing === null) return;
    const row = page.current?.querySelector(`[data-category="${CSS.escape(landing.categoryId)}"]`);
    const opener = landing.at === "opener" ? row?.querySelector<HTMLElement>("[data-edit]") : null;
    (opener ?? row?.querySelector("button"))?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "nearest" });
  }, [landing]);

  function changeMonth(next: string) {
    setView({ month: next, dir: next > month ? "next" : "back" });
    // O conteúdo remonta por mês: aberto, o editor perderia o que foi digitado e puxaria o foco
    // da seta. O foco fica nela, por isso não há `landing` aqui.
    if (open !== null && open.with !== "items") setOpen(null);
  }

  function toggle(next: OpenRow, button: HTMLElement) {
    // A linha aberta acima recolhe: sem segurar, a tocada subiria sob o dedo.
    holdPlace(button);
    const same = open?.categoryId === next.categoryId && open.with === next.with;
    setOpen(same ? null : next);
  }

  function editorFor(
    { id: categoryId, name }: { id: Ulid; name: string },
    spentMinor: number,
    currentMinor: number | null,
  ) {
    const settle = async (work: Promise<void>) => {
      await work;
      // Enquanto gravava a pessoa pode ter aberto outra linha: ela fica aberta e com o foco.
      if (openNow.current !== open) return;
      setOpen(null);
      setLanding({ categoryId, at: "row" });
    };
    return (
      <LimitEditor
        name={name}
        currentMinor={currentMinor}
        spentMinor={spentMinor}
        month={month}
        onSave={(limitMinor) => settle(store.set(categoryId, limitMinor))}
        onRemove={() => settle(store.remove(categoryId))}
        onClose={() => {
          setOpen(null);
          setLanding({ categoryId, at: "opener" });
        }}
        onDismissGlobalError={onDismissGlobalError}
      />
    );
  }

  /** O "+" não abre nada: leva à lista, onde cada linha já é o convite. */
  function goToWithoutLimit() {
    const first = page.current?.querySelector<HTMLElement>("[data-define]");
    first?.closest("section")?.scrollIntoView?.({ block: "start" });
    first?.focus({ preventScroll: true });
  }

  return (
    <section ref={page} aria-label={embedded ? "Limites do mês" : "Orçamento"}>
      {!embedded && (
        <PageHeader
          title="Orçamento"
          subtitle="Limite por categoria · vale todo mês"
          onBack={onBack}
          action={
            canDefine && (
              <button
                type="button"
                aria-label="Novo limite"
                onClick={goToWithoutLimit}
                class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface
                  text-fg shadow-[var(--hf-card-ring)]"
              >
                <Icon name="plus" size={20} />
              </button>
            )
          }
        />
      )}

      <div class={embedded ? "mt-4" : "mt-3"}>
        <MonthPicker month={month} current={current} onChange={changeMonth} />
        {/* Com o cabeçalho, quem diz é o subtítulo dele. */}
        {embedded && <p class="text-center text-[13px] text-muted">O limite vale todo mês</p>}
      </div>

      <ScreenEnter id={month} dir={view.dir} class="mt-3 flex flex-col gap-3">
        {empty && (
          <section aria-label="Sem limites" class="mt-4">
            <h2 class="text-xl font-bold tracking-[-0.01em]">Defina quanto gastar por categoria</h2>
            <p class="mt-2 max-w-[20rem] text-sm leading-normal text-muted text-pretty">
              O limite é um teto mensal: o app mostra quanto já foi, quanto resta e avisa quando
              chega perto. Nada é bloqueado.
            </p>
          </section>
        )}

        {/* Resumo: o gasto de todas as metas juntas contra a soma dos limites. */}
        {rows.length > 0 && (
          <section
            aria-label="Resumo dos limites"
            class="flex flex-col gap-2.5 rounded-3xl bg-surface p-5 shadow-[var(--hf-card-ring)]"
          >
            <p class="text-sm text-muted">Gasto nas categorias com limite</p>
            <p class="flex flex-wrap items-baseline gap-2">
              <Money minor={spent} size={30} />
              <span class="hf-num text-sm text-muted">de {brl(limit)}</span>
            </p>
            <div
              role="img"
              aria-label={`${usedPercent}% dos limites`}
              class="h-2.5 overflow-hidden rounded-full bg-surface-2"
            >
              {/* Acima de 100% a barra cheia muda para a cor de aviso, como a de cada limite. */}
              <GrowFill
                testId="summary-fill"
                share={Math.min(100, usedPercent) / 100}
                class={spent > limit ? "bg-warning" : "bg-accent"}
              />
            </div>
            <p
              class={`text-[13px] ${spent > limit ? "font-semibold text-warning-fg" : "text-muted"}`}
            >
              {usedPercent}% usado
              {over > 0 &&
                ` · ${over === 1 ? "1 categoria passou" : `${over} categorias passaram`} do limite`}
            </p>
          </section>
        )}

        {rows.length > 0 && (
          <>
            <h2 class="mx-1 mt-3 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
              Com limite
            </h2>
            <ul
              aria-label="Limites"
              class="divide-y divide-divider overflow-hidden rounded-[20px] bg-surface shadow-[var(--hf-card-ring)]"
            >
              {rows.map((row) => (
                <BudgetRow
                  key={row.budget.id}
                  row={row}
                  state={state}
                  open={
                    open?.categoryId === row.category.id && open.with !== "define"
                      ? open.with
                      : null
                  }
                  onToggle={(what, button) =>
                    toggle({ categoryId: row.category.id, with: what }, button)
                  }
                  editor={editorFor(row.category, row.spentMinor, row.limitMinor)}
                />
              ))}
            </ul>
          </>
        )}

        {withoutLimit.length > 0 && (
          <section aria-label="Sem limite" class="flex scroll-mt-4 flex-col gap-3">
            <div class="mx-1 mt-3 flex items-baseline justify-between">
              <h2 class="text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
                Sem limite
              </h2>
              {unbudgetedTotal > 0 && (
                <span class="hf-num text-[13px] font-semibold text-muted">
                  {brl(unbudgetedTotal)} em gastos
                </span>
              )}
            </div>
            <ul class="divide-y divide-divider overflow-hidden rounded-[20px] bg-surface shadow-[var(--hf-card-ring)]">
              {withoutLimit.map((spend) => (
                <UnbudgetedRow
                  key={spend.category?.id ?? "none"}
                  spend={spend}
                  month={month}
                  open={open?.with === "define" && open.categoryId === spend.category?.id}
                  onToggle={(button) => {
                    if (spend.category === null) return;
                    toggle({ categoryId: spend.category.id, with: "define" }, button);
                  }}
                  editor={
                    spend.category === null
                      ? null
                      : editorFor(spend.category, spend.spentMinor, null)
                  }
                />
              ))}
            </ul>
          </section>
        )}
      </ScreenEnter>
    </section>
  );
}
