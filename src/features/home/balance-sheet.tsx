import type { BalanceBreakdown } from "../../domain/reserves/balances";
import { Button } from "../ui/button";
import { SheetFooter, SheetHeader } from "../ui/modal";
import { brl, signedBRL } from "../ui/money";

export interface BalanceSheetProps {
  parts: BalanceBreakdown;
  /** O rótulo do valor no Início: "Podemos gastar" ou "Disponível". */
  totalLabel: string;
  /** Sem ele o rodapé não aparece. Quem monta o sheet fecha este antes de abrir o do ajuste. */
  onAdjust?: () => void;
  onClose: () => void;
}

function Part({ label, value }: { label: string; value: string }) {
  return (
    <div class="flex min-h-[52px] items-center justify-between gap-3 py-2.5">
      <dt class="min-w-0 text-[15px] text-pretty">{label}</dt>
      <dd class="hf-num shrink-0 text-[15px] font-semibold">{value}</dd>
    </div>
  );
}

/** "De onde vem este valor": as parcelas do disponível, com sinal, e o total que elas dão. */
export function BalanceSheet({ parts, totalLabel, onAdjust, onClose }: BalanceSheetProps) {
  return (
    <>
      <SheetHeader title="De onde vem este valor" onClose={onClose} />
      <dl class="mt-3 divide-y divide-divider">
        <Part label="Tudo que entrou" value={brl(parts.incomeMinor)} />
        <Part label="Tudo que saiu, cartão incluído" value={signedBRL(-parts.expenseMinor)} />
        <Part label="Guardado nas reservas" value={signedBRL(-parts.savedMinor)} />
        {parts.adjustmentsMinor !== 0 && (
          <Part label="Ajustes de saldo" value={signedBRL(parts.adjustmentsMinor, "always")} />
        )}
        <div class="flex min-h-[52px] items-center justify-between gap-3 py-2.5 font-bold">
          <dt class="min-w-0">{totalLabel}</dt>
          <dd data-testid="breakdown-total" class="hf-num shrink-0 text-lg">
            {signedBRL(parts.availableMinor)}
          </dd>
        </div>
      </dl>
      <p class="mt-2 text-[13px] text-muted text-pretty">
        Compras no cartão saem na hora. Contas com data futura só saem no dia.
      </p>
      {onAdjust !== undefined && (
        <SheetFooter>
          <Button
            variant="secondary"
            icon="pencil-simple"
            iconSide="left"
            class="w-full"
            onClick={onAdjust}
          >
            Ajustar saldo
          </Button>
        </SheetFooter>
      )}
    </>
  );
}
