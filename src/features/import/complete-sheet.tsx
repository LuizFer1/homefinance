import { useState } from "preact/hooks";
import { inferYear, type ParsedEntry, type SkippedLine } from "../../domain/import/parse";
import type { TransactionKind } from "../../domain/model/transaction";
import { digitsOf, maskDigits, minorOf } from "../../domain/money/mask";
import { Button } from "../ui/button";
import { Calendar, chipDate } from "../ui/date-field";
import { HINT, LABEL } from "../ui/field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { signedBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { StepCarets } from "../ui/step-carets";
import { SummaryChip } from "../ui/summary-chip";
import { useSwipeNav } from "../ui/use-swipe-nav";

const STEPS = ["Valor e tipo", "Data e descrição", "Prévia"] as const;
type StepName = (typeof STEPS)[number];

const KIND_OPTIONS = [
  { value: "expense", label: "Despesa", tone: "expense" },
  { value: "income", label: "Receita", tone: "income" },
] as const;

/** "22/11 TRF CC ???": a data impressa e o resto, para sugerir os campos do passo 2. */
const PRINTED_DATE = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}|\d{2}))?(?!\d)\s*/;

/** Data lida no começo da linha, se for uma data de verdade; senão `null`. */
export function printedDate(text: string, referenceMonth: string): string | null {
  const match = PRINTED_DATE.exec(text);
  if (match === null) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year = match[3] === undefined ? inferYear(month, referenceMonth) : Number(match[3]);
  if (year < 100) year += 2000;
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  // Dia que o mês não tem (31/02) não é data: o calendário não tem onde mostrá-lo.
  return new Date(`${date}T00:00:00Z`).getUTCDate() === day ? date : null;
}

/** O texto da linha sem a data do começo: é o que o leitor não soube interpretar. */
export function printedRest(text: string): string {
  return text.replace(PRINTED_DATE, "").trim();
}

export interface CompleteSheetProps {
  line: SkippedLine;
  referenceMonth: string;
  /** 'YYYY-MM-DD', injetado. */
  today: string;
  /** Devolve a entrada como o parser a teria lido; nada é gravado aqui. */
  onDone: (entry: ParsedEntry) => void;
  onCancel: () => void;
}

/**
 * Completar uma linha "Não entendi", em três etapas: valor e tipo, data e
 * descrição, e a prévia.
 *
 * O `rawDescription` da entrada é o **texto original da linha** (sem a data), e
 * não o que a pessoa digitou na descrição: é dele que sai o id determinístico
 * (`importSeeds`), e se a descrição editada entrasse no id, reimportar o mesmo
 * PDF e completar a linha com outras palavras criaria um lançamento novo. O
 * texto original só vive na memória deste sheet; nada dele é gravado.
 */
export function CompleteSheet({
  line,
  referenceMonth,
  today,
  onDone,
  onCancel,
}: CompleteSheetProps) {
  const rest = printedRest(line.text);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [digits, setDigits] = useState("");
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [date, setDate] = useState(() => printedDate(line.text, referenceMonth) ?? today);
  const [description, setDescription] = useState(rest);

  const amountMinor = minorOf(digits);
  const valueOk = amountMinor > 0;
  const detailsOk = description.trim() !== "";
  const maxReachable = !valueOk ? 0 : !detailsOk ? 1 : 2;
  const current = Math.min(step, maxReachable);

  function goTo(index: number) {
    const next = Math.max(0, Math.min(index, maxReachable));
    setDir(next < current ? "back" : "next");
    setStep(next);
  }

  const swipe = useSwipeNav<StepName>({
    screens: STEPS,
    screen: STEPS[current] ?? STEPS[0],
    enabled: true,
    onChange: (label) => goTo(STEPS.indexOf(label)),
  });
  // O arraste do app inteiro mora no <main>: sem parar a propagação, arrastar o
  // sheet trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  function finish() {
    if (!valueOk || !detailsOk) return;
    const clean = description.trim().replace(/\s+/g, " ");
    onDone({
      date,
      description: clean,
      rawDescription: rest === "" ? clean : rest,
      amountMinor,
      kind,
      installment: null,
      selected: true,
      note: null,
    });
  }

  const income = kind === "income";

  return (
    <div class="flex flex-col">
      <SheetHeader title="Completar linha" subtitle={STEPS[current]} onClose={onCancel} />
      <div class="mt-4">
        <Progress
          steps={STEPS}
          current={current}
          maxReachable={maxReachable}
          onGo={goTo}
          aside={<StepCarets current={current} maxReachable={maxReachable} onGo={goTo} />}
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
        <div key={current} data-dir={dir} class="hf-step mt-5 space-y-5">
          <p class="break-words rounded-2xl bg-surface-2 px-3.5 py-3 font-mono text-[13px] text-muted">
            {line.text}
          </p>

          {current === 0 && (
            <>
              <div>
                <label for="complete-amount" class={LABEL}>
                  Valor
                </label>
                <div
                  class="mt-2 flex min-h-[52px] items-center gap-2 rounded-2xl bg-surface-2 px-4 text-base
                    font-medium shadow-[inset_0_0_0_1px_var(--color-divider)] transition-shadow
                    duration-150 focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]"
                >
                  <span class="text-muted">R$</span>
                  <input
                    id="complete-amount"
                    type="text"
                    inputMode="numeric"
                    autocomplete="off"
                    placeholder="0,00"
                    value={maskDigits(digits)}
                    onInput={(event) => setDigits(digitsOf(event.currentTarget))}
                    class="hf-num min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
                  />
                </div>
              </div>
              <Segmented
                name="complete-kind"
                legend="Tipo"
                variant="pill"
                options={KIND_OPTIONS}
                value={kind}
                onChange={setKind}
              />
            </>
          )}

          {current === 1 && (
            <>
              <div>
                <label for="complete-description" class={LABEL}>
                  Descrição
                </label>
                <input
                  id="complete-description"
                  type="text"
                  autocomplete="off"
                  value={description}
                  onInput={(event) => setDescription(event.currentTarget.value)}
                  class="mt-2 min-h-[52px] w-full rounded-2xl bg-surface-2 px-4 text-base font-medium
                    shadow-[inset_0_0_0_1px_var(--color-divider)] outline-none
                    focus:shadow-[inset_0_0_0_2px_var(--color-accent)]"
                />
              </div>
              <div>
                <p class={LABEL}>Data</p>
                <p class="mt-2 text-base font-medium">{chipDate(date, today)}</p>
                <div class="mt-2">
                  <Calendar value={date} today={today} onChange={setDate} onDismiss={() => {}} />
                </div>
              </div>
            </>
          )}

          {current === 2 && (
            <div>
              <SummaryChip
                title={description.trim()}
                context={chipDate(date, today)}
                trailing={
                  <span class={income ? "text-income-fg" : ""}>
                    {signedBRL(income ? amountMinor : -amountMinor, "always")}
                  </span>
                }
              />
              <p class={HINT}>
                Entra na importação como {income ? "receita" : "despesa"}, marcada. Reimportar o
                mesmo PDF e completar a mesma linha com os mesmos dados não duplica.
              </p>
            </div>
          )}
        </div>
      </div>

      <SheetFooter>
        {current === 0 ? (
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        ) : (
          <FooterBack compact={current === 2} onClick={() => goTo(current - 1)} />
        )}
        {current < 2 ? (
          <Button
            key="avancar"
            icon="arrow-right"
            class="flex-1"
            disabled={current >= maxReachable}
            onClick={() => goTo(current + 1)}
          >
            Continuar
          </Button>
        ) : (
          <Button key="incluir" icon="check" iconSide="left" class="flex-1" onClick={finish}>
            Incluir na importação
          </Button>
        )}
      </SheetFooter>
    </div>
  );
}
