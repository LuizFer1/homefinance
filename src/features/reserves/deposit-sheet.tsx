import { useState } from "preact/hooks";
import { dayOfMonthClamped } from "../../domain/dates/business-day";
import { shiftMonth } from "../../domain/dates/calendar";
import type { AppState } from "../../domain/model/app-state";
import type { Reserve, ReserveMovement } from "../../domain/model/reserve";
import { EMERGENCY_NAME } from "../../domain/model/reserve";
import { MAX_MINOR, minorOf, onlyDigits } from "../../domain/money/mask";
import { monthOf } from "../../domain/projections/periods";
import {
  actsAsEmergency,
  availableBalance,
  monthBalance,
  reserveBalance,
} from "../../domain/reserves/balances";
import { hasDeposit } from "../../domain/reserves/deposits";
import { emergencyTarget } from "../../domain/reserves/essential";
import { formatMonths, monthsCovered, projectedCompletion } from "../../domain/reserves/goals";
import { Icon } from "../icons/icon";
import { AmountField } from "../ui/amount-field";
import { DateButton } from "../ui/date-field";
import { IconField } from "../ui/icon-field";
import { brl, signedBRL } from "../ui/money";
import { SettingsTile } from "../ui/settings-tile";
import { type StepContext, type StepProblem, StepSheet } from "../ui/step-sheet";
import { Toggle } from "../ui/toggle";
import { dayOfDate, deadlineLabel, monthName, movementDateLabel } from "./format";
import { ReservePicker } from "./sheet-parts";
import type { MovementInput } from "./store";

export interface DepositSheetProps {
  state: AppState;
  reserve: Reserve;
  today: string;
  /** Em edição: o movimento existente (sem toggle de recorrência, com HoldToDelete). */
  editing: ReserveMovement | null;
  onSubmit: (input: MovementInput, setRecurring: boolean | undefined) => void;
  onDelete: () => void;
  onClose: () => void;
}

/**
 * Quando o depósito mensal cai de novo. Com a regra já ativa, o mês ainda sem
 * movimento e o dia por vir, é neste mês; em qualquer outro caso (acabou de
 * ligar, ou o mês já tem o depósito) é no mês seguinte. Sem regra o dia é o de
 * hoje, porque ligar o toggle faz este próprio depósito ser o do mês.
 */
export function nextDepositLabel(state: AppState, reserve: Reserve, today: string): string {
  const month = monthOf(today);
  const day = reserve.recurring?.day ?? dayOfDate(today);
  // Regra que só vale a partir de um mês futuro: o próximo depósito é o do `since`.
  if (reserve.recurring !== null && reserve.recurring.since > month) {
    return movementDateLabel(dayOfMonthClamped(reserve.recurring.since, day));
  }
  const thisMonth = dayOfMonthClamped(month, day);
  const pending =
    reserve.recurring !== null &&
    // Pela chave: o lugar v1 do mês pode ser do depósito de outra reserva.
    !hasDeposit(state.reserveMovements, reserve.id, month) &&
    thisMonth > today;
  const date = pending ? thisMonth : dayOfMonthClamped(shiftMonth(month, 1), day);
  return movementDateLabel(date);
}

const STEPS = ["Valor", "Detalhes", "Prévia"] as const;

const NEGATIVE_MESSAGE = "A reserva ficaria negativa";

/**
 * A frase da prévia, corrida. Meses e porcentagem **truncam** (nunca arredondam
 * para cima): "4,0 meses" ou "100% da meta" quando ainda falta um pouco diria à
 * família que já chegou, e os dois números têm de seguir a mesma regra.
 */
function afterSentence(
  after: number,
  goal: { costMinor: number } | null,
  targetMinor: number | null,
  reachedAt: string | null,
  today: string,
): string {
  const parts: string[] = [];
  if (goal !== null) {
    parts.push(
      `cobre ${formatMonths(monthsCovered(after, goal.costMinor))} meses do custo essencial`,
    );
  }
  if (targetMinor !== null && targetMinor > 0) {
    const percent = Math.floor((Math.max(0, after) / targetMinor) * 100);
    parts.push(`é ${percent}% da meta`);
  }
  let text = `Depois: ${brl(after)}`;
  if (parts.length > 0) text += `, que ${parts.join(" e ")}`;
  if (reachedAt !== null)
    text += `; no ritmo atual você chega lá em ${deadlineLabel(reachedAt, today)}`;
  return `${text}.`;
}

/**
 * O saldo total negativo não impede guardar, mas a prévia não pode esconder isso.
 * Só se chama com valor > 0 (a etapa 1 recusa zero), então o total sempre cai: não
 * existe o caso "continua negativo" sem mudar.
 */
function negativeTotalWarning(before: number): string {
  return before >= 0
    ? "Podemos gastar ficaria negativo"
    : "Podemos gastar já está negativo e ficaria ainda menor";
}

/** 2c: guardar dinheiro do saldo do mês numa reserva (ou editar um guardado), em três etapas. */
export function DepositSheet({
  state,
  reserve,
  today,
  editing,
  onSubmit,
  onDelete,
  onClose,
}: DepositSheetProps) {
  const [target, setTarget] = useState(reserve);
  const [occurredOn, setOccurredOn] = useState(editing?.occurredOn ?? today);
  const [digits, setDigits] = useState(editing === null ? "" : String(editing.amountMinor));
  const [description, setDescription] = useState(editing?.description ?? "");
  const [recurring, setRecurring] = useState(reserve.recurring !== null);
  const initialRecurring = target.recurring !== null;

  const month = monthOf(occurredOn);
  const amount = minorOf(digits);
  const moving = editing !== null && target.id !== editing.reserveId;
  const original = editing === null || moving ? 0 : editing.amountMinor;
  // Editar não pode contar o próprio guardado duas vezes: o saldo do mês já o
  // descontou, mas só se a data nova ainda cai no mesmo mês dele.
  const monthAvailable =
    monthBalance(state, month) +
    (editing !== null && monthOf(editing.occurredOn) === month ? editing.amountMinor : 0);
  const over = amount > monthAvailable;
  // O "Podemos gastar" é o do Início, da mesma função: o guardado em edição já foi
  // descontado dele, então volta antes de descontar o valor novo (como acima). Com data
  // futura ele ainda não saiu do saldo: devolvê-lo mostraria um dinheiro que não existe.
  const totalBefore =
    availableBalance(state, today) +
    (editing !== null && editing.occurredOn <= today ? editing.amountMinor : 0);
  // Guardado com data futura ainda não sai do saldo de hoje, como no Início.
  const totalAfter = totalBefore - (occurredOn <= today ? amount : 0);
  const emergency = actsAsEmergency(state, target);
  const goal = emergency ? emergencyTarget(state, target, today) : null;
  const balance = reserveBalance(state, target.id);
  const after = balance - original + amount;
  // Excluir tira o guardado inteiro: se retiradas já gastaram parte dele, a
  // reserva ficaria negativa e a store recusaria. Melhor nem oferecer a lixeira.
  const sourceBalance = editing === null ? 0 : reserveBalance(state, editing.reserveId);
  const deletable = editing !== null && sourceBalance - editing.amountMinor >= 0;
  // A store recusa editar para um valor que deixe a reserva abaixo de zero (e
  // trocar de reserva tira o guardado da de origem).
  const negative =
    editing !== null && (moving ? sourceBalance - editing.amountMinor < 0 : after < 0);
  const futureDate = occurredOn > today && occurredOn !== editing?.occurredOn;
  const dayOfRule = target.recurring?.day ?? dayOfDate(today);
  const targetMinor = goal !== null ? goal.targetMinor : target.targetMinor;
  const monthlyMinor = recurring ? (target.recurring?.amountMinor ?? amount) : null;
  const reachedAt =
    targetMinor !== null && targetMinor > 0
      ? projectedCompletion(targetMinor, after, monthlyMinor, today)
      : null;
  const targetName = emergency ? EMERGENCY_NAME : target.name;

  function add(minor: number) {
    setDigits(onlyDigits(String(Math.min(amount + minor, MAX_MINOR))));
  }

  function validate(index: number): StepProblem | null {
    if (index === 0) {
      if (amount <= 0 || amount > MAX_MINOR) {
        return { field: "deposit-amount", message: "Digite o valor a guardar" };
      }
      if (negative) return { field: "deposit-amount", message: NEGATIVE_MESSAGE };
    }
    if (index === 1 && futureDate) return { message: "A data não pode ser futura" };
    return null;
  }

  function renderStep(step: string, { error }: StepContext) {
    if (step === "Valor") {
      return (
        <>
          <AmountField
            id="deposit-amount"
            digits={digits}
            onDigits={setDigits}
            describedBy={over ? "deposit-warning" : undefined}
            // O aviso ao vivo e o do toque são a mesma frase: um só lugar, sob o valor.
            error={negative ? NEGATIVE_MESSAGE : error("deposit-amount")}
          />
          {editing !== null && !deletable && (
            <p class="mt-1.5 text-center text-xs text-muted">
              Já foi retirado: exclua a retirada antes
            </p>
          )}
          {over && (
            <p id="deposit-warning" class="mt-1 text-center text-[13px] text-warning-fg">
              Maior que o saldo de {monthName(month)}
            </p>
          )}
          <div class="mt-4 flex gap-2">
            {[5_000, 10_000, 50_000].map((minor) => (
              <button
                key={minor}
                type="button"
                onClick={() => add(minor)}
                class="hf-press hf-num h-10 flex-1 rounded-full bg-surface-2 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--color-divider)]"
              >
                +{minor / 100}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={monthAvailable <= 0}
            onClick={() => setDigits(onlyDigits(String(Math.min(monthAvailable, MAX_MINOR))))}
            class="hf-press mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-surface-2
              px-2 text-[13px] font-semibold whitespace-nowrap shadow-[inset_0_0_0_1px_var(--color-divider)]
              disabled:pointer-events-none disabled:opacity-45"
          >
            <Icon name="sparkle" size={14} />
            Sobra do mês
          </button>
        </>
      );
    }

    if (step === "Detalhes") {
      return (
        <div class="flex flex-col gap-4">
          <ReservePicker
            state={state}
            value={target}
            label="Guardar em"
            lockedHint={
              editing?.recurring === true ? `Depósito automático de ${targetName}` : undefined
            }
            onChange={(next) => {
              setTarget(next);
              setRecurring(next.recurring !== null);
            }}
          />
          <DateButton
            id="deposit-date"
            label="Data"
            value={occurredOn}
            today={today}
            max={today}
            onChange={setOccurredOn}
          />
          {editing === null && (
            <div class="flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-2">
              <SettingsTile icon="repeat" />
              <Toggle
                class="min-w-0 flex-1"
                checked={recurring}
                onChange={setRecurring}
                label="Guardar todo mês"
                hint={
                  recurring
                    ? `Dia ${dayOfRule} · próximo em ${nextDepositLabel(state, target, today)}`
                    : undefined
                }
              />
            </div>
          )}
          <IconField
            icon="pencil-simple"
            type="text"
            aria-label="Descrição"
            placeholder="Descrição (opcional)"
            autocomplete="off"
            value={description}
            onInput={(event) => setDescription(event.currentTarget.value)}
          />
        </div>
      );
    }

    return (
      <>
        <div class="flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-3">
          <SettingsTile icon="wallet" />
          <div class="min-w-0 flex-1">
            <div class="text-[15px] font-medium">
              Guardar <span class="hf-num font-semibold">{brl(amount)}</span> do saldo de{" "}
              {monthName(month)}
            </div>
            {/*
              Sinal tipográfico (−R$) colado ao valor: o hífen ASCII de `brl` deixava o "-" no
              fim de uma linha e o "R$ 92,98" na seguinte (#173).
            */}
            <div class="hf-num text-[13px] text-muted">
              Saldo do mês: de {signedBRL(monthAvailable)} para {signedBRL(monthAvailable - amount)}
            </div>
            <div class="hf-num text-[13px] text-muted">
              Podemos gastar: de {signedBRL(totalBefore)} para {signedBRL(totalAfter)}
            </div>
          </div>
        </div>
        {totalAfter < 0 && (
          <p
            role="status"
            class="mt-3 flex items-start gap-2 text-[13px] text-warning-fg text-pretty"
          >
            <Icon name="warning-circle" size={16} class="mt-px shrink-0" />
            <span>{negativeTotalWarning(totalBefore)}</span>
          </p>
        )}
        <p class="mt-4 flex items-start gap-2.5 rounded-2xl bg-accent-900 px-3.5 py-3 text-sm text-accent-200 text-pretty">
          <Icon name="info" size={18} class="mt-px shrink-0" />
          <span>
            <span class="hf-num font-medium">
              {afterSentence(after, goal, targetMinor, reachedAt, today)}
            </span>
            <span class="mt-1.5 block">
              Não conta como despesa: o dinheiro só muda de lugar. Sai do dinheiro livre do mês.
            </span>
          </span>
        </p>
      </>
    );
  }

  return (
    <StepSheet
      title={editing === null ? "Guardar" : "Editar guardado"}
      steps={STEPS}
      validate={validate}
      renderStep={renderStep}
      finishLabel="Guardar"
      onFinish={async () =>
        onSubmit(
          {
            amountMinor: amount,
            description: description.trim() === "" ? null : description.trim(),
            occurredOn,
            reserveId: target.id,
          },
          // Só avisa a store quando o usuário mexeu: reenviar o estado inicial
          // reescreveria a regra (e o `since`) sem ninguém ter pedido.
          editing === null && recurring !== initialRecurring ? recurring : undefined,
        )
      }
      onDelete={deletable ? async () => onDelete() : undefined}
      deleteLabel="Excluir guardado"
      onClose={onClose}
    />
  );
}
