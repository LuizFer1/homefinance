import { monthGrid, WEEKDAYS } from "../../domain/dates/calendar";
import { type DailyExpenses, heatLevel } from "../../domain/projections/daily-expenses";
import { brl, shortBRL } from "../ui/money";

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
 * Calendário do mês com a saída de cada dia, em passos discretos de cor.
 *
 * Passos e não gradiente contínuo: o olho lê "pouco / médio / bastante / o pior
 * dia" melhor que 30 tons parecidos. A intensidade é relativa ao maior dia do
 * mês, então um mês barato também mostra onde foi o pico.
 *
 * O valor vai em texto dentro do botão (não só a cor), e a privacidade troca só
 * o texto: a forma do mapa mostra distribuição, não quanto foi.
 */
export function HeatMap({ month, daily, today, onPickDay }: HeatMapProps) {
  const cells = monthGrid(month);
  // Corta as semanas finais que seriam só preenchimento do mês seguinte.
  const lastIn = cells.map((cell) => cell.inMonth).lastIndexOf(true);
  const shown = cells.slice(0, Math.ceil((lastIn + 1) / 7) * 7);

  return (
    <div class="mt-4">
      <div
        aria-hidden="true"
        class="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted"
      >
        {WEEKDAYS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <div class="mt-1.5 grid grid-cols-7 gap-1.5">
        {shown.map((cell) => {
          if (!cell.inMonth) return <span key={cell.date} aria-hidden="true" />;
          const amount = daily.byDay[cell.day - 1] ?? 0;
          const level = heatLevel(amount, daily.maxMinor);
          const peak = amount > 0 && amount === daily.maxMinor;
          const mix = peak ? 100 : MIX[level];
          return (
            <button
              key={cell.date}
              type="button"
              data-testid={`heat-day-${cell.day}`}
              data-level={level}
              aria-label={`Dia ${cell.day}: ${amount === 0 ? "sem saída" : `saída de ${brl(amount)}`}`}
              onClick={() => onPickDay(cell.date)}
              class={`hf-press flex h-[58px] min-w-0 flex-col items-center justify-center rounded-[14px] ${
                level === 0 ? "bg-surface-2" : ""
              } ${level >= 4 ? "text-on-highlight" : ""} ${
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
              <span aria-hidden="true" class="hf-num text-[15px] leading-none font-bold">
                {cell.day}
              </span>
              <span
                aria-hidden="true"
                class="hf-num mt-1 max-w-full truncate text-[11px] leading-none font-medium opacity-80"
              >
                {amount === 0 ? "" : shortBRL(amount)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
