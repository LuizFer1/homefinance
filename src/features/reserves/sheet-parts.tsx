import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { AppState } from "../../domain/model/app-state";
import type { Reserve } from "../../domain/model/reserve";
import { actsAsEmergency, listReserves, reserveBalance } from "../../domain/reserves/balances";
import { Icon } from "../icons/icon";
import { LABEL } from "../ui/field";
import { brl } from "../ui/money";
import { IconTile } from "../ui/tile";
import { AccentIconBox } from "./accent-icon-box";
import { reserveLabel } from "./format";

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
        <span class="min-w-0 flex-1 line-clamp-2 break-words text-[15px] font-medium">
          {reserveLabel(reserve, isEmergency)}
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
  const nameOf = (r: Reserve) => reserveLabel(r, actsAsEmergency(state, r));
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
        <span
          id="reserve-picker-value"
          class="min-w-0 flex-1 line-clamp-2 break-words text-[15px] font-medium"
        >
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
                  <span class="min-w-0 flex-1 line-clamp-2 break-words text-[15px] font-medium">
                    {nameOf(r)}
                  </span>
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
