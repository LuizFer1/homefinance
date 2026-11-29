import { useState } from "preact/hooks";
import { dayOfMonthClamped } from "../../domain/dates/business-day";
import { shiftMonth } from "../../domain/dates/calendar";
import type { AppState } from "../../domain/model/app-state";
import type { Reserve, ReserveMovement } from "../../domain/model/reserve";
import { MAX_MINOR, minorOf, onlyDigits } from "../../domain/money/mask";
import { monthOf } from "../../domain/projections/periods";
import { actsAsEmergency, monthBalance, reserveBalance } from "../../domain/reserves/balances";
import { hasDeposit } from "../../domain/reserves/deposits";
import { emergencyTarget } from "../../domain/reserves/essential";
import { formatMonths, monthsCovered } from "../../domain/reserves/goals";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";
import { FIELD_ERROR, LABEL } from "../ui/field";
import { HoldToDelete } from "../ui/hold-button";
import { SheetFooter, SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { SettingsTile } from "../ui/settings-tile";
import { Toggle } from "../ui/toggle";
import { dayOfDate, monthName, movementDateLabel } from "./format";
import { AmountField, SheetSubtitle } from "./sheet-parts";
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

/** 2c: guardar dinheiro do saldo do mês numa reserva (ou editar um guardado). */
export function DepositSheet({
  state,
  reserve,
  today,
  editing,
  onSubmit,
  onDelete,
  onClose,
}: DepositSheetProps) {
  const occurredOn = editing?.occurredOn ?? today;
  const month = monthOf(occurredOn);
  const original = editing?.amountMinor ?? 0;
  const [digits, setDigits] = useState(editing === null ? "" : String(editing.amountMinor));
  const initialRecurring = reserve.recurring !== null;
  const [recurring, setRecurring] = useState(initialRecurring);

  const amount = minorOf(digits);
  // Editar não pode contar o próprio guardado duas vezes: o saldo do mês já o descontou.
  const monthAvailable = monthBalance(state, month) + original;
  const over = amount > monthAvailable;
  const emergency = actsAsEmergency(state, reserve);
  const goal = emergency ? emergencyTarget(state, reserve, today) : null;
  const balance = reserveBalance(state, reserve.id);
  const after = balance - original + amount;
  // Excluir tira o guardado inteiro: se retiradas já gastaram parte dele, a
  // reserva ficaria negativa e a store recusaria. Melhor nem oferecer a lixeira.
  const deletable = editing !== null && balance - original >= 0;
  // A store recusa editar para um valor que deixe a reserva abaixo de zero.
  const negative = editing !== null && after < 0;
  const valid = amount > 0 && amount <= MAX_MINOR && !negative;
  const dayOfRule = reserve.recurring?.day ?? dayOfDate(today);

  function add(minor: number) {
    setDigits(onlyDigits(String(Math.min(amount + minor, MAX_MINOR))));
  }

  return (
    <div class="flex flex-col">
      <SheetHeader
        title={editing === null ? "Guardar" : "Editar guardado"}
        onClose={onClose}
        actions={
          deletable ? <HoldToDelete label="Excluir guardado" onConfirm={onDelete} /> : undefined
        }
      />
      {editing !== null && !deletable && (
        <p class="mt-1.5 text-xs text-muted">Já foi retirado: exclua a retirada antes</p>
      )}

      <div class="mt-4">
        <AmountField
          id="deposit-amount"
          digits={digits}
          onDigits={setDigits}
          describedBy={negative ? "deposit-error" : over ? "deposit-warning" : undefined}
        />
      </div>
      {negative && (
        <p id="deposit-error" class={`${FIELD_ERROR} justify-center`}>
          A reserva ficaria negativa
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
        <button
          type="button"
          disabled={monthAvailable <= 0}
          onClick={() => setDigits(onlyDigits(String(Math.min(monthAvailable, MAX_MINOR))))}
          class="hf-press flex h-10 flex-[2] items-center justify-center gap-1.5 rounded-full bg-surface-2
            px-2 text-[13px] font-semibold whitespace-nowrap shadow-[inset_0_0_0_1px_var(--color-divider)]
            disabled:pointer-events-none disabled:opacity-45"
        >
          <Icon name="sparkle" size={14} />
          Sobra do mês
        </button>
      </div>

      <SheetSubtitle reserve={reserve} isEmergency={emergency} prefix="Na" />

      <h3 class={`${LABEL} mt-4 mb-2`}>Sai de</h3>
      <div class="flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-3">
        <SettingsTile icon="wallet" />
        <div class="min-w-0 flex-1">
          <div class="text-[15px] font-medium">Saldo de {monthName(month)}</div>
          <div class="hf-num text-[13px] text-muted">
            {brl(monthAvailable)} → fica {brl(monthAvailable - amount)}
          </div>
          {over && (
            <div id="deposit-warning" class="mt-0.5 text-[13px] text-warning-fg">
              Maior que o saldo de {monthName(month)}
            </div>
          )}
        </div>
      </div>

      {editing === null && (
        <div class="mt-2.5 flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-2">
          <SettingsTile icon="repeat" />
          <Toggle
            class="min-w-0 flex-1"
            checked={recurring}
            onChange={setRecurring}
            label="Guardar todo mês"
            hint={
              recurring
                ? `Dia ${dayOfRule} · próximo em ${nextDepositLabel(state, reserve, today)}`
                : undefined
            }
          />
        </div>
      )}

      <p class="mt-4 flex items-start gap-2.5 rounded-2xl bg-accent-900 px-3.5 py-3 text-sm text-accent-200 text-pretty">
        <Icon name="info" size={18} class="mt-px shrink-0" />
        <span>
          <span class="hf-num font-medium">
            Depois: {brl(after)}
            {goal !== null && (
              <>
                {" · cobre "}
                {formatMonths(monthsCovered(after, goal.costMinor))} meses
              </>
            )}
          </span>
          <br />
          Não conta como despesa: o dinheiro só muda de lugar. Fica fora do gráfico de gastos.
        </span>
      </p>

      <SheetFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          class="flex-1"
          disabled={!valid}
          onClick={() =>
            onSubmit(
              { amountMinor: amount, description: editing?.description ?? null, occurredOn },
              // Só avisa a store quando o usuário mexeu: reenviar o estado inicial
              // reescreveria a regra (e o `since`) sem ninguém ter pedido.
              editing === null && recurring !== initialRecurring ? recurring : undefined,
            )
          }
        >
          Guardar {brl(amount)}
        </Button>
      </SheetFooter>
    </div>
  );
}
