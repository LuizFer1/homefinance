import type { DailyExpenses } from "../../domain/projections/daily-expenses";
import { monthLabelLong } from "../../domain/projections/periods";
import { wholeBRL } from "../ui/money";
import { HeatMap } from "./heat-map";
import { ListSheet } from "./list-sheet";

export interface CalendarSheetProps {
  open: boolean;
  month: string;
  daily: DailyExpenses;
  today: string;
  /** Quem chama fecha este sheet e abre o do dia: um `<dialog>` modal por vez. */
  onPickDay: (date: string) => void;
  onClose: () => void;
}

/** "Saídas por dia": os três números de apoio e o mapa de calor do mês. */
export function CalendarSheet({
  open,
  month,
  daily,
  today,
  onPickDay,
  onClose,
}: CalendarSheetProps) {
  return (
    <ListSheet open={open} title="Saídas por dia" note={monthLabelLong(month)} onClose={onClose}>
      <div class="grid grid-cols-3 gap-2.5">
        <div class="rounded-2xl bg-surface-2 px-3 py-3">
          <p class="text-xs text-muted">Média por dia</p>
          <p data-testid="heat-average" class="hf-num mt-1 text-base font-semibold">
            {wholeBRL(daily.averageMinor)}
          </p>
        </div>
        <div class="rounded-2xl bg-surface-2 px-3 py-3">
          <p class="text-xs text-muted">Maior dia</p>
          <p data-testid="heat-peak" class="hf-num mt-1 text-base font-semibold">
            {wholeBRL(daily.maxMinor)}
          </p>
          {daily.peakDay !== null && <p class="hf-num text-xs text-muted">dia {daily.peakDay}</p>}
        </div>
        <div class="rounded-2xl bg-surface-2 px-3 py-3">
          <p class="text-xs text-muted">Dias sem saída</p>
          <p data-testid="heat-empty" class="hf-num mt-1 text-base font-semibold">
            {daily.emptyDays}
          </p>
        </div>
      </div>
      <HeatMap month={month} daily={daily} today={today} onPickDay={onPickDay} />
    </ListSheet>
  );
}
