import { useEffect, useRef, useState } from "preact/hooks";
import { monthGrid, shiftDay, shiftMonth, WEEKDAYS } from "../../domain/dates/calendar";
import { monthLabelLong, monthOf, shortDate } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";
import { chipClass } from "./chip";
import { LABEL } from "./field";

/** O que o leitor de tela anuncia na célula: "10 de agosto de 2026". */
function fullLabel(date: string): string {
  return `${Number(date.slice(8, 10))} de ${monthLabelLong(date)}`;
}

/** "Ter, 22 set" — a data escolhida no lugar do chip "Outra data". */
export function chipDate(date: string, today: string): string {
  const text = shortDate(date, today);
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

export interface CalendarProps {
  /** ISO 'YYYY-MM-DD'. */
  value: string;
  today: string;
  onChange: (date: string) => void;
  /** Último dia escolhível (ISO); os seguintes ficam desativados. Sem ele, qualquer dia. */
  max?: string;
  /** Esc dentro da grade. O `<dialog>` fecharia o sheet inteiro sem isto. */
  onDismiss: () => void;
}

/**
 * Calendário desenhado pelo app, embutido no sheet.
 *
 * O popup do `<input type="date">` é desenhado pelo navegador, fora do DOM:
 * nenhum seletor o alcança. E embutido (empurrando o formulário) em vez de
 * flutuar, porque o conteúdo do sheet rola e recortaria um popover absoluto.
 *
 * Prancha `EscolherData`: células circulares de 44px; hoje com contorno
 * `divider`; selecionado com `highlight`, texto `on-highlight` em 700.
 */
export function Calendar({ value, today, onChange, max, onDismiss }: CalendarProps) {
  const [visible, setVisible] = useState(() => monthOf(value));
  /** Dia sob o foco do teclado. Nem sempre é o escolhido: setas andam sem escolher. */
  const [cursor, setCursor] = useState(value);
  const [keyboard, setKeyboard] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  /*
    Mover o foco é o que faz as setas existirem para quem não enxerga a tela.
    Só depois de uma seta: focar no mount roubaria o foco de quem abriu com o
    dedo e faria o teclado virtual sumir e voltar.
  */
  useEffect(() => {
    if (!keyboard) return;
    gridRef.current?.querySelector<HTMLButtonElement>('[data-cursor="true"]')?.focus();
  }, [cursor, keyboard]);

  function handleKey(event: KeyboardEvent) {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const step = steps[event.key];

    if (step !== undefined) {
      event.preventDefault();
      const next = shiftDay(cursor, step);
      setKeyboard(true);
      setCursor(next);
      setVisible(monthOf(next));
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onDismiss();
    }
  }

  const label = monthLabelLong(visible).replace(" de ", " ");

  return (
    <div class="hf-disclose">
      <div class="flex items-center justify-center gap-3">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => setVisible(shiftMonth(visible, -1))}
          class="hf-press grid size-11 shrink-0 place-items-center rounded-full"
        >
          <Icon name="caret-left" size={18} />
        </button>
        {/* `aria-live`: trocar de mês pelas setas não move o foco. */}
        <span aria-live="polite" class="min-w-[140px] text-center text-base font-bold">
          {label.charAt(0).toLocaleUpperCase("pt-BR") + label.slice(1)}
        </span>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => setVisible(shiftMonth(visible, 1))}
          class="hf-press grid size-11 shrink-0 place-items-center rounded-full"
        >
          <Icon name="caret-right" size={18} />
        </button>
      </div>

      {/* biome-ignore lint/a11y/noStaticElementInteractions: a grade delega o
          teclado às células, que são botões — ver `handleKey`. */}
      <div
        ref={gridRef}
        onKeyDown={handleKey}
        class="mt-2 grid grid-cols-7 justify-items-stretch gap-1"
      >
        {WEEKDAYS.map((initial, index) => (
          <span
            key={`${initial}-${index}`}
            aria-hidden="true"
            class="pb-1 text-center text-xs font-semibold text-muted"
          >
            {initial}
          </span>
        ))}

        {monthGrid(visible).map((cell) => {
          const selected = cell.date === value;
          const isToday = cell.date === today;
          const blocked = max !== undefined && cell.date > max;

          return (
            <button
              key={cell.date}
              type="button"
              data-cursor={cell.date === cursor ? "true" : undefined}
              tabIndex={cell.date === cursor ? 0 : -1}
              aria-label={fullLabel(cell.date)}
              aria-current={isToday ? "date" : undefined}
              aria-pressed={selected}
              disabled={blocked}
              onClick={() => onChange(cell.date)}
              class={`hf-press hf-num grid disabled:opacity-30 aspect-square w-full max-w-11 place-items-center justify-self-center rounded-full text-[15px] ${
                selected
                  ? "bg-highlight font-bold text-on-highlight"
                  : `${cell.inMonth ? "text-fg" : "text-muted/50"} ${
                      isToday ? "shadow-[inset_0_0_0_1.5px_var(--color-accent)]" : ""
                    }`
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DateChipsProps {
  value: string;
  today: string;
  onChange: (date: string) => void;
  /** Avisa o assistente para encolher valor e descrição enquanto o calendário abre. */
  onCalendarToggle?: (open: boolean) => void;
}

/**
 * Data como atalhos: **Hoje** (padrão), **Ontem** e **Outra data**.
 *
 * Quase todo lançamento é de hoje ou de ontem; o calendário é a exceção, e
 * abri-lo para os dois casos comuns era um toque a mais em todo lançamento.
 * Escolhida outra data, o terceiro chip passa a mostrá-la ("Ter, 22 set").
 */
export function DateChips({ value, today, onChange, onCalendarToggle }: DateChipsProps) {
  const [open, setOpen] = useState(false);
  const yesterday = shiftDay(today, -1);
  const other = value !== today && value !== yesterday;

  function setCalendar(next: boolean) {
    setOpen(next);
    onCalendarToggle?.(next);
  }

  return (
    <div>
      <span class={LABEL} id="date-label">
        Data
      </span>
      {/* biome-ignore lint/a11y/useSemanticElements: fieldset quebraria o flex dos chips no Safari */}
      <div role="group" aria-labelledby="date-label" class="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={value === today}
          class={chipClass(value === today)}
          onClick={() => {
            onChange(today);
            setCalendar(false);
          }}
        >
          Hoje
        </button>
        <button
          type="button"
          aria-pressed={value === yesterday}
          class={chipClass(value === yesterday)}
          onClick={() => {
            onChange(yesterday);
            setCalendar(false);
          }}
        >
          Ontem
        </button>
        <button
          type="button"
          aria-pressed={other}
          aria-expanded={open}
          class={chipClass(other || open)}
          onClick={() => setCalendar(!open)}
        >
          <Icon name={other ? "calendar-check" : "calendar-blank"} size={16} />
          {other ? chipDate(value, today) : "Outra data"}
        </button>
      </div>

      {open && (
        <div class="mt-3">
          <Calendar
            value={value}
            today={today}
            onChange={(date) => {
              onChange(date);
              setCalendar(false);
            }}
            onDismiss={() => setCalendar(false)}
          />
        </div>
      )}
    </div>
  );
}

export interface DateButtonProps {
  id: string;
  label: string;
  value: string;
  today: string;
  onChange: (date: string) => void;
  /** Último dia escolhível (ISO), repassado ao calendário. */
  max?: string;
}

/** Campo de data avulso (fim da recorrência): gatilho de 48px + calendário. */
export function DateButton({ id, label, value, today, onChange, max }: DateButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <label class={LABEL} for={id}>
        {label}
      </label>
      <button
        type="button"
        id={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        class={`hf-press mt-2 flex min-h-[52px] w-full items-center gap-2.5 rounded-2xl bg-surface-2
          px-4 text-left text-base ${
            open
              ? "shadow-[inset_0_0_0_2px_var(--color-accent-400)]"
              : "shadow-[inset_0_0_0_1px_var(--color-divider)]"
          }`}
      >
        <Icon name="calendar-blank" size={18} class="text-muted" />
        <span class="hf-num flex-1 truncate">{chipDate(value, today)}</span>
        <Icon name="caret-down" size={16} class="text-muted" />
      </button>
      {open && (
        <div class="mt-2">
          <Calendar
            value={value}
            today={today}
            max={max}
            onChange={(date) => {
              onChange(date);
              setOpen(false);
            }}
            onDismiss={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
