import { shiftMonth } from "../../domain/dates/calendar";
import { monthYearLabel } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";

export function MonthPicker({
  month,
  current,
  max = current,
  onChange,
}: {
  month: string;
  current: string;
  /** Último mês que a seta alcança. Sem ele, o mês corrente. */
  max?: string;
  onChange: (month: string) => void;
}) {
  const atEnd = month >= max;

  return (
    <div class="flex h-11 shrink-0 items-center rounded-full bg-surface shadow-[var(--hf-card-ring)]">
      <button
        type="button"
        aria-label="Mês anterior"
        onClick={() => onChange(shiftMonth(month, -1))}
        class="hf-press grid h-full w-11 place-items-center text-fg"
      >
        <Icon name="caret-left" size={16} />
      </button>
      <span aria-live="polite" class="hf-num px-0.5 text-[13px] font-medium">
        {monthYearLabel(month)}
      </span>
      {/* Além do limite não há lançamento: a seta fica a 30% e não anda. */}
      <button
        type="button"
        aria-label="Próximo mês"
        disabled={atEnd}
        onClick={() => onChange(shiftMonth(month, 1))}
        class="hf-press grid h-full w-11 place-items-center text-fg disabled:opacity-30"
      >
        <Icon name="caret-right" size={16} />
      </button>
    </div>
  );
}
