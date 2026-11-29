import type { ComponentChildren } from "preact";
import type { Reserve } from "../../domain/model/reserve";
import { digitsOf, maskDigits } from "../../domain/money/mask";
import { LABEL } from "../ui/field";
import { brl } from "../ui/money";
import { IconTile } from "../ui/tile";
import { AccentIconBox } from "./accent-icon-box";

/**
 * Valor do sheet: número grande (44px/700) centrado, com "R$" a 0.6em em `muted`.
 *
 * É um `<input>` de verdade e não texto desenhado com cursor falso: o teclado
 * numérico, a seleção e o leitor de tela dependem do campo real. O caret nativo
 * ganha a cor de acento. A largura acompanha o que foi digitado (em `ch`, com os
 * algarismos tabulares) para o conjunto "R$ valor" ficar centrado no sheet.
 */
export function AmountField({
  id,
  digits,
  onDigits,
  describedBy,
}: {
  id: string;
  digits: string;
  onDigits: (digits: string) => void;
  /** Id do aviso/erro abaixo do campo, para o leitor de tela lê-lo junto do valor. */
  describedBy?: string;
}) {
  const shown = maskDigits(digits);

  return (
    <>
      <label for={id} class="sr-only">
        Valor
      </label>
      <div class="hf-num flex items-baseline justify-center gap-[0.25em] py-1 text-[44px] leading-[1.1] font-bold tracking-[-0.03em]">
        <span aria-hidden="true" class="text-[0.6em] font-medium tracking-normal text-muted">
          R$
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autocomplete="off"
          placeholder="0,00"
          aria-describedby={describedBy}
          value={shown}
          onInput={(event) => onDigits(digitsOf(event.currentTarget))}
          style={{ width: `${Math.max(4, shown.length) + 0.5}ch` }}
          class="min-w-0 bg-transparent text-center caret-accent outline-none placeholder:text-muted/60"
        />
      </div>
    </>
  );
}

/**
 * "Guardar em" / "Retirar de": a reserva do sheet num cartão `surface-2`, com o
 * ícone da identidade dela. `isEmergency` vem de quem tem o state
 * (`actsAsEmergency`): o `kind` sozinho trataria a emergência duplicada como a da
 * casa. O saldo (Retirar) é opcional; não há seta porque a reserva não se troca aqui.
 */
export function SheetSubtitle({
  reserve,
  isEmergency,
  prefix,
  balance,
}: {
  reserve: Reserve;
  isEmergency: boolean;
  prefix: "Na" | "Da";
  balance?: number;
}) {
  const label: ComponentChildren = prefix === "Na" ? "Guardar em" : "Retirar de";

  return (
    <div class="mt-4">
      <h3 class={`${LABEL} mb-2`}>{label}</h3>
      <div class="flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-3">
        {isEmergency ? (
          <AccentIconBox size={36} />
        ) : (
          <IconTile
            icon={reserve.icon}
            color={reserve.color}
            size={36}
            iconSize={16}
            shape="circle"
          />
        )}
        <span class="min-w-0 flex-1 truncate text-[15px] font-medium">
          {isEmergency ? "Reserva de emergência" : reserve.name}
        </span>
        {balance !== undefined && (
          <span class="hf-num text-sm font-medium text-muted">{brl(balance)}</span>
        )}
      </div>
    </div>
  );
}
