import { useState } from "preact/hooks";
import type { Transaction } from "../../domain/model/transaction";
import { MAX_MINOR, minorOf } from "../../domain/money/mask";
import { monthYearLabel } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";
import { AmountField, needsCentsLegend } from "../ui/amount-field";
import { Button } from "../ui/button";
import { DateButton } from "../ui/date-field";
import { HINT, LABEL } from "../ui/field";
import { SheetFooter, SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { TenfoldNotice } from "../ui/tenfold-notice";

export interface ConfirmSheetProps {
  /** A ocorrência estimada. */
  record: Transaction;
  today: string;
  onConfirm: (actual: Pick<Transaction, "amountMinor" | "occurredOn">) => void;
  /** Abre o "Ajustar recorrência" desta série; sem ele o botão não aparece. */
  onAdjust?: () => void;
  onClose: () => void;
}

/**
 * Confirmar o valor real de uma estimativa: valor e data, já preenchidos com
 * os da estimativa. Conta que veio igual ao palpite se confirma com um toque.
 *
 * A data é editável porque a ração não tem dia: a ocorrência nasce no dia
 * escolhido para a série, e a compra de verdade foi quando o saco acabou.
 */
export function ConfirmSheet({ record, today, onConfirm, onAdjust, onClose }: ConfirmSheetProps) {
  const [amount, setAmount] = useState(String(record.amountMinor));
  const [occurredOn, setOccurredOn] = useState(record.occurredOn);
  const amountMinor = minorOf(amount);
  const valid = amountMinor > 0 && amountMinor <= MAX_MINOR;

  return (
    <div class="flex flex-col">
      <SheetHeader title="Confirmar valor" onClose={onClose} />

      <p class="mt-1 text-sm text-muted">
        {record.description} · {monthYearLabel(record.occurredOn.slice(0, 7))} · estimado{" "}
        <span class="hf-num text-fg">~{brl(record.amountMinor)}</span>
      </p>

      {/* Valor em destaque: o AmountField único do app (R$, centavos e legenda). */}
      <div class="mt-5 text-center">
        <p aria-hidden="true" class={LABEL}>
          Valor real
        </p>
        <AmountField id="confirm-amount" label="Valor real" digits={amount} onDigits={setAmount} />
        {!needsCentsLegend(amount) && <p class={HINT}>Entra na média das próximas estimativas.</p>}
        {/* Estimativa contra o valor real: um zero a mais ou a menos é o erro típico. */}
        <TenfoldNotice previousMinor={record.amountMinor} nextMinor={amountMinor} />
      </div>

      <div class="mt-5">
        <DateButton
          id="confirm-date"
          label="Data"
          value={occurredOn}
          today={today}
          onChange={setOccurredOn}
        />
      </div>

      {/* Link no corpo: no rodapé, "Ajustar" ocupava o lugar do Cancelar e a saída era só o X. */}
      {onAdjust !== undefined && (
        <button
          type="button"
          onClick={onAdjust}
          class="hf-press mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-300"
        >
          <Icon name="repeat" size={16} />
          Ajustar a repetição
        </button>
      )}

      <SheetFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        {/* O botão nomeia o valor que vai valer: "Confirmar" sozinho não dizia quanto. */}
        <Button
          class="flex-1"
          icon="check"
          iconSide="left"
          disabled={!valid}
          onClick={() => onConfirm({ amountMinor, occurredOn })}
        >
          {valid ? `Confirmar ${brl(amountMinor)}` : "Confirmar"}
        </Button>
      </SheetFooter>
    </div>
  );
}
