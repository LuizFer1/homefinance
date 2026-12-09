import { useState } from "preact/hooks";
import type { AppState } from "../../domain/model/app-state";
import { isAlive } from "../../domain/model/base";
import type { Reserve, ReserveMovement, WithdrawReason } from "../../domain/model/reserve";
import {
  isWithdrawReason,
  WITHDRAW_REASON_LABELS,
  WITHDRAW_REASONS,
} from "../../domain/model/reserve";
import { MAX_MINOR, minorOf, onlyDigits } from "../../domain/money/mask";
import { monthOf } from "../../domain/projections/periods";
import { listCategoriesFor } from "../../domain/projections/selectors";
import { actsAsEmergency, reserveBalance } from "../../domain/reserves/balances";
import { emergencyTarget } from "../../domain/reserves/essential";
import { formatMonths, monthsCovered, projectedCompletion } from "../../domain/reserves/goals";
import { type StepContext, type StepProblem, StepSheet } from "../business/step-sheet";
import { Icon } from "../icons/icon";
import { CategoryTile } from "../transactions/choice-tiles";
import { AmountField } from "../ui/amount-field";
import { DateButton } from "../ui/date-field";
import { LABEL } from "../ui/field";
import { IconField } from "../ui/icon-field";
import { brl, compactBRL } from "../ui/money";
import { Toggle } from "../ui/toggle";
import { deadlineLabel, monthName } from "./format";
import { MeterGoal, MonthsMeter } from "./months-meter";
import { ReservePicker } from "./sheet-parts";
import type { MovementInput } from "./store";

export interface WithdrawSheetProps {
  state: AppState;
  reserve: Reserve;
  today: string;
  editing: ReserveMovement | null;
  onSubmit: (input: MovementInput & { reason: WithdrawReason }) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Motivo gravado desconhecido (versão futura) vira "Outro": melhor que obrigar a escolher de novo. */
function initialReason(editing: ReserveMovement | null): WithdrawReason | null {
  if (editing === null || editing.reason === null) return null;
  return isWithdrawReason(editing.reason) ? editing.reason : "other";
}

const STEPS = ["Valor", "Detalhes", "Prévia"] as const;

const OVER_MESSAGE = "Maior que o saldo da reserva";

/** 2d: retirar de uma reserva, sempre com motivo (ou editar uma retirada), em três etapas. */
export function WithdrawSheet({
  state,
  reserve,
  today,
  editing,
  onSubmit,
  onDelete,
  onClose,
}: WithdrawSheetProps) {
  const [target, setTarget] = useState(reserve);
  const [occurredOn, setOccurredOn] = useState(editing?.occurredOn ?? today);
  const [digits, setDigits] = useState(
    editing === null ? "" : String(Math.abs(editing.amountMinor)),
  );
  const [reason, setReason] = useState<WithdrawReason | null>(initialReason(editing));
  const [description, setDescription] = useState(editing?.description ?? "");
  // Lançamento vivo ligado à retirada; apagado em outro lugar vale desligado.
  const linkedId = editing?.expenseId ?? null;
  const linkedTx = linkedId === null ? undefined : state.transactions[linkedId];
  const linked = isAlive(linkedTx) ? linkedTx : null;
  // Ligação sem a linha no aparelho: o lançamento ainda não chegou pelo sync, o que é
  // diferente de apagado. Não dá para ligar nem desligar sem criar uma segunda despesa.
  const pending = linkedId !== null && linkedTx === undefined;
  const [expenseOn, setExpenseOn] = useState(linked !== null);
  const [categoryId, setCategoryId] = useState<string | null>(linked?.categoryId ?? null);
  const categoryItems = listCategoriesFor(state, "expense");
  const categoryName = categoryItems.find((c) => c.id === categoryId)?.name ?? "Sem categoria";

  const amount = minorOf(digits);
  const moving = editing !== null && target.id !== editing.reserveId;
  // Editar devolve a retirada original ao saldo antes de comparar: senão não daria
  // para corrigir uma retirada que já esvaziou a reserva. Em outra reserva a
  // retirada original não é dela, então nada volta.
  const available =
    reserveBalance(state, target.id) +
    (editing === null || moving ? 0 : Math.abs(editing.amountMinor));
  const over = amount > available;
  // Acima do saldo o erro já avisa; a prévia não mostra saldo ou meses negativos.
  const after = Math.max(0, available - amount);
  const returned = Math.min(amount, available);
  const emergency = actsAsEmergency(state, target);
  const goal = emergency ? emergencyTarget(state, target, today) : null;
  const futureDate = occurredOn > today && occurredOn !== editing?.occurredOn;
  const targetMinor = goal !== null ? goal.targetMinor : target.targetMinor;

  // `validate` segue barrando "Continuar" quando passa do saldo, mas a mensagem já está sob
  // o valor (aviso ao vivo): o sheet não a repete, porque quem desenha o campo escolhe uma só.
  function validate(index: number): StepProblem | null {
    if (index === 0) {
      if (amount <= 0 || amount > MAX_MINOR) {
        return { field: "withdraw-amount", message: "Digite o valor a retirar" };
      }
      if (over) return { field: "withdraw-amount", message: OVER_MESSAGE };
    }
    if (index === 1) {
      if (reason === null) return { message: "Escolha para quê é a retirada" };
      if (futureDate) return { message: "A data não pode ser futura" };
    }
    return null;
  }

  function renderStep(step: string, { error }: StepContext) {
    if (step === "Valor") {
      return (
        <>
          <AmountField
            id="withdraw-amount"
            digits={digits}
            onDigits={setDigits}
            error={over ? OVER_MESSAGE : error("withdraw-amount")}
          />
          <div class="mt-4 flex gap-2">
            <button
              type="button"
              disabled={available <= 0}
              onClick={() => setDigits(onlyDigits(String(Math.floor(available / 2))))}
              class="hf-press h-10 flex-1 rounded-full bg-surface-2 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--color-divider)] disabled:pointer-events-none disabled:opacity-45"
            >
              Metade
            </button>
            <button
              type="button"
              disabled={available <= 0}
              onClick={() => setDigits(onlyDigits(String(Math.min(available, MAX_MINOR))))}
              class="hf-press hf-num h-10 flex-[2] rounded-full bg-surface-2 text-sm font-semibold whitespace-nowrap shadow-[inset_0_0_0_1px_var(--color-divider)] disabled:pointer-events-none disabled:opacity-45"
            >
              Tudo · {brl(available)}
            </button>
          </div>
        </>
      );
    }

    if (step === "Detalhes") {
      return (
        <div class="flex flex-col gap-4">
          <ReservePicker
            state={state}
            value={target}
            label="Retirar de"
            showBalance
            onChange={setTarget}
          />

          <fieldset class="border-0 p-0">
            <legend class={`${LABEL} p-0`}>Para quê?</legend>
            <div class="mt-2 flex flex-wrap gap-2">
              {WITHDRAW_REASONS.map((value) => (
                // Pílula de 36px do handoff: o `RadioChip` compartilhado é 40px e raio 8, então o
                // rádio nativo (foco, setas, leitor de tela) fica e só o desenho é próprio.
                <label
                  key={value}
                  class={`hf-press flex h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold
                    has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                      reason === value
                        ? "bg-accent-900 text-accent-200 shadow-[inset_0_0_0_1px_var(--color-accent)]"
                        : "bg-surface-2 text-muted"
                    }`}
                >
                  <input
                    type="radio"
                    name="withdraw-reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                    class="sr-only"
                  />
                  {WITHDRAW_REASON_LABELS[value]}
                </label>
              ))}
            </div>
          </fieldset>

          <IconField
            icon="pencil-simple"
            type="text"
            aria-label="Descrição"
            placeholder="Descrição (opcional)"
            autocomplete="off"
            value={description}
            onInput={(event) => setDescription(event.currentTarget.value)}
          />

          <DateButton
            id="withdraw-date"
            label="Data"
            value={occurredOn}
            today={today}
            max={today}
            onChange={setOccurredOn}
          />

          {pending ? (
            <p class="text-[13px] text-muted">O lançamento ainda não chegou neste aparelho</p>
          ) : (
            <Toggle
              checked={expenseOn}
              onChange={setExpenseOn}
              label="Lançar também como despesa"
            />
          )}
          {linked !== null && (
            <p class="text-[13px] text-muted">
              {expenseOn
                ? "Excluir a retirada não apaga o lançamento de despesa. Apague no Início se quiser."
                : "Ao salvar, o lançamento de despesa é apagado."}
            </p>
          )}
          {expenseOn && (
            <fieldset class="border-0 p-0">
              <legend class={`${LABEL} p-0`}>Categoria</legend>
              <div class="mt-2 grid grid-cols-4 gap-2">
                <CategoryTile
                  name="Sem categoria"
                  icon="prohibit"
                  color={null}
                  group="withdraw-category"
                  checked={categoryId === null}
                  onSelect={() => setCategoryId(null)}
                />
                {categoryItems.map((category) => (
                  <CategoryTile
                    key={category.id}
                    name={category.name}
                    icon={category.icon}
                    color={category.color}
                    group="withdraw-category"
                    checked={categoryId === category.id}
                    onSelect={() => setCategoryId(category.id)}
                  />
                ))}
              </div>
            </fieldset>
          )}
        </div>
      );
    }

    const monthly = target.recurring?.amountMinor ?? null;
    const reachedAt =
      targetMinor !== null && targetMinor > 0
        ? projectedCompletion(targetMinor, after, monthly, today)
        : null;
    return (
      <div class="rounded-2xl bg-warning/[0.12] px-3.5 py-3">
        <div class="hf-num flex justify-between text-sm">
          <span>Retirar</span>
          <span class="font-semibold">{brl(amount)}</span>
        </div>
        <div class="hf-num mt-1 flex justify-between text-sm">
          <span>Depois da retirada</span>
          <span class="font-semibold">{brl(after)}</span>
        </div>
        {goal !== null && (
          <div class="relative mt-2.5 pt-[22px]">
            <MeterGoal multiple={target.multiple ?? 6} compact />
            <MonthsMeter
              months={monthsCovered(after, goal.costMinor)}
              removedMonths={monthsCovered(returned, goal.costMinor)}
              height={8}
            />
          </div>
        )}
        <div class="hf-num mt-2 flex items-baseline justify-between gap-3 text-[13px]">
          {goal !== null && (
            <span class="shrink-0 font-semibold whitespace-nowrap text-warning-fg">
              Cobre {formatMonths(monthsCovered(after, goal.costMinor))} meses
            </span>
          )}
          <span class="ml-auto min-w-0 text-right text-muted">
            volta {compactBRL(returned)} ao saldo de {monthName(monthOf(occurredOn))}
          </span>
        </div>
        {targetMinor !== null && targetMinor > 0 && (
          <p class="hf-num mt-2 text-[13px] text-muted">
            {Math.round((after / targetMinor) * 100)}% da meta
          </p>
        )}
        {expenseOn && (
          <p class="hf-num mt-2 text-[13px] text-muted">
            Vira despesa de {brl(amount)} em {categoryName}
          </p>
        )}
        {reachedAt !== null && (
          <p class="mt-2 flex items-start gap-2 text-[13px] text-warning-fg">
            <Icon name="warning" size={16} class="mt-px shrink-0" />A data prevista passa para{" "}
            {deadlineLabel(reachedAt, today)}
          </p>
        )}
      </div>
    );
  }

  return (
    <StepSheet
      title={editing === null ? "Retirar" : "Editar retirada"}
      steps={STEPS}
      validate={validate}
      renderStep={renderStep}
      finishLabel="Retirar"
      onFinish={async () => {
        if (reason === null) return;
        const text = description.trim();
        onSubmit({
          amountMinor: amount,
          description: text === "" ? null : text,
          occurredOn,
          reason,
          reserveId: target.id,
          // Lançamento pendente: omitido, para a store manter a ligação como está.
          ...(pending ? {} : { expense: expenseOn ? { categoryId } : null }),
        });
      }}
      onDelete={editing === null ? undefined : async () => onDelete()}
      deleteLabel="Excluir retirada"
      onClose={onClose}
    />
  );
}
