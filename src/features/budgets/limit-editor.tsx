import { useEffect, useRef, useState } from "preact/hooks";
import { minorOf } from "../../domain/money/mask";
import { monthLabelLong } from "../../domain/projections/periods";
import { hideValues } from "../privacy/privacy";
import { AmountField } from "../ui/amount-field";
import { Button } from "../ui/button";
import { HINT, LABEL } from "../ui/field";
import { focusField } from "../ui/form-field";
import { humanError } from "../ui/human-error";
import { brl } from "../ui/money";
import { TenfoldNotice } from "../ui/tenfold-notice";
import { useKeyboardOpen } from "../ui/use-keyboard-open";

const FIELD_ID = "budget-limit";

export interface LimitEditorProps {
  /** Nome da categoria, para o leitor de tela saber de quem é o valor. */
  name: string;
  /** Limite vigente; `null` = a categoria ainda não tem. */
  currentMinor: number | null;
  /** Gasto da categoria no mês mostrado na página. */
  spentMinor: number;
  month: string;
  /** Rejeitar mantém o editor aberto, com o motivo. */
  onSave: (limitMinor: number) => Promise<void>;
  onRemove: () => Promise<void>;
  onClose: () => void;
}

/** "R$ 1.089,34 gastos em dezembro, 76% desse limite." */
function spentText(spentMinor: number, limitMinor: number, month: string): string {
  const name = monthLabelLong(month).split(" ")[0] ?? "";
  if (spentMinor === 0) return `Nada gasto em ${name}.`;
  const spent = `${brl(spentMinor)} gastos em ${name}`;
  // Oculto, a porcentagem do valor recém-digitado entregaria o gasto.
  if (limitMinor === 0 || hideValues.value) return `${spent}.`;
  return `${spent}, ${Math.floor((spentMinor / limitMinor) * 100)}% desse limite.`;
}

/**
 * O limite editado na própria linha da categoria: valor, o gasto do mês contra ele e salvar.
 * Remover é um toque, e não segurar: redefinir custa outro toque.
 */
export function LimitEditor({
  name,
  currentMinor,
  spentMinor,
  month,
  onSave,
  onRemove,
  onClose,
}: LimitEditorProps) {
  // Com "Ocultar valores" o campo nasce vazio: preenchido, ele mostraria o limite escondido.
  const [digits, setDigits] = useState(
    currentMinor === null || hideValues.value ? "" : String(currentMinor),
  );
  const [problem, setProblem] = useState<string | null>(null);
  // Ref, e não `disabled`: é isto que ignora o segundo toque durante a gravação.
  const busy = useRef(false);
  const box = useRef<HTMLFormElement>(null);
  const keyboardOpen = useKeyboardOpen();
  const limitMinor = minorOf(digits);

  useEffect(() => {
    box.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);
  // Nas últimas linhas o editor abre atrás da barra de abas, e de novo quando o teclado sobe.
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, [keyboardOpen]);

  function fail(message: string) {
    setProblem(message);
    focusField(FIELD_ID);
  }

  async function run(work: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    try {
      await work();
    } catch (cause) {
      fail(`Não foi salvo. ${humanError(cause)}`);
    } finally {
      busy.current = false;
    }
  }

  return (
    <form
      ref={box}
      aria-label={`Limite de ${name}`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (limitMinor <= 0) fail("Informe o limite do mês.");
        else void run(() => onSave(limitMinor));
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
      class="hf-disclose scroll-mt-4 scroll-mb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 text-center"
    >
      <p aria-hidden="true" class={LABEL}>
        Limite por mês
      </p>
      <AmountField
        id={FIELD_ID}
        label="Limite por mês"
        digits={digits}
        onDigits={(next) => {
          setDigits(next);
          setProblem(null);
        }}
        describedBy="budget-limit-spent"
        error={problem}
      />
      <p id="budget-limit-spent" class={HINT}>
        {spentText(spentMinor, limitMinor, month)}
      </p>
      {/* 5000 digitado onde havia R$ 500,00 vira R$ 50,00: avisa, sem bloquear. */}
      {currentMinor !== null && (
        <div class="text-left">
          <TenfoldNotice previousMinor={currentMinor} nextMinor={limitMinor} />
        </div>
      )}
      <Button type="submit" icon="check" iconSide="left" class="mt-3 w-full">
        Salvar limite
      </Button>
      {currentMinor !== null && (
        <button
          type="button"
          onClick={() => void run(onRemove)}
          class="hf-press mt-1 min-h-11 rounded-full px-4 text-sm font-semibold text-danger-fg"
        >
          Remover limite
        </button>
      )}
    </form>
  );
}
