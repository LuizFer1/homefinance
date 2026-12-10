import { useState } from "preact/hooks";
import type { Invoice } from "../../domain/cards/invoice";
import type { PaymentMethod } from "../../domain/model/payment-method";
import { MAX_MINOR, minorOf } from "../../domain/money/mask";
import { monthLabelLong, shortDate } from "../../domain/projections/periods";
import { describeError } from "../session/session";
import { AmountField } from "../ui/amount-field";
import { Button } from "../ui/button";
import { DateChips } from "../ui/date-field";
import { FIELD_ERROR, HINT } from "../ui/field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { brl } from "../ui/money";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { useFieldFocus } from "../ui/use-field-focus";
import { useSwipeNav } from "../ui/use-swipe-nav";
import type { InvoicePaymentInput } from "./store";

const STEPS = ["Valor", "Data", "Prévia"] as const;

export interface PaySheetProps {
  card: PaymentMethod;
  invoice: Invoice;
  today: string;
  /** Grava o pagamento; rejeita se nada foi gravado (o sheet fica aberto, com o erro). */
  onSubmit: (input: InvoicePaymentInput) => Promise<void>;
  onClose: () => void;
}

/** "novembro": o mês em que a fatura fecha, sem o ano. */
function monthName(month: string): string {
  return monthLabelLong(month).split(" de ")[0] ?? "";
}

/**
 * Registrar o pagamento de uma fatura, em três etapas: valor (o total calculado
 * já vem preenchido), data (até hoje) e a prévia do que será gravado.
 *
 * Pagar não é despesa: cada compra já foi despesa no dia dela. Por isso a prévia
 * diz só "paga", e um valor diferente do total mostra a diferença com a nota de
 * que o app soma apenas o que foi lançado.
 */
export function PaySheet({ card, invoice, today, onSubmit, onClose }: PaySheetProps) {
  const [digits, setDigits] = useState(String(Math.max(invoice.totalMinor, 0)));
  const [paidOn, setPaidOn] = useState(today);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [busy, setBusy] = useState(false);
  // Falha ao gravar: fica no pé. O erro do valor mora sob o campo.
  const [problem, setProblem] = useState<string | null>(null);
  // Tocou "Continuar" sem valor: o erro acompanha o campo e some quando ele é corrigido.
  const [amountBlocked, setAmountBlocked] = useState(false);
  const requestFocus = useFieldFocus();

  const amount = minorOf(digits);
  const amountProblem =
    amount <= 0 ? "Informe o valor pago" : amount > MAX_MINOR ? "Valor grande demais" : null;
  const dateProblem = paidOn > today ? "O pagamento não pode ser no futuro" : null;
  const maxReachable = amountProblem !== null ? 0 : dateProblem !== null ? 1 : STEPS.length - 1;
  const isLast = step === STEPS.length - 1;
  const current = STEPS[step] ?? STEPS[0];

  function goTo(index: number) {
    const target = Math.max(0, Math.min(index, maxReachable));
    setProblem(null);
    // O botão não trava: o toque com o valor inválido marca o campo e leva o foco a ele.
    if (target < index && amountProblem !== null) {
      setAmountBlocked(true);
      requestFocus("pay-amount");
    }
    setDir(target < step ? "back" : "next");
    setStep(target);
  }

  const swipe = useSwipeNav({
    screens: STEPS,
    screen: current,
    enabled: true,
    onChange: (label) => goTo(STEPS.indexOf(label)),
  });
  // O arraste do app inteiro mora no <main>: sem parar a propagação, arrastar o
  // sheet trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  async function submit(event: Event) {
    event.preventDefault();
    if (busy || !isLast || amountProblem !== null || dateProblem !== null) return;
    setBusy(true);
    setProblem(null);
    try {
      await onSubmit({ amountMinor: amount, paidOn });
    } catch (cause) {
      setProblem(`Não foi possível registrar. ${describeError(cause)}`);
      setBusy(false);
    }
  }

  const diff = invoice.totalMinor - amount;

  return (
    <form onSubmit={(event) => void submit(event)} class="flex flex-col">
      {/* Título fixo: o nome da etapa mora só no aria-label do Progress (#179, TRV-5). */}
      <SheetHeader title="Pagar fatura" onClose={onClose} />

      <div class="mt-2.5">
        <Progress
          steps={STEPS}
          current={step}
          maxReachable={maxReachable}
          onGo={goTo}
          aside={<StepCarets current={step} maxReachable={maxReachable} onGo={goTo} />}
        />
      </div>

      <div
        class="touch-pan-y"
        onPointerDown={stop(swipe.onPointerDown)}
        onPointerMove={stop(swipe.onPointerMove)}
        onPointerUp={stop(swipe.onPointerUp)}
        onPointerCancel={stop(swipe.onPointerCancel)}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        <div key={step} data-dir={dir} class="hf-step mt-4">
          {step === 0 && (
            <>
              <AmountField
                id="pay-amount"
                digits={digits}
                onDigits={setDigits}
                describedBy="pay-total"
                error={amountBlocked ? amountProblem : null}
              />
              <p id="pay-total" class={`${HINT} text-center`}>
                Total calculado da fatura: {brl(invoice.totalMinor)}
              </p>
            </>
          )}

          {step === 1 && (
            <>
              <DateChips value={paidOn} today={today} onChange={setPaidOn} />
              {dateProblem !== null && <p class={FIELD_ERROR}>{dateProblem}</p>}
            </>
          )}

          {step === 2 && (
            <div class="rounded-[18px] bg-surface-2 px-4 py-3.5">
              <p data-testid="pay-preview" class="text-[15px] font-medium text-pretty">
                Fatura de {monthName(invoice.month)} do {card.name} · paga em{" "}
                {shortDate(paidOn, today)} · <span class="hf-num">{brl(amount)}</span>
              </p>
              {diff !== 0 && (
                <p class="mt-2 text-[13px] text-muted text-pretty">
                  <span class="hf-num">{brl(Math.abs(diff))}</span>{" "}
                  {diff > 0 ? "a menos" : "a mais"} que o total calculado. O app soma só o que foi
                  lançado.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {problem !== null && (
        <p role="alert" class="mt-4 text-sm text-danger-fg">
          {problem}
        </p>
      )}

      {/* `key` distintas: o clique em "Continuar" não pode virar o submit do botão final. */}
      <SheetFooter>
        {step === 0 ? (
          <Button key="voltar" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        ) : (
          <FooterBack key="voltar" compact={isLast} onClick={() => goTo(step - 1)} />
        )}
        {isLast ? (
          <Button key="pagar" type="submit" class="flex-1" disabled={busy}>
            Registrar pagamento
          </Button>
        ) : (
          <Button key="avancar" class="flex-1" onClick={() => goTo(step + 1)}>
            Continuar
          </Button>
        )}
      </SheetFooter>
    </form>
  );
}
