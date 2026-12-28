import { monthGrid, WEEKDAYS } from "../../domain/dates/calendar";
import { type DailyExpenses, heatLevel } from "../../domain/projections/daily-expenses";
import { brl } from "../ui/money";

export interface HeatMapProps {
  month: string;
  daily: DailyExpenses;
  /** Hoje em 'YYYY-MM-DD', só para destacar a célula. */
  today: string;
  onPickDay: (date: string) => void;
}

/**
 * Porcentagem de `--color-expense` por degrau (índice = nível), misturada com
 * `surface-2`: o fundo da célula vazia é o mesmo, então o mapa herda os dois temas
 * sem hex novo. O dia de pico (100%) é o único que chega à cor cheia.
 */
const MIX = [0, 16, 34, 56, 78] as const;

/**
 * Lado a lado, sete dias de 44 px só cabem em 360 px sem vão entre eles: o vão mora dentro do
 * botão, em volta do quadrado pintado, e continua do mesmo tamanho para quem olha.
 */
const GRID = "-mx-[3px] grid grid-cols-7";

/** Dia futuro: só contorno, sem preenchimento (o neutro cheio é "dia sem gasto"). */
const FUTURE = "shadow-[inset_0_0_0_1px_var(--color-divider)]";

/**
 * Calendário do mês com a saída de cada dia, em passos discretos de cor.
 *
 * Passos e não gradiente contínuo: o olho lê "pouco / médio / bastante / o pior
 * dia" melhor que 30 tons parecidos. A intensidade é relativa ao maior dia do
 * mês, então um mês barato também mostra onde foi o pico.
 *
 * O valor não vai na célula (a ~9 px não se lia): fica no rótulo do botão, para o leitor
 * de tela, e no sheet do dia, que abre ao tocar. A privacidade troca só o texto: a forma
 * do mapa mostra distribuição, não quanto foi.
 *
 * Dia futuro (depois de `today`) é só contorno: o preenchimento neutro de "dia sem gasto"
 * era igual ao de um dia que ainda nem chegou, e os dois significam coisas opostas. A
 * legenda "menos → mais" diz que a cor é a intensidade e que o contorno é o que vem.
 */
export function HeatMap({ month, daily, today, onPickDay }: HeatMapProps) {
  const cells = monthGrid(month);
  // Corta as semanas finais que seriam só preenchimento do mês seguinte.
  const lastIn = cells.map((cell) => cell.inMonth).lastIndexOf(true);
  const shown = cells.slice(0, Math.ceil((lastIn + 1) / 7) * 7);

  return (
    <div class="mt-4">
      <div aria-hidden="true" class={`${GRID} text-center text-xs font-semibold text-muted`}>
        {WEEKDAYS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <div class={`mt-[3px] ${GRID}`}>
        {shown.map((cell) => {
          if (!cell.inMonth) return <span key={cell.date} aria-hidden="true" />;
          const amount = daily.byDay[cell.day - 1] ?? 0;
          const level = heatLevel(amount, daily.maxMinor);
          const peak = amount > 0 && amount === daily.maxMinor;
          const future = cell.date > today;
          const mix = peak ? 100 : MIX[level];
          return (
            <button
              key={cell.date}
              type="button"
              data-testid={`heat-day-${cell.day}`}
              data-level={level}
              data-future={future ? "true" : undefined}
              aria-label={`Dia ${cell.day}: ${
                future && amount === 0
                  ? "ainda não chegou"
                  : amount === 0
                    ? "sem saída"
                    : `saída de ${brl(amount)}`
              }`}
              onClick={() => onPickDay(cell.date)}
              class="hf-press flex min-w-0 p-[3px]"
            >
              <span
                aria-hidden="true"
                data-testid={`heat-tile-${cell.day}`}
                class={`flex h-12 min-w-0 flex-1 items-center justify-center rounded-[14px] ${
                  level === 0 ? (future ? FUTURE : "bg-surface-2") : ""
                } ${level >= 4 ? "text-on-expense" : ""} ${future && level === 0 ? "text-muted" : ""} ${
                  cell.date === today
                    ? "shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-accent)]"
                    : ""
                }`}
                style={
                  level === 0
                    ? undefined
                    : {
                        backgroundColor: `color-mix(in srgb, var(--color-expense) ${mix}%, var(--color-surface-2))`,
                      }
                }
              >
                <span class="hf-num text-[15px] leading-none font-bold">{cell.day}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p
        data-testid="heat-legend"
        class="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted"
      >
        <span>menos</span>
        <span aria-hidden="true" class="flex gap-1">
          {MIX.map((mix, level) => (
            <span
              key={mix}
              data-testid={`heat-legend-${level}`}
              class={`size-4 rounded-[5px] ${level === 0 ? "bg-surface-2" : ""}`}
              style={
                level === 0
                  ? undefined
                  : {
                      backgroundColor: `color-mix(in srgb, var(--color-expense) ${
                        level === MIX.length - 1 ? 100 : mix
                      }%, var(--color-surface-2))`,
                    }
              }
            />
          ))}
        </span>
        <span>mais</span>
        <span aria-hidden="true" class="flex items-center gap-1.5 pl-2">
          <span class={`size-4 rounded-[5px] ${FUTURE}`} />
          dia que ainda não chegou
        </span>
      </p>
    </div>
  );
}
