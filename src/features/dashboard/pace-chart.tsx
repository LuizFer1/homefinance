import type { SpendingPace } from "../../domain/projections/insights";
import { hideValues, MASK } from "../privacy/privacy";
import { shortBRL } from "../ui/money";

export interface PaceChartProps {
  pace: SpendingPace;
  /**
   * Gasto acumulado do mês anterior, dia a dia (`cumulativeExpense`), tracejado em
   * `muted`. Vazio quando não há mês anterior para comparar: a linha some em vez de zero.
   */
  previous?: number[];
  /** Mostra a régua vertical de "hoje" (só no mês corrente). */
  showToday: boolean;
  /** Rótulo curto do mês ("set"), para o eixo "1 set". */
  monthShort: string;
  /**
   * Despesa prevista no último dia (`forecast`): o acumulado ganha um prolongamento
   * tracejado de hoje até ela. `null` sem previsão (mês fechado, até o dia 5).
   */
  forecastMinor?: number | null;
}

const W = 318;
const H = 124;
const PAD_X = 4;
const PAD_TOP = 10;
const PAD_BOTTOM = 6;

/** "R$ 13 mil": o gráfico não tem eixo Y, então o número vai no próprio ponto, sem centavo. */
function pointLabel(minor: number): string {
  return hideValues.value ? MASK : `R$ ${shortBRL(minor)}`;
}

/**
 * Gasto acumulado por dia: o mês escolhido em linha cheia de acento com área,
 * o mês anterior inteiro tracejado e, no mês
 * corrente, a previsão tracejada em acento de hoje até o fim do mês. Sem mês
 * anterior não há comparação, e a linha tracejada some em vez de desenhar zero.
 *
 * Sem eixo Y, o gráfico rotula os dois pontos que importam: o valor de hoje, no ponto, e a
 * previsão, no fim da linha tracejada ("~R$ 13 mil"). Quem só vê o gráfico sabe onde vai
 * chegar sem procurar o número em outro card.
 *
 * Acumulado e não diário: o diário é serrilhado (aluguel num dia, nada no
 * outro) e esconde a pergunta que o card responde — "estou gastando mais rápido
 * que o normal?". A linha acumulada responde olhando só a inclinação.
 *
 * SVG à mão, sem biblioteca de gráfico: são duas polilinhas, e qualquer
 * biblioteca custaria mais que o app inteiro no teto de bundle.
 */
export function PaceChart({
  pace,
  showToday,
  monthShort,
  previous = [],
  forecastMinor = null,
}: PaceChartProps) {
  const days = pace.current.length;
  const shown = pace.current.slice(0, Math.max(pace.cutoff, 1));
  const forecastEnd = pace.cutoff > 0 && pace.cutoff < days ? forecastMinor : null;
  // A previsão entra no teto: senão o tracejado sairia por cima do gráfico.
  const max = Math.max(1, ...shown, ...previous, forecastEnd ?? 0);
  const x = (day: number) => PAD_X + ((day - 1) / Math.max(days - 1, 1)) * (W - 2 * PAD_X);
  const y = (value: number) => H - PAD_BOTTOM - (value / max) * (H - PAD_TOP - PAD_BOTTOM);

  const line = (values: number[]) =>
    values
      .slice(0, days)
      .map(
        (value, index) =>
          `${index === 0 ? "M" : "L"}${x(index + 1).toFixed(1)},${y(value).toFixed(1)}`,
      )
      .join(" ");

  const currentPath = line(shown);
  const lastX = x(shown.length);
  const lastY = y(shown[shown.length - 1] ?? 0);
  const area = `${currentPath} L${lastX.toFixed(1)},${H - PAD_BOTTOM} L${x(1).toFixed(1)},${H - PAD_BOTTOM} Z`;

  const todayShare = lastX / W;
  // Perto do fim do mês o ponto de hoje encosta no rótulo da previsão e os dois se
  // sobrepunham: aí fica só o da previsão, que já diz onde o mês termina.
  const todayLabel =
    pace.cutoff > 0 && !(forecastEnd !== null && todayShare > 0.7)
      ? pointLabel(shown[shown.length - 1] ?? 0)
      : null;
  // O rótulo de hoje não passa da borda: perto da esquerda ele nasce no ponto e cresce para
  // a direita; perto da direita, termina nele; no meio, fica centrado.
  const todayAlign =
    todayShare < 0.25
      ? { left: `${todayShare * 100}%`, transform: "translate(-6px, -170%)" }
      : todayShare > 0.75
        ? { right: `${(1 - todayShare) * 100}%`, transform: "translate(6px, -170%)" }
        : { left: `${todayShare * 100}%`, transform: "translate(-50%, -170%)" };

  const ticks = [1, 10, 20].filter((day) => !showToday || Math.abs(day - pace.cutoff) > 3);

  return (
    <figure class="mt-4">
      <div class="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          class="h-auto w-full overflow-visible"
          role="img"
          aria-label={
            previous.length > 0
              ? "Gasto acumulado por dia, comparado ao mês anterior"
              : "Gasto acumulado por dia"
          }
        >
          {/* Só as curvas se revelam: régua, ponto e rótulos já estão no lugar para ler. A `key`
              recomeça a revelação a cada mês, e não quando um lançamento muda o traçado. */}
          <g key={monthShort} class="hf-reveal">
            {previous.length > 0 && (
              <path
                data-testid="pace-previous"
                d={line(previous)}
                fill="none"
                stroke="var(--color-muted)"
                stroke-width="2"
                stroke-dasharray="4 4"
              />
            )}
            {forecastEnd !== null && (
              <path
                data-testid="pace-forecast"
                d={`M${lastX.toFixed(1)},${lastY.toFixed(1)} L${x(days).toFixed(1)},${y(forecastEnd).toFixed(1)}`}
                fill="none"
                stroke="var(--color-accent)"
                stroke-width="1.5"
                stroke-dasharray="4 4"
                stroke-linecap="round"
              />
            )}
            {pace.cutoff > 0 && (
              <>
                <path d={area} fill="color-mix(in srgb, var(--color-accent) 14%, transparent)" />
                <path
                  d={currentPath}
                  fill="none"
                  stroke="var(--color-accent)"
                  stroke-width="2.5"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                />
              </>
            )}
          </g>
          {showToday && (
            <line
              x1={lastX}
              x2={lastX}
              y1={PAD_TOP - 6}
              y2={H - PAD_BOTTOM}
              stroke="var(--color-muted)"
              stroke-width="1"
              opacity="0.5"
            />
          )}
          {pace.cutoff > 0 && (
            <circle
              cx={lastX}
              cy={lastY}
              r="5"
              fill="var(--color-accent)"
              stroke="var(--color-surface)"
              stroke-width="2.5"
            />
          )}
        </svg>
        {todayLabel !== null && (
          <span
            data-testid="pace-today-label"
            aria-hidden="true"
            class="hf-num absolute text-xs font-semibold whitespace-nowrap text-fg"
            style={{ top: `${(lastY / H) * 100}%`, ...todayAlign }}
          >
            {todayLabel}
          </span>
        )}
        {forecastEnd !== null && (
          <span
            data-testid="pace-forecast-label"
            aria-hidden="true"
            class="hf-num absolute right-0 text-xs font-medium whitespace-nowrap text-accent-300"
            style={{ top: `${(y(forecastEnd) / H) * 100}%`, transform: "translateY(-150%)" }}
          >
            ~{pointLabel(forecastEnd)}
          </span>
        )}
      </div>
      {/* Eixo em HTML, não em <text>: herda a fonte e o tamanho sem escalar com o SVG. */}
      <div aria-hidden="true" class="relative mt-2 h-4 text-xs text-muted">
        {ticks.map((day) => (
          <span
            key={day}
            class="hf-num absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0"
            style={{ left: `${(x(day) / W) * 100}%` }}
          >
            {day === 1 ? `1 ${monthShort}` : day}
          </span>
        ))}
        {showToday && (
          <span
            class="absolute -translate-x-1/2 font-medium text-accent-300"
            style={{ left: `${(lastX / W) * 100}%` }}
          >
            hoje
          </span>
        )}
        {(!showToday || days - pace.cutoff > 3) && (
          <span class="hf-num absolute right-0">{days}</span>
        )}
      </div>
    </figure>
  );
}
