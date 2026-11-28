import { useState } from "preact/hooks";
import type { Transaction } from "../../domain/model/transaction";
import { digitsOf, MAX_MINOR, maskDigits, minorOf } from "../../domain/money/mask";
import { Button } from "../ui/button";
import { DateButton } from "../ui/date-field";
import { SheetFooter, SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { periodLabel } from "./adjust-sheet";

export interface ConfirmSheetProps {
  /** A ocorrência estimada. */
  record: Transaction;
  today: string;
  onConfirm: (actual: Pick<Transaction, "amountMinor" | "occurredOn">) => void;
  onClose: () => void;
}

/**
 * Confirmar o valor real de uma estimativa: valor e data, já preenchidos com
 * os da estimativa. Conta que veio igual ao palpite se confirma com um toque.
 *
 * A data é editável porque a ração não tem dia: a ocorrência nasce no dia
 * escolhido para a série, e a compra de verdade foi quando o saco acabou.
 */
export function ConfirmSheet({ record, today, onConfirm, onClose }: ConfirmSheetProps) {
  const [amount, setAmount] = useState(String(record.amountMinor));
  const [occurredOn, setOccurredOn] = useState(record.occurredOn);
  const amountMinor = minorOf(amount);
  const valid = amountMinor > 0 && amountMinor <= MAX_MINOR;

  const shown = maskDigits(amount);

  return (
    <div class="flex flex-col">
      <SheetHeader title="Confirmar valor" onClose={onClose} />

      <p class="mt-1 text-sm text-muted">
        {record.description} · {periodLabel(record.occurredOn.slice(0, 7))} · estimado{" "}
        <span class="hf-num text-fg">~{brl(record.amountMinor)}</span>
      </p>

      {/* Valor em destaque, centralizado como na prancha: o campo é o mesmo input de
          antes, só sem caixa; "R$" a 0.6em e muted, número em 700 e centavos no tamanho cheio. */}
      <div class="mt-5 text-center">
        <label class="text-[13px] font-semibold text-muted" for="confirm-amount">
          Valor real
        </label>
        <div class="mt-1.5 flex items-center justify-center gap-2">
          <span aria-hidden="true" class="text-[26px] leading-none font-medium text-muted">
            R$
          </span>
          <input
            id="confirm-amount"
            type="text"
            inputMode="numeric"
            autocomplete="off"
            placeholder="0,00"
            value={shown}
            onInput={(event) => setAmount(digitsOf(event.currentTarget))}
            style={{ width: `${Math.max(shown.length, 4) + 1}ch` }}
            class="hf-num max-w-full min-w-0 bg-transparent p-0 text-center text-[44px] leading-[1.1]
              font-bold tracking-[-0.03em] text-fg caret-accent outline-none placeholder:text-muted/60"
          />
        </div>
        <p class="mt-2 text-[13px] text-muted">Entra na média das próximas estimativas.</p>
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

      <SheetFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          class="flex-1"
          icon="check"
          disabled={!valid}
          onClick={() => onConfirm({ amountMinor, occurredOn })}
        >
          Confirmar
        </Button>
      </SheetFooter>
    </div>
  );
}
