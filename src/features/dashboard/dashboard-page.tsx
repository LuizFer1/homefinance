import { useState } from "preact/hooks";
import { budgetReport } from "../../domain/budgets/status";
import { upcomingInvoices } from "../../domain/cards/upcoming-invoices";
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
import { nextMonthFreeMoney, recurringMonth } from "../../domain/projections/free-money";
import { futureDatedMinor } from "../../domain/projections/future-dated";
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
import { upcomingRecurrences } from "../../domain/recurrence/upcoming";
import { savedInMonth } from "../../domain/reserves/balances";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { Button } from "../ui/button";
import { brl, wholeBRL } from "../ui/money";
import { MonthPicker } from "../ui/month-picker";
import { PageHeader } from "../ui/page-header";
import { BusinessBlock } from "./business-block";
import { CalendarSheet } from "./calendar-sheet";
import { CategoryRows, CategoryStack, visibleRows, withBudgets } from "./category-rows";
import { DaySheet } from "./day-sheet";
import { FreeMoneyCard } from "./free-money";
import { HistorySheet } from "./history-sheet";
import { ListSheet } from "./list-sheet";
import { Block, monthWord, TextLink } from "./parts";
import { CardHeader, SummaryCard } from "./summary-card";
import { UPCOMING_PREVIEW, UpcomingList } from "./upcoming-list";

export interface DashboardPageProps {
  /** Já filtrados por `listTransactions`: o App calcula uma vez e reusa. */
  items: Transaction[];
  /** Resolve categorias, formas de pagamento e séries recorrentes. */
  state: AppState;
  /** Hoje em 'YYYY-MM-DD'. Vem de fora pelo mesmo motivo que no App. */
  today: string;
  /** Botão do estado vazio. */
  onGoHome?: () => void;
  /** Abre o Orçamento. Sem ele, o link "Ver orçamento" não tem para onde levar e some. */
  onOpenBudgets?: () => void;
  /**
   * Abre o lançamento de receita recorrente ("Cadastrar salário" do card sem renda fixa).
   * Sem ele o card só explica, sem botão.
   */
  onRegisterIncome?: () => void;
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
 * `history-sheet` e no card do saldo) — por extenso, não dá para compor daqui.
 */
const HISTORY_MONTHS = 6;
/** Janela dos "Recorrentes a caminho". */
const UPCOMING_DAYS = 30;

/** "Transporte e Lazer passaram da meta do mês." — só as que estouraram. */
function overBudgetText(rows: { name: string }[]): string {
  const names = rows.map((row) => row.name);
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
  return `${list} ${names.length === 1 ? "passou" : "passaram"} do limite do mês.`;
}

/** Os sheets de consulta. O do dia fica à parte: ele guarda qual dia, não só "aberto". */
type Sheet = "calendar" | "history" | "categories" | "upcoming";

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
        Registre o primeiro lançamento em Início para ver saldo do mês, ritmo de gastos e para onde
        vai o dinheiro.
      </p>
      {onGoHome !== undefined && (
        <Button class="mt-6" variant="small" icon="arrow-right" onClick={onGoHome}>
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
 * Três blocos, um por pergunta: **Como estou** (saldo com o ritmo colado),
 * **Para onde foi** (categorias com a meta na própria linha) e **O que vem**
 * (dinheiro livre e recorrentes, só no mês corrente). O que é consulta —
 * calendário, seis meses, listas inteiras — fica a um toque, num sheet, em vez
 * de ocupar a rolagem. O seletor de mês recalcula tudo.
 */
export function DashboardPage({
  items,
  state,
  today,
  onGoHome,
  onOpenBudgets,
  onRegisterIncome,
  currentUserId = null,
  onEdit,
  business = false,
}: DashboardPageProps) {
  const current = monthOf(today);
  const [month, setMonth] = useState(current);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  const header = (
    <>
      <PageHeader title="Resumo" action={<PrivacyToggle />} />
      {/*
        O histórico dos meses tem uma entrada só, a linha "Últimos 6 meses" do card do saldo:
        o ícone ao lado do seletor abria o mesmo sheet e a tela parecia ter duas coisas.
      */}
      <div class="mt-3">
        <MonthPicker month={month} current={current} onChange={setMonth} />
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
    />
  ) : null;

  if (items.length === 0) {
    return (
      <section aria-label="Resumo">
        {header}
        {businessBlock !== null && <div class="mt-5">{businessBlock}</div>}
        <EmptyDashboard month={month} onGoHome={onGoHome} />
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
  const upcoming = isCurrent ? upcomingRecurrences(state, today, UPCOMING_DAYS) : [];
  const invoices = isCurrent ? upcomingInvoices(state, today, UPCOMING_DAYS) : [];
  const upcomingCount = invoices.length + upcoming.length;
  // O preview conta faturas e recorrentes juntas; as faturas vêm primeiro.
  const previewInvoices = invoices.slice(0, UPCOMING_PREVIEW);
  const previewItems = upcoming.slice(0, UPCOMING_PREVIEW - previewInvoices.length);
  // Só no mês corrente: "mês que vem" de um mês passado já aconteceu e está no extrato.
  const free = isCurrent ? nextMonthFreeMoney(state, today) : null;
  const showFree = free !== null && (free.incomeMinor > 0 || free.expenseMinor > 0);
  const hasExpense = comparison.current.expenseMinor > 0;
  const label = monthLabelLong(month);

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

  return (
    <section aria-label="Resumo">
      {header}
      {/* O seletor já diz o mês; a forma por extenso fica para o leitor de tela. */}
      <p class="sr-only">{label}</p>

      <div class="mt-5 space-y-7">
        {businessBlock}

        <Block title="Como estou">
          <SummaryCard
            month={month}
            isCurrent={isCurrent}
            comparison={comparison}
            pace={pace}
            previous={previous}
            previousCurve={previousCurve}
            forecast={isCurrent ? forecast(items, state, today) : null}
            futureMinor={isCurrent ? futureDatedMinor(items, today) : 0}
            savedMinor={savedInMonth(state, month)}
            cashback={cashbackSummary(monthItems, state)}
            onOpenCalendar={hasExpense ? () => setSheet("calendar") : undefined}
            onOpenHistory={() => setSheet("history")}
          />
        </Block>

        <Block
          title="Para onde foi"
          aside={
            categories.length > 0
              ? `${categories.length} ${categories.length === 1 ? "categoria" : "categorias"}`
              : undefined
          }
        >
          <section
            aria-label="Gastos por categoria"
            class="rounded-[24px] bg-surface p-5 shadow-[var(--hf-card-ring)]"
          >
            <CardHeader icon="chart-pie-slice" title="Gastos por categoria">
              {categories.length > 0 && (
                <span class="hf-num text-[13px] font-medium text-muted">
                  {brl(comparison.current.expenseMinor)}
                </span>
              )}
            </CardHeader>
            {categories.length === 0 ? (
              <p class="mt-4 text-sm text-muted">Nenhuma despesa em {label}</p>
            ) : (
              <>
                <div class="mt-4">
                  <CategoryStack rows={categories} />
                </div>
                {/* Reais inteiros: é leitura de proporção, não conferência de centavo. */}
                <p data-testid="fixed-variable" class="hf-num mt-3 text-xs text-muted">
                  {wholeBRL(split.fixedMinor)} fixos · {wholeBRL(split.variableMinor)} variáveis
                </p>
                <div class="mt-1">
                  <CategoryRows rows={shown} scaleMinor={categoryScale} />
                </div>
                {overBudget.length > 0 && (
                  <p
                    data-testid="over-budget-notice"
                    class="mt-3 flex items-start gap-3 rounded-2xl bg-warning/12 p-3.5 text-sm
                      text-pretty"
                  >
                    <Icon name="warning" size={20} class="mt-0.5 shrink-0 text-warning" />
                    {overBudgetText(overBudget)}
                  </p>
                )}
              </>
            )}
            {(categories.length > shown.length ||
              (onOpenBudgets !== undefined && budgets.length > 0)) && (
              // Largura pelo conteúdo e quebra de linha, não duas colunas fixas: em `grid-cols-2` o
              // rótulo era cortado ("Ver todas a…") e um link sozinho ficava na coluna da direita.
              <div class="mt-4 flex flex-wrap gap-2.5">
                {categories.length > shown.length && (
                  <Button variant="outline" onClick={() => setSheet("categories")}>
                    Ver todas as {categories.length}
                  </Button>
                )}
                {onOpenBudgets !== undefined && budgets.length > 0 && (
                  <Button variant="outline" onClick={onOpenBudgets}>
                    Ver orçamento
                  </Button>
                )}
              </div>
            )}
          </section>
        </Block>

        {/* Dois autores *reais*: "Sem autor" ao lado de uma pessoa só não compara ninguém. */}
        {!business && launched.filter((row) => row.userId !== null).length > 1 && (
          <section
            aria-label="Quem lançou"
            class="rounded-[24px] bg-surface p-5 shadow-[var(--hf-card-ring)]"
          >
            <CardHeader icon="users" title="Quem lançou" />
            <ul class="mt-3 text-sm">
              {launched.map((row) => (
                <li
                  key={row.userId ?? "none"}
                  class="flex min-h-11 items-center gap-2.5 border-b border-divider last:border-b-0"
                >
                  <span
                    aria-hidden="true"
                    class="size-2.5 rounded-full"
                    style={{ backgroundColor: cssVarForToken(row.color) }}
                  />
                  <span class="min-w-0 flex-1 truncate">{row.name}</span>
                  <span class="hf-num font-semibold">{brl(row.expenseMinor)}</span>
                </li>
              ))}
            </ul>
            <p class="mt-2 text-xs text-muted text-pretty">
              Quem importa a fatura fica com os lançamentos dela.
            </p>
          </section>
        )}

        {(showFree || upcomingCount > 0) && (
          <Block title="O que vem">
            {showFree && <FreeMoneyCard free={free} onRegisterIncome={onRegisterIncome} />}
            {upcomingCount > 0 && (
              <section
                aria-label="Próximas saídas"
                class="rounded-[24px] bg-surface p-5 shadow-[var(--hf-card-ring)]"
              >
                <CardHeader icon="calendar-blank" title="Próximas saídas">
                  <span class="text-[13px] text-muted">próximos {UPCOMING_DAYS} dias</span>
                </CardHeader>
                <UpcomingList
                  invoices={previewInvoices}
                  items={previewItems}
                  state={state}
                  today={today}
                />
                {upcomingCount > UPCOMING_PREVIEW && (
                  <TextLink caret onClick={() => setSheet("upcoming")}>
                    Ver todas as {upcomingCount}
                  </TextLink>
                )}
              </section>
            )}
          </Block>
        )}
      </div>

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
        title="Todas as categorias"
        note={`${monthWord(month)[0]?.toLocaleUpperCase("pt-BR")}${monthWord(month).slice(1)} · ${brl(
          comparison.current.expenseMinor,
        )} em ${categories.length} ${categories.length === 1 ? "categoria" : "categorias"}`}
        onClose={close("categories")}
      >
        <CategoryRows rows={categories} scaleMinor={categoryScale} variant="list" />
      </ListSheet>
      <ListSheet
        open={sheet === "upcoming"}
        title="Próximas saídas"
        note={`próximos ${UPCOMING_DAYS} dias`}
        onClose={close("upcoming")}
      >
        <UpcomingList invoices={invoices} items={upcoming} state={state} today={today} sheet />
      </ListSheet>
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
