import type { ComponentChildren } from "preact";
import type { PreviousMonthComparison, SpendingPace } from "../../domain/projections/insights";
import { daysInMonth } from "../../domain/projections/insights";
import { monthLabelShort } from "../../domain/projections/periods";
import { brl } from "../ui/money";
import { PaceChart } from "./pace-chart";
import { CARD, monthTitle, monthWord } from "./parts";

export interface PaceCardProps {
  month: string;
  /** O mês escolhido é o corrente (régua de "hoje"). */
  isCurrent: boolean;
  pace: SpendingPace;
  /** Comparação com o mês anterior no mesmo dia. */
  previous: PreviousMonthComparison;
  /** Acumulado do mês anterior por dia; vazio sem mês anterior. */
  previousCurve: number[];
  /** Despesa prevista no fim do mês; `null` sem previsão. */
  forecastMinor: number | null;
}

/**
 * "35% acima de novembro no mesmo dia". Acima é atenção (`warning`), não erro: gastar mais
 * que no mês anterior no meio do mês ainda tem conserto. Abaixo é a boa notícia, em verde;
 * igual fica neutro. O sinal vem já arredondado do domínio.
 */
function PaceSentence({
  percent,
  name,
  isCurrent,
}: {
  percent: number;
  name: string;
  isCurrent: boolean;
}) {
  const tone = percent > 0 ? "text-warning" : percent < 0 ? "text-income-fg" : "";
  return (
    <p data-testid="pace-sentence" class="text-[15px] text-pretty">
      <strong class={`font-semibold ${tone}`}>
        {percent === 0
          ? `Igual a ${name}`
          : `${Math.abs(percent)}% ${percent > 0 ? "acima" : "abaixo"} de ${name}`}
      </strong>{" "}
      <span class="text-muted">{isCurrent ? "no mesmo dia" : "no mês"}</span>
    </p>
  );
}

/** Traço da curva, o nome e o valor dela: a legenda é também o lugar dos dois números. */
function Legend({
  line,
  label,
  children,
}: {
  line: string;
  label: string;
  children?: ComponentChildren;
}) {
  return (
    <div>
      <dt class="flex items-center gap-1.5 text-[13px] text-muted">
        <span aria-hidden="true" class={`w-4 shrink-0 ${line}`} />
        {label}
      </dt>
      {children !== undefined && (
        <dd class="hf-num mt-0.5 text-[15px] font-semibold">{children}</dd>
      )}
    </div>
  );
}

/** "Ritmo de gastos": o acumulado do mês contra o mês anterior no mesmo dia. */
export function PaceCard({
  month,
  isCurrent,
  pace,
  previous,
  previousCurve,
  forecastMinor,
}: PaceCardProps) {
  const change = previous.expenseChangePercent;
  const prevTitle = monthTitle(previous.previousMonth);
  // Dia 31 contra fevereiro: o corte do mês anterior é o último dia que ele tem.
  const prevDay = Math.min(previous.cutoff, daysInMonth(previous.previousMonth));

  return (
    <div class={CARD}>
      {change !== null && (
        <PaceSentence
          percent={change}
          name={monthWord(previous.previousMonth)}
          isCurrent={isCurrent}
        />
      )}
      <PaceChart
        pace={pace}
        showToday={isCurrent}
        monthShort={monthLabelShort(month)}
        previous={previousCurve}
        forecastMinor={forecastMinor}
      />
      <dl class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        <Legend line="h-[3px] rounded-full bg-accent" label={isCurrent ? "Até hoje" : "Total"}>
          <span data-testid="pace-spent">{brl(pace.spentMinor)}</span>
        </Legend>
        {previous.previous !== null && (
          <Legend
            line="border-t-2 border-dashed border-muted"
            label={isCurrent ? `${prevTitle}, dia ${prevDay}` : prevTitle}
          >
            <span data-testid="pace-previous-spent">{brl(previous.previous.expenseMinor)}</span>
          </Legend>
        )}
        {/* No último dia não sobra trecho a prever: o gráfico não desenha a linha, nem a legenda. */}
        {forecastMinor !== null && pace.cutoff < pace.current.length && (
          // Sem valor aqui: ele já está no fim da linha tracejada, no próprio gráfico.
          <Legend line="border-t-2 border-dashed border-accent" label="Previsão" />
        )}
      </dl>
    </div>
  );
}
