import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { AppState } from "../../domain/model/app-state";
import { EMERGENCY_NAME, type Reserve } from "../../domain/model/reserve";
import { digitsOf, maskDigits } from "../../domain/money/mask";
import { actsAsEmergency, listReserves, reserveBalance } from "../../domain/reserves/balances";
import { Icon } from "../icons/icon";
import { FIELD_ERROR, LABEL } from "../ui/field";
import { fieldErrorId } from "../ui/form-field";
import { brl, fittedSize } from "../ui/money";
import { IconTile } from "../ui/tile";
import { AccentIconBox } from "./accent-icon-box";

/** Corpo do valor até 11 caracteres; acima disso desce por degraus (`fittedSize`). */
const AMOUNT_SIZE = 44;

/**
 * Valor do sheet: número grande (44px/700) centrado, com "R$" a 0.6em em `muted`.
 *
 * É um `<input>` de verdade e não texto desenhado com cursor falso: o teclado
 * numérico, a seleção e o leitor de tela dependem do campo real. O caret nativo
 * ganha a cor de acento. A largura acompanha o que foi digitado (em `ch`, com os
 * algarismos tabulares) para o conjunto "R$ valor" ficar centrado no sheet.
 *
 * A fonte desce por degraus conforme o comprimento do texto (como o `Money` com `fit`): a
 * 44 px fixos, a partir de R$ 10 milhões o campo passava da largura do sheet em 360 px e o
 * primeiro dígito sumia à esquerda. Ponto e vírgula pesam meio `ch`: são bem mais estreitos
 * que um algarismo, e contá-los inteiros deixava o campo largo demais.
 */
export function AmountField({
  id,
  digits,
  onDigits,
  describedBy,
  error = null,
}: {
  id: string;
  digits: string;
  onDigits: (digits: string) => void;
  /** Id do aviso/erro abaixo do campo, para o leitor de tela lê-lo junto do valor. */
  describedBy?: string;
  /** Erro sob o valor (`role="alert"`, ligado ao campo); nulo = válido. */
  error?: string | null;
}) {
  const shown = maskDigits(digits);
  const punctuation = shown.replace(/[0-9]/g, "").length;
  const columns = shown.length - punctuation / 2;

  return (
    <>
      <label for={id} class="sr-only">
        Valor
      </label>
      <div
        class="hf-num flex items-baseline justify-center gap-[0.25em] py-1 leading-[1.1] font-bold tracking-[-0.03em]"
        style={{ fontSize: `${fittedSize(AMOUNT_SIZE, shown.length)}px` }}
      >
        <span aria-hidden="true" class="text-[0.6em] font-medium tracking-normal text-muted">
          R$
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autocomplete="off"
          placeholder="0,00"
          aria-invalid={error !== null ? true : undefined}
          aria-describedby={
            error !== null ? [fieldErrorId(id), describedBy].filter(Boolean).join(" ") : describedBy
          }
          value={shown}
          onInput={(event) => onDigits(digitsOf(event.currentTarget))}
          style={{ width: `${Math.max(4, columns) + 0.5}ch` }}
          class="min-w-0 bg-transparent text-center caret-accent outline-none placeholder:text-muted aria-invalid:text-danger-fg"
        />
      </div>
      {error !== null && (
        <p id={fieldErrorId(id)} role="alert" class={`${FIELD_ERROR} justify-center`}>
          {error}
        </p>
      )}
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

/** Ícone da reserva: o da emergência é o do app, o das caixinhas é o escolhido. */
function ReserveTile({ reserve, isEmergency }: { reserve: Reserve; isEmergency: boolean }) {
  return isEmergency ? (
    <AccentIconBox size={36} />
  ) : (
    <IconTile icon={reserve.icon} color={reserve.color} size={36} iconSize={16} shape="circle" />
  );
}

export interface ReservePickerProps {
  state: AppState;
  /** Reserva escolhida. */
  value: Reserve;
  onChange: (reserve: Reserve) => void;
  label: "Guardar em" | "Retirar de";
  /** Mostra o saldo de cada uma (no Retirar, é o teto). */
  showBalance?: boolean;
  /**
   * Quando preenchido a linha fica em leitura, sem seta: o depósito mensal
   * pertence à regra da reserva e não troca de lugar.
   */
  lockedHint?: string;
}

/**
 * "Guardar em" / "Retirar de": a reserva do sheet, que abre a lista das reservas
 * vivas da conta (a emergência primeiro, com o saldo de cada uma). A lista é
 * embutida no sheet, empurrando o conteúdo: o sheet rola e um popover absoluto
 * seria recortado. `isEmergency` vem do state (`actsAsEmergency`), como no
 * `SheetSubtitle`: o `kind` sozinho trataria a emergência duplicada como a da casa.
 */
export function ReservePicker({
  state,
  value,
  onChange,
  label,
  showBalance = false,
  lockedHint,
}: ReservePickerProps) {
  const [open, setOpen] = useState(false);
  const locked = lockedHint !== undefined;
  const options = listReserves(state);
  const nameOf = (r: Reserve) => (actsAsEmergency(state, r) ? EMERGENCY_NAME : r.name);
  const balanceOf = (r: Reserve) => reserveBalance(state, r.id);

  return (
    <div>
      <h3 class={`${LABEL} mb-2`} id="reserve-picker-label">
        {label}
      </h3>
      <button
        type="button"
        disabled={locked || options.length < 2}
        aria-expanded={locked ? undefined : open}
        aria-labelledby="reserve-picker-label reserve-picker-value"
        onClick={() => setOpen(!open)}
        class="hf-press flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-3 text-left disabled:pointer-events-none"
      >
        <ReserveTile reserve={value} isEmergency={actsAsEmergency(state, value)} />
        <span id="reserve-picker-value" class="min-w-0 flex-1 truncate text-[15px] font-medium">
          {nameOf(value)}
        </span>
        {showBalance && (
          <span class="hf-num text-sm font-medium text-muted">{brl(balanceOf(value))}</span>
        )}
        {!locked && options.length > 1 && (
          <Icon name={open ? "caret-up" : "caret-down"} size={16} class="text-muted" />
        )}
      </button>
      {locked && <p class="mt-1.5 text-xs text-muted">{lockedHint}</p>}
      {open && !locked && (
        <ul class="hf-disclose mt-2 flex flex-col gap-1 rounded-2xl bg-surface-2 p-1.5">
          {options.map((r) => {
            const selected = r.id === value.id;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(r);
                    setOpen(false);
                  }}
                  class={`hf-press flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left ${
                    selected ? "bg-accent-900" : ""
                  }`}
                >
                  <ReserveTile reserve={r} isEmergency={actsAsEmergency(state, r)} />
                  <span class="min-w-0 flex-1 truncate text-[15px] font-medium">{nameOf(r)}</span>
                  <span class="hf-num text-sm text-muted">{brl(balanceOf(r))}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
