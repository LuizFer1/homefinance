import { useState } from "preact/hooks";
import { cardDetail, isCreditCard } from "../../domain/cards/card";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { isAlive } from "../../domain/model/base";
import type { PaymentMethod } from "../../domain/model/payment-method";
import { FREQUENCY_LABELS, type Recurrence } from "../../domain/model/recurrence";
import type { Transaction, TransactionDraft } from "../../domain/model/transaction";
import { MAX_MINOR, minorOf } from "../../domain/money/mask";
import { monthLabelLong } from "../../domain/projections/periods";
import type { AdjustmentInput } from "../../domain/recurrence/adjust-plan";
import {
  canEditFollowing,
  planSeriesEdit,
  type SeriesExtras,
} from "../../domain/recurrence/edit-plan";
import { estimateFor } from "../../domain/recurrence/estimate";
import { installmentOf } from "../../domain/recurrence/installments";
import { isDayStep, occurrenceOn, periodOfKey } from "../../domain/recurrence/schedule";
import { offersCashback } from "../../domain/transactions/cashback";
import { Icon } from "../icons/icon";
import { MethodRow } from "../transactions/choice-tiles";
import { AmountField } from "../ui/amount-field";
import { chipDate, DateButton } from "../ui/date-field";
import { HINT, LABEL } from "../ui/field";
import { HoldToDelete } from "../ui/hold-button";
import { SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { Segmented } from "../ui/segmented";
import { type StepContext, type StepProblem, StepSheet } from "../ui/step-sheet";
import { TenfoldNotice } from "../ui/tenfold-notice";
import { Toggle } from "../ui/toggle";
import {
  keptLabel,
  ReadjustFields,
  ReadjustHistory,
  ReadjustSummary,
  updatesLabel,
  useReadjust,
} from "./adjust-sheet";

/**
 * A quem o ajuste vale. "readjust" é o reajuste da série (valor novo a partir de uma
 * competência), que se grava como `recurrenceAdjustments` e não mexe na ocorrência aberta.
 */
export type SeriesScope = "one" | "following" | "readjust";

/** O que o sheet entrega ao gravar: a quem vale, a ocorrência pronta e o que é só da série. */
export interface SeriesChange {
  scope: SeriesScope;
  draft: TransactionDraft;
  extras: SeriesExtras;
  /** Só em "readjust": o reajuste a gravar. Nos outros escopos, nulo. */
  readjust: AdjustmentInput | null;
}

export interface SeriesSheetProps {
  state: AppState;
  /** A ocorrência a partir da qual se ajusta (a que foi aberta). */
  record: Transaction;
  today: string;
  /** Formas que a pessoa pode escolher (as da conta, sem as escondidas). */
  paymentMethods: readonly PaymentMethod[];
  /** Grava; rejeitar mantém o sheet aberto com o motivo. */
  onSave: (change: SeriesChange) => Promise<unknown>;
  /** Segurar a lixeira de um reajuste já feito (no modo Reajustar da etapa Valor). */
  onRemoveAdjustment: (adjustmentId: Ulid) => void;
  onClose: () => void;
}

/**
 * As etapas dependem do que se quer: reajustar é só o valor novo e a prévia; "só este mês" não
 * tem fim a decidir; "este e os próximos" ganha a etapa Encerrar, que antes dividia a linha
 * com o seletor de dia (e o segurar-para-encerrar ao lado de um passo de dia confundia).
 */
const STEPS_ONE = ["Valor", "Vencimento", "Pagamento", "Prévia"] as const;
const STEPS_FOLLOWING = ["Valor", "Vencimento", "Pagamento", "Encerrar", "Prévia"] as const;
const STEPS_READJUST = ["Valor", "Prévia"] as const;

const SCOPES = [
  { value: "one", label: "Só este mês" },
  { value: "following", label: "Este e os próximos" },
  { value: "readjust", label: "Reajustar" },
] as const;

const ENDS = [
  { value: "none", label: "Sem data final" },
  { value: "date", label: "Em uma data" },
] as const;

type EndMode = (typeof ENDS)[number]["value"];

/** Autoria e colunas de controle não são do rascunho: o repositório as cuida. */
function draftOf(row: Transaction): TransactionDraft {
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    deletedAt: _deletedAt,
    dirty: _dirty,
    userId: _userId,
    ...draft
  } = row;
  return draft;
}

/** "novembro", sem o ano: a prévia diz "Só novembro" e "De novembro em diante". */
function monthName(period: string): string {
  return monthLabelLong(period.slice(0, 7)).split(" de ")[0] ?? period;
}

/**
 * Ajustar recorrência, a partir de uma ocorrência (pelo "Ajustar" do Confirmar
 * valor ou pela linha do formulário de edição). Quatro etapas, como manda a regra
 * de formulários: Valor, Vencimento, Pagamento e Prévia.
 *
 * "Só este mês" mexe só na ocorrência; "Este e os próximos" leva à série, num lote
 * só (`editFollowing`). A prévia vem do mesmo `planSeriesEdit` que a store usa para
 * gravar, então os números que ela mostra são os que serão gravados.
 */
export function SeriesSheet(props: SeriesSheetProps) {
  const { record, state, onClose } = props;
  const series = record.recurrenceId === null ? undefined : state.recurrences[record.recurrenceId];
  if (!isAlive(series) || record.occurrenceKey === null) {
    return (
      <div class="flex flex-col">
        <SheetHeader title="Ajustar repetição" onClose={onClose} />
        <p class={HINT}>Esta repetição não existe mais.</p>
      </div>
    );
  }
  return <SeriesSteps {...props} series={series} />;
}

function SeriesSteps({
  state,
  record,
  today,
  paymentMethods,
  onSave,
  onRemoveAdjustment,
  onClose,
  series,
}: SeriesSheetProps & { series: Recurrence }) {
  // Sem "este e os próximos" (série pausada, encerrada, última ocorrência) só o mês
  // pode ser ajustado.
  const canFollow = canEditFollowing(state, record.id);
  const period = periodOfKey(record.occurrenceKey ?? "");

  // Parcelas: nada de percentual (o reajuste, se houver, é por valor) e o fim é o das parcelas.
  const installments = series.installments != null;
  // Série de valor variável não se reajusta: a estimativa é a média, e não há valor fixo a mudar.
  const canReadjust = series.variable !== true;
  const readjust = useReadjust(state, series, today, !installments);

  const [scope, setScope] = useState<SeriesScope>(canFollow ? "following" : "one");
  const [variable, setVariable] = useState(series.variable === true);
  const [amount, setAmount] = useState(String(record.amountMinor));
  const [day, setDay] = useState(series.scheduleN);
  const [endMode, setEndMode] = useState<EndMode>(series.endOn === null ? "none" : "date");
  const [endDate, setEndDate] = useState(series.endOn ?? today);
  const [ending, setEnding] = useState(false);
  const [methodId, setMethodId] = useState<Ulid | null>(record.paymentMethodId);

  const following = scope === "following";
  const endLabel = installments ? "Encerrar as parcelas" : "Encerrar esta repetição";
  const readjusting = scope === "readjust";
  const steps: readonly string[] = readjusting
    ? STEPS_READJUST
    : following
      ? STEPS_FOLLOWING
      : STEPS_ONE;
  const options = SCOPES.filter(
    (option) =>
      option.value === "one" ||
      (option.value === "following" && canFollow) ||
      (option.value === "readjust" && canReadjust),
  );
  const dayStep = isDayStep(series.frequency);
  const maxDay = series.scheduleType === "nthBusinessDay" ? 23 : 31;
  const amountMinor = minorOf(amount);
  // Com o valor variável ligado a tela não pede valor: a estimativa é a média.
  const showsAmount = !(following && variable);
  const amountLabel = following
    ? `Valor a partir de ${monthName(period)}`
    : `Valor de ${monthName(period)}`;
  const dayChanged = day !== series.scheduleN;
  const seriesEndOn = ending ? today : endMode === "none" ? null : endDate;

  const methodKind = (id: Ulid | null) =>
    id === null ? null : (state.paymentMethods[id]?.kind ?? null);

  // A ocorrência como ficaria. Em "só este mês" o dia mexe na data dentro da
  // competência; em "este e os próximos" quem leva o dia novo é o plano.
  const draft: TransactionDraft = { ...draftOf(record) };
  if (showsAmount) draft.amountMinor = amountMinor;
  if (methodId !== record.paymentMethodId) {
    draft.paymentMethodId = methodId;
    if (!offersCashback(methodKind(methodId), record.kind)) draft.cashbackMinor = null;
  }
  if (!following && dayChanged && !dayStep) {
    draft.occurredOn = occurrenceOn(period, series.scheduleType, day);
  }

  const extras: SeriesExtras = following
    ? {
        scheduleN: dayStep ? series.scheduleN : day,
        endOn: series.installments != null && !ending ? series.endOn : seriesEndOn,
        variable,
      }
    : {};
  const plan = following ? planSeriesEdit(state, record.id, draft, extras) : null;

  const amountChanged = showsAmount && amountMinor !== record.amountMinor;
  const methodChanged = methodId !== record.paymentMethodId;
  const dateChanged = draft.occurredOn !== record.occurredOn;
  const changed = following ? plan !== null : amountChanged || methodChanged || dateChanged;

  function validate(index: number): StepProblem | null {
    const step = steps[index];
    if (step === "Valor" && readjusting) {
      // Só o valor tem campo que mostra o erro sob si; o percentual cai no pé da etapa.
      if (readjust.valid) return null;
      return readjust.mode === "amount"
        ? { field: "adjust-amount", message: readjust.problem }
        : { message: readjust.problem };
    }
    if (step === "Valor" && showsAmount && (amountMinor <= 0 || amountMinor > MAX_MINOR)) {
      return {
        field: "series-amount",
        message: amountMinor > MAX_MINOR ? "Valor acima do permitido." : "Informe o valor.",
      };
    }
    if (step === "Encerrar" && !ending && endMode === "date" && endDate === "") {
      return { message: "Escolha a data final." };
    }
    // A última etapa antes da prévia é onde se descobre que nada mudou: com o Encerrar depois do
    // Pagamento, checar no Pagamento impediria de chegar a encerrar sem mudar mais nada.
    if (index === steps.length - 2 && !readjusting && !changed) {
      return { message: "Nada mudou ainda. Ajuste algo para salvar." };
    }
    return null;
  }

  const lines: string[] = [];
  if (following && variable !== (series.variable === true)) {
    lines.push(variable ? "O valor passa a mudar todo mês" : "O valor deixa de mudar todo mês");
  }
  if (amountChanged) {
    lines.push(`Valor: ${brl(record.amountMinor)} → ${brl(amountMinor)}`);
  }
  if (dayChanged && !dayStep) {
    lines.push(
      series.scheduleType === "nthBusinessDay"
        ? `Vence no ${day}º dia útil`
        : `Vence no dia ${day}`,
    );
  }
  if (methodChanged) {
    lines.push(
      `Pagamento: ${state.paymentMethods[methodId ?? ""]?.name ?? "Sem forma de pagamento"}`,
    );
  }
  if (following && ending) {
    lines.push(
      installments
        ? "As parcelas que faltam deixam de ser lançadas depois de hoje"
        : "A repetição deixa de gerar lançamentos depois de hoje",
    );
  } else if (following && seriesEndOn !== series.endOn) {
    lines.push(
      seriesEndOn === null
        ? "Sem data final"
        : `Termina em ${chipDate(seriesEndOn, today).toLowerCase()}`,
    );
  }

  function renderStep(step: string, { error }: StepContext) {
    if (step === "Valor") {
      return (
        <div class="flex flex-col gap-4">
          <Segmented
            name="series-scope"
            legend="Mudar"
            dense
            fit
            options={options}
            value={scope}
            onChange={setScope}
          />
          {!canFollow && !readjusting && (
            <p class={`${HINT} mt-0`}>
              {series.active === true
                ? "Esta é a última ocorrência da repetição: só ela pode ser ajustada."
                : "A repetição está pausada: só este mês pode ser ajustado."}
            </p>
          )}

          {readjusting && (
            <>
              <ReadjustFields r={readjust} error={error("adjust-amount")} />
              <ReadjustHistory r={readjust} onRemove={onRemoveAdjustment} />
            </>
          )}

          {following && !installments && (
            <div class="flex flex-col gap-3 rounded-[18px] bg-surface-2 px-4 py-3.5">
              <Toggle
                checked={variable}
                onChange={setVariable}
                label="O valor muda todo mês"
                hint="Pede confirmação em “A confirmar”"
              />
              {variable && (
                <div class="flex min-h-11 items-center justify-between gap-3 rounded-[14px] bg-surface px-3.5">
                  <span class="text-sm text-muted">Valor estimado · média</span>
                  <span class="hf-num text-base font-semibold">
                    {brl(estimateFor(series, Object.values(state.transactions), period))}
                  </span>
                </div>
              )}
            </div>
          )}

          {showsAmount && !readjusting && (
            <div>
              <p class={`${LABEL} mb-1`} aria-hidden="true">
                {amountLabel}
              </p>
              <AmountField
                id="series-amount"
                label={amountLabel}
                digits={amount}
                onDigits={setAmount}
                error={error("series-amount")}
              />
            </div>
          )}
        </div>
      );
    }

    if (step === "Vencimento") {
      return (
        <div class="flex flex-col gap-4">
          {!dayStep ? (
            <div class="flex items-center gap-3 rounded-[18px] bg-surface-2 px-4 py-2.5">
              <div class="min-w-0 flex-1">
                <div class="text-[15px] font-semibold">
                  {series.scheduleType === "nthBusinessDay" ? "Vence no dia útil" : "Vence no dia"}
                </div>
                <div class="text-[13px] text-muted">
                  {series.frequency === "monthly" ? "Todo mês" : FREQUENCY_LABELS[series.frequency]}
                </div>
              </div>
              <div class="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Menos um dia"
                  disabled={day <= 1}
                  onClick={() => setDay(day - 1)}
                  class="hf-press grid size-11 place-items-center rounded-full bg-surface-3
                    bg-clip-content p-0.5 disabled:opacity-40"
                >
                  <Icon name="minus" size={18} />
                </button>
                <span
                  aria-live="polite"
                  class="hf-num min-w-12 text-center text-[17px] font-semibold"
                >
                  {day}
                </span>
                <button
                  type="button"
                  aria-label="Mais um dia"
                  disabled={day >= maxDay}
                  onClick={() => setDay(day + 1)}
                  class="hf-press grid size-11 place-items-center rounded-full bg-surface-3
                    bg-clip-content p-0.5 disabled:opacity-40"
                >
                  <Icon name="plus" size={18} />
                </button>
              </div>
            </div>
          ) : (
            <p class={`${HINT} mt-0`}>
              Em repetição semanal ou quinzenal o dia é o da própria ocorrência: mudar o dia mudaria
              a competência.
            </p>
          )}

          {!following && (
            <p class={`${HINT} mt-0`}>
              Fim e encerramento valem para a repetição: escolha “Este e os próximos” na primeira
              etapa.
            </p>
          )}
        </div>
      );
    }

    if (step === "Encerrar") {
      return (
        <div class="flex flex-col gap-4">
          {!installments && !ending && (
            <div class="rounded-[18px] bg-surface-2 px-4 py-3.5">
              <Segmented
                name="series-end"
                legend="Termina"
                options={ENDS}
                value={endMode}
                onChange={setEndMode}
              />
              {endMode === "date" && (
                <div class="mt-3">
                  <DateButton
                    id="series-end-date"
                    label="Data final"
                    value={endDate}
                    today={today}
                    onChange={setEndDate}
                  />
                </div>
              )}
            </div>
          )}
          {installments && !ending && (
            <p class={`${HINT} mt-0`}>
              O fim é o da última parcela. Encerrar agora cancela as parcelas que ainda não foram
              lançadas.
            </p>
          )}

          {ending ? (
            <div class="flex items-center gap-3 rounded-[18px] bg-danger/[0.12] px-4 py-3">
              <p class="min-w-0 flex-1 text-sm text-danger-fg">
                {installments
                  ? "As parcelas que faltam deixam de ser lançadas a partir de hoje. Nada já lançado é apagado."
                  : "Esta repetição encerra hoje. Nada já lançado é apagado."}
              </p>
              <button
                type="button"
                onClick={() => setEnding(false)}
                class="hf-press min-h-11 rounded-lg px-2 text-[13px] font-semibold text-fg"
              >
                Desfazer
              </button>
            </div>
          ) : (
            <div class="flex min-h-11 items-center gap-3 px-1">
              <div class="min-w-0 flex-1">
                <div class="text-[15px] font-semibold text-danger-fg">{endLabel}</div>
                <div class="text-[13px] text-muted">Segure para confirmar</div>
              </div>
              <HoldToDelete label={endLabel} onConfirm={() => setEnding(true)} />
            </div>
          )}
        </div>
      );
    }

    if (step === "Pagamento") {
      const dead = methodId !== null && !paymentMethods.some((method) => method.id === methodId);
      return (
        <div>
          <span class={LABEL}>Forma de pagamento</span>
          <div class="mt-1">
            <MethodRow
              first
              name="Sem forma de pagamento"
              icon="prohibit"
              color={null}
              checked={methodId === null}
              onSelect={() => setMethodId(null)}
              group="series-method"
            />
            {dead && (
              <MethodRow
                name="Forma removida"
                icon="wallet"
                color={null}
                checked
                onSelect={() => setMethodId(methodId)}
                group="series-method"
              />
            )}
            {paymentMethods.map((method) => (
              <MethodRow
                key={method.id}
                name={method.name}
                icon={method.icon}
                color={method.color}
                credit={isCreditCard(method)}
                detail={cardDetail(method)}
                checked={methodId === method.id}
                onSelect={() => setMethodId(method.id)}
                group="series-method"
              />
            ))}
          </div>
        </div>
      );
    }

    if (readjusting) return <ReadjustSummary r={readjust} />;

    return (
      <div class="rounded-[18px] bg-surface-2 px-4 py-3.5 text-sm" aria-live="polite">
        <p class="font-semibold">
          {following ? `De ${monthName(period)} em diante` : `Só ${monthName(period)}`}
        </p>
        {lines.map((line) => (
          <p key={line} class="mt-1.5">
            {line}
          </p>
        ))}
        {amountChanged && (
          <TenfoldNotice previousMinor={record.amountMinor} nextMinor={amountMinor} />
        )}
        {following ? (
          <>
            {plan !== null && plan.following.length > 0 && (
              <p class="mt-3">{updatesLabel(plan.following.length)}</p>
            )}
            {plan !== null && plan.kept.length > 0 && (
              <p class="mt-1 text-muted">{keptLabel(plan.kept.length)}</p>
            )}
          </>
        ) : (
          <p class="mt-3 text-muted">A repetição e os outros meses ficam como estão.</p>
        )}
        {!following && dateChanged && (
          <p class="mt-1.5">Data: {chipDate(draft.occurredOn, today)}</p>
        )}
        {!changed && <p class="mt-1.5 text-muted">Nada mudou.</p>}
      </div>
    );
  }

  const position = installmentOf(series, period);
  return (
    <StepSheet
      title={installments ? "Ajustar parcelas" : "Ajustar repetição"}
      subtitle={
        installments && position !== null
          ? `${series.description} · parcela ${position.k} de ${position.n}`
          : `${series.description} · ${(FREQUENCY_LABELS[series.frequency] ?? series.frequency).toLowerCase()}`
      }
      steps={steps}
      validate={validate}
      renderStep={renderStep}
      finishLabel={
        readjusting
          ? "Confirmar reajuste"
          : following && ending
            ? installments
              ? "Encerrar parcelas"
              : "Encerrar repetição"
            : "Salvar ajustes"
      }
      onFinish={() =>
        onSave({ scope, draft, extras, readjust: readjusting ? readjust.input : null })
      }
      onClose={onClose}
    />
  );
}
