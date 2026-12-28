import { isValidCardDay, MAX_CARD_DAY, MIN_CARD_DAY } from "../../domain/cards/card";
import { onlyDigits } from "../../domain/money/mask";
import { Icon } from "../icons/icon";
import { FIELD_ERROR } from "../ui/field";
import { Field, fieldErrorId } from "../ui/form-field";
import { IconField } from "../ui/icon-field";
import type { FieldProblem } from "../ui/use-field-focus";

export interface CardFieldsValue {
  bank: string;
  /** Texto do campo: o número só existe depois de validar. */
  closingDay: string;
  dueDay: string;
}

/** Texto de dia → número, ou nulo se vazio, fora de 1–31 ou não inteiro. */
export function parseCardDay(text: string): number | null {
  const digits = onlyDigits(text);
  if (digits === "") return null;
  const day = Number(digits);
  return isValidCardDay(day) ? day : null;
}

/** Ids dos três campos, a partir do prefixo (`CardFields` usa os mesmos). */
export function cardFieldIds(idPrefix = "card") {
  return { bank: `${idPrefix}-bank`, closing: `${idPrefix}-closing`, due: `${idPrefix}-due` };
}

/**
 * Nulo se os três campos servem; senão o campo e a mensagem do primeiro que não serve,
 * na ordem da tela (banco, fechamento, vencimento).
 */
export function cardFieldsIssue(value: CardFieldsValue, idPrefix = "card"): FieldProblem | null {
  const ids = cardFieldIds(idPrefix);
  if (value.bank.trim() === "") return { field: ids.bank, message: "Informe o banco do cartão." };
  if (parseCardDay(value.closingDay) === null) {
    return {
      field: ids.closing,
      message: `Informe o dia de fechamento, de ${MIN_CARD_DAY} a ${MAX_CARD_DAY}.`,
    };
  }
  if (parseCardDay(value.dueDay) === null) {
    return {
      field: ids.due,
      message: `Informe o dia de vencimento, de ${MIN_CARD_DAY} a ${MAX_CARD_DAY}.`,
    };
  }
  return null;
}

/** Só a mensagem de `cardFieldsIssue`, para quem não aponta o campo. */
export function cardFieldsProblem(value: CardFieldsValue): string | null {
  return cardFieldsIssue(value)?.message ?? null;
}

export function cardFieldsOf(row: {
  bank?: string | null;
  closingDay?: number | null;
  dueDay?: number | null;
}): CardFieldsValue {
  return {
    bank: row.bank ?? "",
    closingDay: row.closingDay == null ? "" : String(row.closingDay),
    dueDay: row.dueDay == null ? "" : String(row.dueDay),
  };
}

export interface CardFieldsProps {
  value: CardFieldsValue;
  onChange: (next: CardFieldsValue) => void;
  /** Prefixo dos ids, para duas instâncias na mesma tela não dividirem `for`. */
  idPrefix?: string;
  /** Erro de um dos três campos (o `field` é um dos `cardFieldIds`); desenhado sob ele. */
  error?: FieldProblem | null;
}

const STEP_BUTTON =
  "hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface-3 bg-clip-content p-0.5 " +
  "text-fg disabled:opacity-40";

interface DayRowProps {
  title: string;
  hint: string;
  /** Nome acessível do campo e base dos botões ("Fechamento" → "Menos fechamento"). */
  label: string;
  id: string;
  value: string;
  onChange: (digits: string) => void;
  error: string | null;
}

/**
 * Linha de dia do cartão: título e dica à esquerda, menos, número e mais à direita.
 *
 * O número continua sendo um campo de texto (e não só um rótulo entre os botões):
 * digitar "20" é mais rápido que tocar 15 vezes, e o filtro de dígitos cobre colar.
 * Os botões andam de um em um e param em 1 e 31, o intervalo que `parseCardDay` aceita.
 */
function DayRow({ title, hint, label, id, value, onChange, error }: DayRowProps) {
  const current = parseCardDay(value);
  const step = (delta: number) => {
    const base = current ?? (delta > 0 ? MIN_CARD_DAY - 1 : MAX_CARD_DAY + 1);
    onChange(String(Math.min(MAX_CARD_DAY, Math.max(MIN_CARD_DAY, base + delta))));
  };

  return (
    <div>
      <div
        class="flex items-center gap-3 rounded-[18px] bg-surface-2 px-4 py-2.5
        has-[[aria-invalid=true]]:shadow-[inset_0_0_0_2px_var(--color-danger)]"
      >
        <div class="min-w-0 flex-1">
          <p class="text-[15px] font-semibold">{title}</p>
          <p class="text-[13px] text-muted">{hint}</p>
        </div>
        <div class="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={`Menos ${label.toLocaleLowerCase("pt-BR")}`}
            disabled={current !== null && current <= MIN_CARD_DAY}
            onClick={() => step(-1)}
            class={STEP_BUTTON}
          >
            <Icon name="minus" size={16} />
          </button>
          <input
            id={id}
            type="text"
            inputmode="numeric"
            autocomplete="off"
            aria-label={label}
            aria-invalid={error !== null ? true : undefined}
            aria-describedby={error !== null ? fieldErrorId(id) : undefined}
            placeholder="Dia"
            class="hf-num h-11 w-12 min-w-0 bg-transparent text-center text-[17px] font-semibold
            outline-none placeholder:text-muted placeholder:font-normal"
            value={value}
            onInput={(event) => {
              const input = event.currentTarget;
              const digits = onlyDigits(input.value).slice(0, 2);
              // Regrava o campo: uma letra não muda o estado, e o Preact não re-renderiza.
              input.value = digits;
              onChange(digits);
            }}
          />
          <button
            type="button"
            aria-label={`Mais ${label.toLocaleLowerCase("pt-BR")}`}
            disabled={current !== null && current >= MAX_CARD_DAY}
            onClick={() => step(1)}
            class={STEP_BUTTON}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
      </div>
      {error !== null && (
        <p id={fieldErrorId(id)} role="alert" class={FIELD_ERROR}>
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Banco, fechamento e vencimento: o que define a fatura de um cartão. Os dias
 * aceitam só dígitos (o `inputmode` abre o teclado numérico, e o filtro cobre
 * colar texto); 1–31 é validado por quem usa, na hora de avançar.
 */
export function CardFields({ value, onChange, idPrefix = "card", error = null }: CardFieldsProps) {
  const ids = cardFieldIds(idPrefix);
  const errorOf = (id: string) => (error?.field === id ? error.message : null);
  return (
    <>
      <Field id={ids.bank} label="Banco" error={errorOf(ids.bank)}>
        {(control) => (
          <IconField
            {...control}
            icon="credit-card"
            type="text"
            autocomplete="off"
            placeholder="Nubank, Itaú, Inter…"
            value={value.bank}
            onInput={(event) => onChange({ ...value, bank: event.currentTarget.value })}
          />
        )}
      </Field>

      <div class="mt-4 space-y-3">
        <DayRow
          title="Fecha no dia"
          hint="Depois, vai para a próxima"
          label="Fechamento"
          id={ids.closing}
          error={errorOf(ids.closing)}
          value={value.closingDay}
          onChange={(closingDay) => onChange({ ...value, closingDay })}
        />
        <DayRow
          title="Vence no dia"
          hint="Entra em Próximas contas"
          label="Vencimento"
          id={ids.due}
          error={errorOf(ids.due)}
          value={value.dueDay}
          onChange={(dueDay) => onChange({ ...value, dueDay })}
        />
      </div>
      <p class="mt-4 flex items-start gap-2.5 rounded-2xl bg-accent-900 px-3.5 py-3 text-sm text-accent-200">
        <Icon name="info" size={18} class="mt-px shrink-0" />
        <span>
          Compra até o dia do fechamento entra na fatura que fecha neste mês; depois dele, na do mês
          seguinte. Em mês curto vale o último dia.
        </span>
      </p>
    </>
  );
}
