import type { ComponentChildren } from "preact";
import {
  type Forecast,
  roundToTens,
  SAVINGS_TARGET_PERCENT,
  savingsRate,
  zeroAllowance,
} from "../../domain/projections/forecast";
import type {
  CashbackSummary,
  MonthComparison,
  PreviousMonthComparison,
  SpendingPace,
} from "../../domain/projections/insights";
import { daysInMonth } from "../../domain/projections/insights";
import { monthLabelShort } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";
import { brl, compactBRL, MINUS, Money, wholeBRL } from "../ui/money";
import { PaceChart } from "./pace-chart";
import { monthWord } from "./parts";

export interface SummaryCardProps {
  month: string;
  /** O mês escolhido é o corrente (régua de "hoje" no ritmo). */
  isCurrent: boolean;
  comparison: MonthComparison;
  pace: SpendingPace;
  /** Comparação com o mês anterior no mesmo dia: dá os tiles, o chip e a curva tracejada. */
  previous: PreviousMonthComparison;
  /** Acumulado do mês anterior por dia; vazio sem mês anterior. */
  previousCurve: number[];
  /** Previsão de fechamento: só no mês corrente e depois do dia 5; `null` fora disso. */
  forecast: Forecast | null;
  /**
   * Quanto dos totais do mês corrente tem data depois de hoje (`futureDatedMinor`).
   * Com valor, o chip avisa em vez de dizer "Parcial · até hoje", que contradiria os totais.
   */
  futureMinor?: number;
  /** Líquido guardado nas reservas no mês (`savedInMonth`); negativo = saiu. */
  savedMinor: number;
  cashback: CashbackSummary;
  /** Ausente quando o mês não tem despesa: não há calendário para abrir. */
  onOpenCalendar?: () => void;
  onOpenHistory: () => void;
}

const CARD = "rounded-[24px] bg-surface p-5 shadow-[var(--hf-card-ring)]";

/**
 * Cabeçalho dos cards do Resumo: ícone em círculo de 32px, título e um aside à direita.
 *
 * O título encolhe com reticências (`min-w-0 truncate`) e o aside nunca quebra nem
 * encolhe (`shrink-0 whitespace-nowrap`): antes o título era `whitespace-nowrap` sem
 * `truncate` e vazava por cima do aside em 360 px ("Resumo do mês" sob o chip
 * "Parcial"). O `flex-wrap` leva o aside para a linha de baixo quando o título inteiro
 * não deixa lugar para ele; só um título que sozinho passa da largura vira reticências.
 */
export function CardHeader({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children?: ComponentChildren;
}) {
  return (
    <div class="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2">
          <Icon name={icon} size={16} />
        </span>
        <h3 data-testid="card-title" class="min-w-0 truncate text-base font-semibold">
          {title}
        </h3>
      </div>
      {children !== undefined && children !== null && children !== false && (
        <div data-testid="card-aside" class="ml-auto shrink-0 whitespace-nowrap">
          {children}
        </div>
      )}
    </div>
  );
}

function RowButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      class="hf-press flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm
        text-muted"
    >
      {label}
      <Icon name="caret-right" size={16} class="text-muted" />
    </button>
  );
}

/**
 * "15% acima de outubro". Acima é atenção (`warning`), não erro: gastar mais que no mês
 * anterior no meio do mês ainda tem conserto. Abaixo é a boa notícia, em verde; igual
 * fica neutro. O sinal vem já arredondado do domínio.
 */
function PaceChange({ percent, name }: { percent: number; name: string }) {
  if (percent === 0) {
    return (
      <>
        <strong class="font-medium">igual</strong> a {name}
      </>
    );
  }
  const above = percent > 0;
  return (
    <>
      <strong
        class={`rounded-full px-2.5 py-1 text-xs font-semibold ${
          above ? "bg-warning/15 text-warning" : "bg-income/15 text-income-fg"
        }`}
      >
        {Math.abs(percent)}% {above ? "acima" : "abaixo"}
      </strong>{" "}
      de {name}
    </>
  );
}

/** Porcentagem com o menos tipográfico: "−27%". */
function percentText(value: number): string {
  return value < 0 ? `${MINUS}${Math.abs(value)}%` : `${value}%`;
}

/**
 * O que a taxa de poupança projetada quer dizer, em português: o "~−64%" parecia erro de
 * digitação (til e menos empilhados) e não dizia 64% de quê. Negativa = gastaria a mais
 * do que ganha; positiva = guardaria uma parte do que ganha.
 */
function paceSentence(rate: number): string {
  if (rate < 0) return `No ritmo atual você gastaria ${Math.abs(rate)}% a mais do que ganha`;
  if (rate === 0) return "No ritmo atual você gastaria tudo o que ganha";
  return `No ritmo atual você guardaria ${rate}% do que ganha`;
}

/**
 * "Vão faltar ~R$ 960 no fim do mês, se continuar no ritmo atual". Com gasto único
 * fora da média, a frase diz de onde vem a conta: "(sem contar R$ 3.099 de gastos
 * únicos)". No lugar da
 * comparação com o normal no mês corrente: parcial contra mês inteiro enganava, a
 * previsão responde a mesma pergunta ("vai fechar bem?") com o mês inteiro. Faltar é
 * atenção (`warning`), não erro: ainda dá tempo de mudar. O sinal sai do valor já
 * arredondado à dezena, então "~R$ 0" nunca aparece.
 */
function ForecastLine({ forecast }: { forecast: Forecast }) {
  const rounded = roundToTens(forecast.expectedSurplusMinor);
  const tone = rounded < 0 ? "text-warning" : rounded > 0 ? "text-income-fg" : "text-muted";
  const oneOff =
    forecast.oneOffMinor > 0
      ? ` (sem contar ${wholeBRL(forecast.oneOffMinor)} de gastos únicos)`
      : "";
  return (
    <p data-testid="forecast-line" class={`flex items-start gap-2 text-sm ${tone}`}>
      <Icon name={rounded < 0 ? "trend-down" : "trend-up"} size={16} class="mt-0.5 shrink-0" />
      <span class="text-pretty">
        {rounded < 0
          ? `Vão faltar ~${wholeBRL(-rounded)} no fim do mês, se continuar no ritmo atual${oneOff}`
          : rounded > 0
            ? `Vão sobrar ~${wholeBRL(rounded)} no fim do mês, se continuar no ritmo atual${oneOff}`
            : `Deve fechar perto do zero, se continuar no ritmo atual${oneOff}`}
      </span>
    </p>
  );
}

/**
 * "Para fechar no zero ~R$ 30 por dia até o dia 30" e a média avulsa que a previsão
 * usa. A média diz "do dia a dia (avulso)" e não "variável": a recorrência de valor
 * variável fica fora dela (entra pela estimativa), e o "variável" de "Para onde foi"
 * a inclui — o mesmo nome para dois números diferentes confundiria.
 */
function ZeroBox({ forecast }: { forecast: Forecast }) {
  const allowance = zeroAllowance(forecast);
  return (
    <div data-testid="zero-box" class="mt-4 rounded-md border border-divider p-3 text-sm">
      {allowance !== null && (
        <p class="text-pretty">
          {allowance > 0
            ? `Para fechar no zero: ~${wholeBRL(allowance)} por dia até o dia ${forecast.daysInMonth}`
            : "As contas que ainda vêm já passam do saldo do mês"}
        </p>
      )}
      <p class={`text-muted text-pretty ${allowance !== null ? "mt-1" : ""}`}>
        Sua média até aqui: ~{wholeBRL(forecast.casualDailyMinor)} por dia no gasto do dia a dia
        (avulso{forecast.oneOffMinor > 0 ? ", sem os gastos únicos" : ""})
      </p>
    </div>
  );
}

/**
 * "Como estou": o que já aconteceu no mês, mais o que vem (só no mês corrente).
 *
 * Dois cards, um por tempo verbal: "Resumo do mês" (saldo, receitas, despesas e poupança,
 * o presente) e "Para onde vai" (previsão e meta diária, o futuro). Juntos num card só,
 * presente e previsão se misturavam em quatro tamanhos de texto e três cores de aviso.
 * Depois vem o ritmo de gastos, com o calendário e os seis meses a uma linha de distância.
 */
export function SummaryCard({
  month,
  isCurrent,
  comparison,
  pace,
  previous,
  previousCurve,
  forecast,
  futureMinor = 0,
  savedMinor,
  cashback,
  onOpenCalendar,
  onOpenHistory,
}: SummaryCardProps) {
  const summary = comparison.current;
  // Só mês fechado compara o saldo; o mês corrente tem a previsão no lugar.
  const delta = isCurrent ? null : comparison.deltaMinor;
  const up = delta !== null && delta >= 0;
  const hasExpense = summary.expenseMinor > 0;
  const rate = savingsRate(summary.incomeMinor, summary.expenseMinor);
  const shownForecast = isCurrent ? forecast : null;
  const prevName = monthWord(previous.previousMonth);
  const prevTitle = prevName.replace(/^./u, (letter) => letter.toLocaleUpperCase("pt-BR"));
  const change = previous.expenseChangePercent;
  const hasFuture = isCurrent && futureMinor > 0;
  // Os totais somam o mês inteiro; com data futura dentro deles "até hoje" mentiria.
  const partialChip = (
    <span
      data-testid="partial-chip"
      class="inline-flex h-7 items-center rounded-full px-2.5 text-xs font-semibold
        whitespace-nowrap text-muted shadow-[inset_0_0_0_1px_var(--color-divider)]"
    >
      {hasFuture
        ? `Inclui ${brl(futureMinor)} com data futura`
        : `Parcial · até ${pace.cutoff} ${monthLabelShort(month)}`}
    </span>
  );

  return (
    <>
      {/*
        "Como estou": só o que já aconteceu. Dois tamanhos de texto no corpo (o saldo em 36 e
        o resto em `text-sm`), para o olho ler o número e depois o contexto. O que é previsão
        mora no card de baixo ("Para onde vai"), que nem existe no mês fechado.
      */}
      <section aria-label="Saldo do mês" class={CARD}>
        <CardHeader icon="chart-pie-slice" title="Resumo do mês">
          {isCurrent && !hasFuture && partialChip}
        </CardHeader>
        {/* O aviso é mais longo que o título deixa sobrar: vai numa linha própria (345 px). */}
        {hasFuture && <p class="mt-2">{partialChip}</p>}
        <h3 class="mt-4 text-sm text-muted">Saldo do mês</h3>
        <p class="mt-1">
          <Money
            minor={summary.balanceMinor}
            size={36}
            testId="dashboard-balance"
            class={summary.balanceMinor < 0 ? "text-expense-fg" : ""}
          />
        </p>
        {delta !== null && (
          <p
            class={`mt-2 flex items-center gap-2 text-sm ${
              up ? "text-income-fg" : "text-expense-fg"
            }`}
          >
            <Icon name={up ? "trend-up" : "trend-down"} size={16} />
            {delta === 0
              ? "Igual ao seu normal"
              : `${brl(Math.abs(delta))} a ${up ? "mais" : "menos"} que o seu normal`}
          </p>
        )}
        <div class="mt-3 text-sm">
          <div class="flex min-h-12 items-center gap-2.5 border-b border-divider">
            <span aria-hidden="true" class="size-2.5 rounded-full bg-income" />
            <span class="flex-1">Receitas</span>
            <span data-testid="total-income" class="hf-num font-semibold">
              {brl(summary.incomeMinor)}
            </span>
          </div>
          <div class="flex min-h-12 items-center gap-2.5">
            <span aria-hidden="true" class="size-2.5 rounded-full bg-expense" />
            <span class="flex-1">Despesas</span>
            <span data-testid="total-expense" class="hf-num font-semibold">
              {brl(summary.expenseMinor)}
            </span>
          </div>
        </div>
        <p class="sr-only">
          {comparison.count} {comparison.count === 1 ? "lançamento" : "lançamentos"} no mês.
        </p>
        {/* Sem receita não há "% da renda": fica só o saldo. */}
        {rate !== null && (
          <p data-testid="savings-rate" class="mt-3 text-sm text-muted text-pretty">
            Taxa de poupança{" "}
            <strong class="hf-num font-semibold text-fg">{percentText(rate)}</strong> no mês
            <span class="text-muted"> · alvo: {SAVINGS_TARGET_PERCENT}% da renda</span>
          </p>
        )}
        {/*
          Guardar não é despesa, então não abate a taxa: ela já é parte do que sobrou. A
          linha só diz para onde foi (ou de onde veio) uma parte; líquido zero some.
        */}
        {savedMinor !== 0 && (
          <p data-testid="reserves-line" class="hf-num mt-1 text-sm text-muted text-pretty">
            {compactBRL(Math.abs(savedMinor))}{" "}
            {savedMinor < 0 ? "saíram das reservas" : "foram para reservas"}{" "}
            {isCurrent ? "neste mês" : "no mês"}
          </p>
        )}

        <div aria-hidden="true" class="hf-rule mt-4" />
        {onOpenCalendar !== undefined && (
          <>
            <RowButton label="Saídas por dia" onClick={onOpenCalendar} />
            <div aria-hidden="true" class="hf-rule" />
          </>
        )}
        <RowButton label="Últimos 6 meses" onClick={onOpenHistory} />

        {/*
          Só com cashback de verdade: "R$ 0,00 de cashback" num card próprio ocupava
          a tela para dizer que não aconteceu nada.
        */}
        {cashback.totalMinor > 0 && (
          <p data-testid="cashback-line" class="hf-num mt-2 text-sm text-muted text-pretty">
            {brl(cashback.totalMinor)} de cashback
            {cashback.purchases > 0 &&
              ` · ${cashback.purchases} ${
                cashback.purchases === 1 ? "compra" : "compras"
              } no crédito e débito`}
          </p>
        )}
      </section>

      {/*
        "Para onde vai": a previsão e a meta diária, só no mês corrente depois do dia 5
        (`forecast` nulo fora disso). Não muda número nenhum: é a mesma conta, num card à parte
        para o presente e o futuro não se misturarem. O "No ritmo atual" mora aqui, e não na
        taxa de poupança, porque é projeção.
      */}
      {shownForecast !== null && (
        <section aria-label="Para onde vai" class={CARD}>
          <CardHeader icon="target" title="Para onde vai" />
          <div class="mt-4">
            <ForecastLine forecast={shownForecast} />
          </div>
          {rate !== null && shownForecast.expectedSavingsRate != null && (
            <p data-testid="savings-pace" class="mt-1 text-sm text-muted text-pretty">
              {paceSentence(shownForecast.expectedSavingsRate)}
            </p>
          )}
          <ZeroBox forecast={shownForecast} />
        </section>
      )}

      {hasExpense && (
        <section aria-label="Ritmo de gastos" class={CARD}>
          <CardHeader icon="trend-up" title="Ritmo de gastos" />
          <div class="mt-4 grid grid-cols-2 gap-2.5">
            <div class="rounded-2xl bg-surface-2 px-3.5 py-3">
              <p class="text-xs text-muted">
                {isCurrent ? `Até hoje, dia ${pace.cutoff}` : `No mês, até o dia ${pace.cutoff}`}
              </p>
              <p class="hf-num mt-1 text-lg font-semibold tracking-[-0.01em]">
                {brl(pace.spentMinor)}
              </p>
            </div>
            {previous.previous !== null && (
              <div class="rounded-2xl bg-surface-2 px-3.5 py-3">
                <p class="text-xs text-muted">
                  {isCurrent
                    ? `${prevTitle}, no dia ${Math.min(previous.cutoff, daysInMonth(previous.previousMonth))}`
                    : `${prevTitle}, no mês`}
                </p>
                <p class="hf-num mt-1 text-lg font-semibold tracking-[-0.01em]">
                  {brl(previous.previous.expenseMinor)}
                </p>
              </div>
            )}
          </div>
          <div class="mt-3.5 flex flex-wrap items-center gap-2">
            {change !== null && change !== 0 && (
              // O texto vem do `data-text`: o leitor de tela e os testes leem a frase completa
              // (sr-only), e o chip não repete a mesma string na árvore.
              <span
                data-testid="pace-chip"
                aria-hidden="true"
                data-text={`${Math.abs(change)}% ${change > 0 ? "acima" : "abaixo"} de ${prevName}`}
                class={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold
                  whitespace-nowrap after:content-[attr(data-text)] ${
                    change > 0 ? "bg-warning/15 text-warning" : "bg-income/15 text-income-fg"
                  }`}
              >
                <Icon name={change > 0 ? "trend-up" : "trend-down"} size={13} />
              </span>
            )}
            {isCurrent && change !== null && change !== 0 && (
              <span class="text-[13px] text-muted">mesmo dia do mês</span>
            )}
            <p data-testid="pace-sentence" class="sr-only">
              {brl(pace.spentMinor)} {isCurrent ? `até o dia ${pace.cutoff}` : "no mês"}
              {change !== null && (
                <>
                  {" — "}
                  <PaceChange percent={change} name={prevName} />
                </>
              )}
            </p>
          </div>
          <PaceChart
            pace={pace}
            showToday={isCurrent}
            monthShort={monthLabelShort(month)}
            previous={previousCurve}
            forecastMinor={shownForecast?.expectedExpenseMinor ?? null}
          />
          <p class="mt-3.5 flex flex-wrap items-center gap-4 text-[13px] text-muted">
            <span class="flex items-center gap-2">
              <span aria-hidden="true" class="h-[3px] w-4 rounded-full bg-accent" />
              {monthWord(month).replace(/^./u, (l) => l.toLocaleUpperCase("pt-BR"))}
            </span>
            {previousCurve.length > 0 && (
              <span class="flex items-center gap-2">
                <span aria-hidden="true" class="w-4 border-t-2 border-dashed border-muted" />
                {prevTitle}
              </span>
            )}
            {shownForecast !== null && (
              <span class="flex items-center gap-2">
                <span aria-hidden="true" class="w-4 border-t-2 border-dashed border-accent" />
                previsão
              </span>
            )}
          </p>
        </section>
      )}
    </>
  );
}
