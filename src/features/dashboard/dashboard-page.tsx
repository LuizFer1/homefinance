import { useState } from "preact/hooks";
import { budgetReport } from "../../domain/budgets/status";
import { shiftMonth } from "../../domain/dates/calendar";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { filterByMonth, monthlyTotals } from "../../domain/projections/breakdown";
import { capitalByKind, debtTotal } from "../../domain/projections/business";
import { categoriesAboveNormal } from "../../domain/projections/category-normal";
import { dailyExpenses, expensesOn } from "../../domain/projections/daily-expenses";
import { fixedVariable } from "../../domain/projections/fixed-variable";
import { forecast } from "../../domain/projections/forecast";
import { recurringMonth } from "../../domain/projections/free-money";
import { futureDated } from "../../domain/projections/future-dated";
import {
  averageSurplus,
  cashbackSummary,
  categoryBreakdown,
  cumulativeExpense,
  firstMonthOf,
  monthComparison,
  previousMonthComparison,
  SURPLUS_WINDOW_MONTHS,
  spendingPace,
} from "../../domain/projections/insights";
import { launchedBy } from "../../domain/projections/launched-by";
import {
  lastMonths,
  monthLabelLong,
  monthLabelShort,
  monthOf,
} from "../../domain/projections/periods";
import { savedInMonth } from "../../domain/reserves/balances";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { Button } from "../ui/button";
import { brl, wholeBRL } from "../ui/money";
import { MonthPicker } from "../ui/month-picker";
import { PageHeader } from "../ui/page-header";
import { ScreenEnter } from "../ui/screen-enter";
import { BusinessBlock } from "./business-block";
import { CalendarSheet } from "./calendar-sheet";
import { CategoryRows, CategoryStack, visibleRows, withBudgets } from "./category-rows";
import { DaySheet } from "./day-sheet";
import { ForecastHint, ForecastSheet } from "./forecast-sheet";
import { HistorySheet } from "./history-sheet";
import { hasSeveralAuthors, LaunchedSheet } from "./launched-sheet";
import { ListSheet } from "./list-sheet";
import { type MoreItem, MoreList } from "./more-list";
import { PaceCard } from "./pace-card";
import { Block, LIST, monthTitle, monthWord } from "./parts";
import { SummaryCard } from "./summary-card";

export interface DashboardPageProps {
  /** Já filtrados por `listTransactions`: o App calcula uma vez e reusa. */
  items: Transaction[];
  /** Resolve categorias, formas de pagamento e séries recorrentes. */
  state: AppState;
  /** Hoje em 'YYYY-MM-DD'. Vem de fora pelo mesmo motivo que no App. */
  today: string;
  /** Mês em que a pessoa estava antes de abrir uma sub-tela. Lido ao montar; sem ele, o corrente. */
  initialMonth?: string;
  onMonth?: (month: string) => void;
  /** Botão do estado vazio. */
  onGoHome?: () => void;
  /** Abre Limites, a partir do aviso de limite passado. Sem ele o aviso é só texto. */
  /** Abre os Limites no mês que está na tela. */
  onOpenBudgets?: (month: string) => void;
  /** Abre a tela Negócio (bens e dívidas). Sem ele o bloco Negócio fica sem o botão. */
  onOpenBusiness?: () => void;
  /** Perfil deste aparelho, para o "Você" nas linhas do dia. */
  currentUserId?: Ulid | null;
  /** Abre a edição de um lançamento da lista do dia. Sem ele, tocar na linha não faz nada. */
  onEdit?: (record: Transaction) => void;
  /**
   * Conta comercial ativa: o bloco "Negócio" aparece acima dos demais. Vem do App (a
   * conta ativa), e não de "existem bens": uma conta comercial recém-criada, sem bem
   * nenhum, também mostra o bloco, e a pessoal nunca.
   */
  business?: boolean;
}

/**
 * Quantos meses a série de barras compara. Mudar este número obriga a mudar o
 * título "Últimos 6 meses" e a frase "últimos seis meses" do vazio (em
 * `history-sheet` e na linha de "Ver mais") — por extenso, não dá para compor daqui.
 */
const HISTORY_MONTHS = 6;

/** "Transporte e Lazer passaram do limite do mês." — só as que estouraram. */
function overBudgetText(rows: { name: string }[]): string {
  const names = rows.map((row) => row.name);
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
  return `${list} ${names.length === 1 ? "passou" : "passaram"} do limite do mês.`;
}

/** Aviso de limite passado, como mais uma linha do card das categorias. */
const NOTICE =
  "flex min-h-[52px] w-full items-center gap-3 border-t border-divider py-2.5 text-left text-sm";

/** Os sheets de consulta. O do dia fica à parte: ele guarda qual dia, não só "aberto". */
type Sheet = "calendar" | "history" | "categories" | "launched" | "forecast";

/** Esqueleto do vazio: rosca-fantasma e barras tracejadas sobre a régua. */
function EmptyDashboard({ month, onGoHome }: { month: string; onGoHome?: () => void }) {
  return (
    <div class="mt-8">
      <div aria-hidden="true" class="flex items-end justify-between gap-6">
        <span class="mb-3 size-32 shrink-0 rounded-full border-[12px] border-neutral-800/70" />
        <span class="flex h-28 flex-1 items-end justify-end gap-2">
          {[48, 78, 35, 100, 66].map((height) => (
            <span
              key={height}
              class="max-w-8 flex-1 rounded-t-[4px] border border-b-0 border-dashed border-neutral-700"
              style={{ height: `${height}%` }}
            />
          ))}
        </span>
      </div>
      <div aria-hidden="true" class="hf-rule-both" />
      <h2 class="mt-8 text-xl font-medium">O resumo de {monthWord(month)} aparece aqui</h2>
      <p class="mt-2 max-w-80 text-sm leading-normal text-muted text-pretty">
        Toque no + para fazer o primeiro lançamento e ver saldo do mês, ritmo de gastos e para onde
        vai o dinheiro.
      </p>
      {onGoHome !== undefined && (
        <Button class="mt-6 min-h-11" variant="small" icon="arrow-right" onClick={onGoHome}>
          Ir para Início
        </Button>
      )}
    </div>
  );
}

/**
 * Resumo: "como estou indo", não só "quanto". (O arquivo e o componente seguem
 * `dashboard`: é o `id` da aba e o nome da feature; só o título visível mudou.)
 *
 * Só olha para trás: quanto sobrou, em que ritmo e para onde foi. O que vem mora em
 * Planejar. O que é consulta (calendário, seis meses, quem lançou, previsão) fica em
 * "Ver mais", a um toque, em vez de ocupar a rolagem. O seletor de mês recalcula tudo.
 */
export function DashboardPage({
  items,
  state,
  today,
  initialMonth,
  onMonth,
  onGoHome,
  onOpenBudgets,
  onOpenBusiness,
  currentUserId = null,
  onEdit,
  business = false,
}: DashboardPageProps) {
  const current = monthOf(today);
  // Mês e lado numa atualização só: separados, o conteúdo entraria uma vez pelo lado antigo.
  const [view, setView] = useState<{ month: string; dir: "next" | "back" }>({
    month: initialMonth ?? current,
    dir: "next",
  });
  const { month } = view;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  const header = (
    <>
      <PageHeader title="Resumo" action={<PrivacyToggle />} />
      <div class="mt-3">
        <MonthPicker
          month={month}
          current={current}
          onChange={(next) => {
            setView({ month: next, dir: next > month ? "next" : "back" });
            onMonth?.(next);
          }}
        />
      </div>
    </>
  );

  // Antes do vazio: um negócio com bens e dívidas e nenhum lançamento ainda precisa
  // enxergar o patrimônio. Resultado, receitas e despesas saem do mesmo `monthComparison`
  // do card do saldo, para os dois nunca discordarem.
  const businessBlock = business ? (
    <BusinessBlock
      month={monthComparison(items, month).current}
      capital={capitalByKind(Object.values(state.assets))}
      debtMinor={debtTotal(Object.values(state.debts))}
      monthName={monthWord(month)}
      changePercent={previousMonthComparison(items, month, today).balanceChangePercent}
      previousMonthShort={monthLabelShort(shiftMonth(month, -1))}
      onOpen={onOpenBusiness}
    />
  ) : null;

  if (items.length === 0) {
    return (
      <section aria-label="Resumo">
        {header}
        <ScreenEnter id={month} dir={view.dir}>
          {businessBlock !== null && <div class="mt-4">{businessBlock}</div>}
          <EmptyDashboard month={month} onGoHome={onGoHome} />
        </ScreenEnter>
      </section>
    );
  }

  const isCurrent = month === current;
  const monthItems = filterByMonth(items, month);
  const comparison = monthComparison(items, month);
  const launched = launchedBy(monthItems, state);
  const pace = spendingPace(items, month, today);
  const previous = previousMonthComparison(items, month, today);
  // Sem base (mês anterior antes do primeiro lançamento) não há curva: some em vez de zero.
  const previousCurve =
    previous.previous === null ? [] : cumulativeExpense(items, previous.previousMonth);
  // Médias só sobre os dias que já aconteceram: o mesmo corte do ritmo de gastos.
  const daily = dailyExpenses(items, month, pace.cutoff);
  const budgets = budgetReport(items, state, month).rows;
  const categories = withBudgets(
    categoryBreakdown(monthItems, state),
    budgets,
    categoriesAboveNormal(items, state, month, today),
  );
  const split = fixedVariable(items, state, month);
  const shown = visibleRows(categories);
  const overBudget = categories.filter((row) => row.budget?.level === "over");
  // Do mês do seletor, não de hoje: a barra de agosto mede contra a renda fixa de agosto.
  const categoryScale = recurringMonth(state, month).incomeMinor;
  const bars = monthlyTotals(items, lastMonths(`${month}-01`, HISTORY_MONTHS));
  // A sobra média não sai das barras: elas são 6 e terminam no mês escolhido; a média
  // olha os 12 fechados antes de hoje (+1 é o corrente, que `averageSurplus` descarta),
  // como o hub, para os dois painéis darem o mesmo número.
  const surplus = averageSurplus(
    monthlyTotals(items, lastMonths(`${current}-01`, SURPLUS_WINDOW_MONTHS + 1)),
    firstMonthOf(items),
    current,
  );
  const hasExpense = comparison.current.expenseMinor > 0;
  const expected = isCurrent ? forecast(items, state, today) : null;
  const showLaunched = !business && hasSeveralAuthors(launched);
  const title = monthTitle(month);

  // O `close` nativo do <dialog> dispara também quando o sheet fecha por prop. Sem
  // conferir quem está aberto, o evento atrasado de um sheet fecharia o seguinte.
  const close = (name: Sheet) => () => setSheet((open) => (open === name ? null : open));

  function closeDay() {
    // Mesma razão do `close` acima: depois de fechado, o evento nativo chega de
    // novo e reabriria o calendário por baixo de quem foi editar um lançamento.
    if (pickedDay === null) return;
    setPickedDay(null);
    setSheet("calendar");
  }

  const more: MoreItem[] = [
    // Sem despesa no mês não há calendário para abrir.
    ...(hasExpense
      ? [
          {
            id: "calendar",
            icon: "calendar-blank",
            label: "Saídas por dia",
            onOpen: () => setSheet("calendar"),
          },
        ]
      : []),
    {
      id: "history",
      icon: "clock-counter-clockwise",
      label: "Últimos 6 meses",
      onOpen: () => setSheet("history"),
    },
    ...(showLaunched
      ? [
          {
            id: "launched",
            icon: "users",
            label: "Quem lançou",
            onOpen: () => setSheet("launched"),
          },
        ]
      : []),
    ...(expected !== null
      ? [
          {
            id: "forecast",
            icon: "trend-up",
            label: "Previsão do mês",
            hint: <ForecastHint forecast={expected} />,
            onOpen: () => setSheet("forecast"),
          },
        ]
      : []),
  ];

  const overNotice = (
    <>
      <Icon name="warning" size={20} class="shrink-0 text-warning" />
      <span class="min-w-0 flex-1 text-pretty">{overBudgetText(overBudget)}</span>
    </>
  );

  return (
    <section aria-label="Resumo">
      {header}

      {/* Só o que é do mês entra pelo lado; o seletor fica, e com ele o foco na seta. */}
      <ScreenEnter id={month} dir={view.dir} class="mt-4 space-y-6">
        {businessBlock}

        <SummaryCard
          month={month}
          isCurrent={isCurrent}
          comparison={comparison}
          cutoff={pace.cutoff}
          future={futureDated(items, today)}
          savedMinor={savedInMonth(state, month)}
          cashback={cashbackSummary(monthItems, state)}
        />

        {hasExpense && (
          <Block title="Ritmo de gastos">
            <PaceCard
              month={month}
              isCurrent={isCurrent}
              pace={pace}
              previous={previous}
              previousCurve={previousCurve}
              forecastMinor={expected?.expectedExpenseMinor ?? null}
            />
          </Block>
        )}

        <Block title="Para onde foi">
          <div class={LIST}>
            {categories.length === 0 ? (
              <p class="py-4 text-sm text-muted">Nenhuma despesa em {monthLabelLong(month)}</p>
            ) : (
              <>
                <CategoryRows rows={shown} scaleMinor={categoryScale} />
                {overBudget.length > 0 &&
                  (onOpenBudgets === undefined ? (
                    <p data-testid="over-budget-notice" class={NOTICE}>
                      {overNotice}
                    </p>
                  ) : (
                    <button
                      type="button"
                      data-testid="over-budget-notice"
                      onClick={() => onOpenBudgets(month)}
                      class={`hf-press ${NOTICE}`}
                    >
                      {overNotice}
                      <Icon name="caret-right" size={16} class="shrink-0 text-muted" />
                    </button>
                  ))}
                {/* Com todas à vista o link continua: fixos e variáveis só existem no sheet. */}
                <button
                  type="button"
                  onClick={() => setSheet("categories")}
                  class="hf-press flex min-h-[52px] w-full items-center justify-between gap-3 border-t
                    border-divider text-left text-[15px] font-semibold text-accent-300"
                >
                  {categories.length > shown.length
                    ? `Ver as ${categories.length} categorias`
                    : "Ver gastos fixos e variáveis"}
                  <Icon name="caret-right" size={16} class="shrink-0" />
                </button>
              </>
            )}
          </div>
        </Block>

        <Block title="Ver mais">
          <MoreList items={more} />
        </Block>
      </ScreenEnter>

      <CalendarSheet
        open={sheet === "calendar"}
        month={month}
        daily={daily}
        today={today}
        onPickDay={(date) => {
          // Um <dialog> modal por vez: o do dia por cima deixaria o calendário aberto
          // por baixo, com dois grabbers e dois backdrops.
          setSheet(null);
          setPickedDay(date);
        }}
        onClose={close("calendar")}
      />
      <HistorySheet
        open={sheet === "history"}
        bars={bars}
        average={surplus}
        partialMonth={isCurrent ? month : undefined}
        onClose={close("history")}
      />
      <ListSheet
        open={sheet === "categories"}
        // Com a lista toda já na tela, "Todas as categorias" prometeria algo novo que não há.
        title={
          categories.length > shown.length ? "Todas as categorias" : "Gastos fixos e variáveis"
        }
        note={`${title} · ${brl(comparison.current.expenseMinor)} em ${categories.length} ${
          categories.length === 1 ? "categoria" : "categorias"
        }`}
        onClose={close("categories")}
      >
        <CategoryStack rows={categories} />
        {/* Reais inteiros: é leitura de proporção, não conferência de centavo. */}
        <p data-testid="fixed-variable" class="hf-num mt-3 mb-1 text-[13px] text-muted">
          {wholeBRL(split.fixedMinor)} fixos · {wholeBRL(split.variableMinor)} variáveis
        </p>
        <CategoryRows rows={categories} scaleMinor={categoryScale} variant="list" />
      </ListSheet>
      {/* A condição também vale aberto: um sync pode tirar o que o sheet mostra. */}
      <LaunchedSheet
        open={sheet === "launched" && showLaunched}
        rows={launched}
        users={state.users}
        note={title}
        onClose={close("launched")}
      />
      <ForecastSheet
        open={sheet === "forecast"}
        forecast={expected}
        hasIncome={comparison.current.incomeMinor > 0}
        note={title}
        onClose={close("forecast")}
      />
      <DaySheet
        date={pickedDay}
        items={pickedDay === null ? [] : expensesOn(items, pickedDay, state)}
        state={state}
        today={today}
        currentUserId={currentUserId}
        onEdit={(record) => {
          setSheet(null);
          onEdit?.(record);
        }}
        onClose={closeDay}
      />
    </section>
  );
}
