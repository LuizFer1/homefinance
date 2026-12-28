import { shiftMonth } from "../../domain/dates/calendar";
import { monthLabelLong } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";

/** "Dezembro de 2026". */
function fullLabel(month: string): string {
  const label = monthLabelLong(month);
  return label.charAt(0).toLocaleUpperCase("pt-BR") + label.slice(1);
}

const ARROW =
  "grid size-11 shrink-0 place-items-center rounded-full bg-surface text-fg shadow-[var(--hf-card-ring)]";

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
    <div class="flex w-full items-center justify-between gap-2">
      <button
        type="button"
        aria-label="Mês anterior"
        onClick={() => onChange(shiftMonth(month, -1))}
        class={`hf-press ${ARROW}`}
      >
        <Icon name="caret-left" size={18} />
      </button>
      <span aria-live="polite" class="hf-num min-w-0 text-center text-[15px] font-bold">
        {fullLabel(month)}
      </span>
      {/*
        Além do limite não há lançamento: a seta fica a 30% e não anda. `aria-disabled` e não
        `disabled`: ao chegar no último mês pelo teclado, `disabled` jogaria o foco no body.
      */}
      <button
        type="button"
        aria-label="Próximo mês"
        aria-disabled={atEnd}
        onClick={() => {
          if (!atEnd) onChange(shiftMonth(month, 1));
        }}
        class={`${atEnd ? "opacity-30" : "hf-press"} ${ARROW}`}
      >
        <Icon name="caret-right" size={18} />
      </button>
    </div>
  );
}
