import { useState } from "preact/hooks";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { Recurrence } from "../../domain/model/recurrence";
import {
  applyPercent,
  formatPercent,
  parsePercent,
  percentChange,
} from "../../domain/money/adjust";
import { MAX_MINOR, minorOf } from "../../domain/money/mask";
import { monthYearLabel } from "../../domain/projections/periods";
import {
  type AdjustmentInput,
  type AdjustmentPlan,
  periodChoices,
  planAdjustment,
} from "../../domain/recurrence/adjust-plan";
import { adjustmentsOf, amountFor } from "../../domain/recurrence/adjustments";
import { periodOf, previousPeriod } from "../../domain/recurrence/schedule";
import { AmountField } from "../ui/amount-field";
import { RadioChip } from "../ui/chip";
import { FIELD_PAGE, HINT, LABEL } from "../ui/field";
import { HoldToDelete } from "../ui/hold-button";
import { brl } from "../ui/money";
import { Segmented } from "../ui/segmented";
import { TenfoldNotice } from "../ui/tenfold-notice";

type Mode = "amount" | "percent";

const MODES = [
  { value: "amount", label: "Valor" },
  { value: "percent", label: "Percentual" },
] as const;

/**
 * 'YYYY-MM' vira "Jan 2027", o mesmo rótulo do seletor de mês e do resto do app;
 * 'YYYY-MM-DD' (semanal/quinzenal) vira "05 Jan 2027".
 */
export function periodLabel(period: string): string {
  const month = monthYearLabel(period.slice(0, 7));
  return period.length === 10 ? `${period.slice(8, 10)} ${month}` : month;
}

export function updatesLabel(count: number): string {
  return count === 1 ? "Atualiza 1 lançamento já feito" : `Atualiza ${count} lançamentos já feitos`;
}

export function keptLabel(count: number): string {
  return count === 1 ? "Mantém 1 editado à mão" : `Mantém ${count} editados à mão`;
}

/**
 * O estado do reajuste de uma série: a partir de qual competência e para quanto.
 *
 * Valor e percentual são duas formas de digitar a mesma coisa; o que sai daqui é sempre o
 * valor em centavos. O resumo vem do mesmo `planAdjustment` que a store usa para gravar,
 * então o que a tela promete é o que acontece.
 *
 * Vive num hook, e não dentro de um sheet próprio, para o "Ajustar repetição" /
 * "Ajustar parcelas" tê-lo como um modo da etapa Valor: o reajuste já foi um sheet à parte,
 * que trocava o sheet no meio do assistente, sem etapas e sem prévia.
 *
 * `allowPercent` é falso nas parcelas: um percentual sobre o valor de uma compra parcelada
 * não tem o sentido de um aumento de salário ou de aluguel.
 */
export function useReadjust(
  state: AppState,
  series: Recurrence,
  today: string,
  allowPercent: boolean,
) {
  const choices = periodChoices(state, series);
  const [fromPeriod, setFromPeriod] = useState(choices.initial);
  const [requestedMode, setMode] = useState<Mode>("amount");
  const mode: Mode = allowPercent ? requestedMode : "amount";
  // Dígitos, não texto formatado: a máscara decide como o número aparece.
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("");

  const adjustments = adjustmentsOf(state, series.id);
  const currentMinor = amountFor(series, adjustments, periodOf(series.frequency, today));
  // A base é o valor vigente logo antes da competência escolhida: o segundo
  // aumento é calculado sobre o primeiro, não sobre o valor original.
  const baseMinor = amountFor(series, adjustments, previousPeriod(fromPeriod));
  const parsedPercent = parsePercent(percent);
  const nextMinor =
    mode === "amount"
      ? minorOf(amount)
      : parsedPercent === null
        ? 0
        : applyPercent(baseMinor, parsedPercent);
  // O mesmo teto do campo de valor: o percentual não pode furar o que a máscara recusa.
  const valid = nextMinor > 0 && nextMinor <= MAX_MINOR && nextMinor !== baseMinor;
  const plan: AdjustmentPlan | null = valid
    ? planAdjustment(state, { recurrenceId: series.id, fromPeriod, amountMinor: nextMinor })
    : null;
  const input: AdjustmentInput | null = valid
    ? { recurrenceId: series.id, fromPeriod, amountMinor: nextMinor }
    : null;
  const problem =
    nextMinor > MAX_MINOR
      ? "Valor acima do permitido."
      : nextMinor > 0 && nextMinor === baseMinor
        ? "O valor novo é igual ao atual."
        : mode === "percent"
          ? "Informe o percentual."
          : "Informe o valor novo.";

  return {
    series,
    periods: choices.periods,
    adjustments,
    fromPeriod,
    setFromPeriod,
    mode,
    setMode,
    allowPercent,
    amount,
    setAmount,
    percent,
    setPercent,
    currentMinor,
    baseMinor,
    nextMinor,
    valid,
    plan,
    input,
    problem,
  };
}

export type Readjust = ReturnType<typeof useReadjust>;

/** Os campos do reajuste: a partir de quando, e o valor novo (ou o percentual). */
export function ReadjustFields({ r, error }: { r: Readjust; error?: string | null }) {
  return (
    <div class="flex flex-col gap-4">
      <p class="text-sm text-muted">
        {r.series.description} · hoje <span class="hf-num text-fg">{brl(r.currentMinor)}</span>
      </p>

      {/* Fieldset tem min-width: min-content por padrão; sem `min-w-0` a fileira de
          chips alarga o sheet em vez de rolar dentro dele. */}
      <fieldset class="min-w-0">
        <legend class={LABEL}>A partir de</legend>
        {/*
          O rádio de cada chip é sr-only (absoluto). Sem um ancestral relative
          posicionado aqui, os rádios dos chips fora da tela contam na largura do
          <dialog> e o sheet inteiro ganha rolagem horizontal.
        */}
        <div class="relative -mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pt-0.5 pb-1">
          {r.periods.map((period) => (
            <RadioChip
              key={period}
              name="fromPeriod"
              value={period}
              checked={period === r.fromPeriod}
              onSelect={() => r.setFromPeriod(period)}
            >
              {periodLabel(period)}
            </RadioChip>
          ))}
        </div>
      </fieldset>

      {r.allowPercent && (
        <Segmented
          name="adjust-mode"
          legend="Como reajustar"
          options={MODES}
          value={r.mode}
          onChange={r.setMode}
        />
      )}

      {r.mode === "amount" ? (
        <div class="text-center">
          <p aria-hidden="true" class={LABEL}>
            Valor novo
          </p>
          <AmountField
            id="adjust-amount"
            label="Valor novo"
            digits={r.amount}
            onDigits={r.setAmount}
            error={error ?? null}
          />
        </div>
      ) : (
        <div>
          <label class={LABEL} for="adjust-percent">
            Percentual (%)
          </label>
          {/*
            Teclado decimal: o do iOS não tem sinal de menos, então redução se
            faz pelo valor novo. O parse aceita o sinal para quem tem teclado.
          */}
          <input
            id="adjust-percent"
            type="text"
            inputMode="decimal"
            autocomplete="off"
            placeholder="12,5"
            value={r.percent}
            onInput={(event) => r.setPercent(event.currentTarget.value)}
            class={`${FIELD_PAGE} hf-num mt-2`}
          />
          <p class={HINT}>Para reduzir, informe o valor novo.</p>
        </div>
      )}
    </div>
  );
}

/** O que o reajuste faz: de quanto para quanto, desde quando, e quantos lançamentos mexem. */
export function ReadjustSummary({ r }: { r: Readjust }) {
  const { plan, baseMinor, nextMinor, fromPeriod } = r;
  return (
    <div class="rounded-[18px] bg-surface-2 px-4 py-3.5 text-sm" aria-live="polite">
      {plan !== null ? (
        <>
          <p>
            <span class="hf-num">{brl(baseMinor)}</span>
            {" → "}
            <span class="hf-num font-medium">{brl(nextMinor)}</span>{" "}
            <span class="text-muted">({formatPercent(percentChange(baseMinor, nextMinor))})</span>
          </p>
          <p class="mt-1 text-muted">a partir de {periodLabel(fromPeriod)}</p>
          {plan.updates.length > 0 && <p class="mt-2">{updatesLabel(plan.updates.length)}</p>}
          {plan.kept.length > 0 && <p class="mt-1 text-muted">{keptLabel(plan.kept.length)}</p>}
          {/* Um zero a mais ou a menos é o erro típico do campo por centavos. */}
          <TenfoldNotice previousMinor={baseMinor} nextMinor={nextMinor} />
        </>
      ) : (
        <p class="text-muted">{r.problem}</p>
      )}
    </div>
  );
}

/** Reajustes já feitos, do mais novo ao mais antigo, cada um com a lixeira que exige segurar. */
export function ReadjustHistory({
  r,
  onRemove,
}: {
  r: Readjust;
  onRemove: (adjustmentId: Ulid) => void;
}) {
  if (r.adjustments.length === 0) return null;
  return (
    <section>
      <h3 class={LABEL}>Reajustes</h3>
      <ul class="mt-2 flex flex-col gap-2">
        {[...r.adjustments].reverse().map((row) => (
          <li
            key={row.id}
            class="flex items-center gap-3 rounded-[18px] bg-surface-2 py-2 pr-2 pl-4 text-sm"
          >
            <span class="min-w-0 flex-1">
              desde {periodLabel(row.fromPeriod)} ·{" "}
              <span class="hf-num">{brl(row.amountMinor)}</span>
            </span>
            <HoldToDelete
              label={`Excluir reajuste de ${periodLabel(row.fromPeriod)}`}
              onConfirm={() => onRemove(row.id)}
            />
          </li>
        ))}
      </ul>
      <p class={HINT}>Excluir um reajuste não muda lançamentos já feitos.</p>
    </section>
  );
}
