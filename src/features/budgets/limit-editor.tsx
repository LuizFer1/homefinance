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
/** Sem tecla nova por este tempo o valor conta como digitado. */
const SETTLE_MS = 700;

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
  /** Limpa o erro global: o motivo já está no campo, e a faixa do topo o repetiria. */
  onDismissGlobalError?: () => void;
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
  onDismissGlobalError,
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
  // 5.000,00 passa por 50,00 e 500,00 enquanto se digita: comparar a cada tecla acusaria erro no
  // meio do caminho. Só a pausa decide.
  const [settled, setSettled] = useState(digits);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(digits), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [digits]);
  // Nas últimas linhas o editor abre atrás da barra de abas, e de novo quando o teclado sobe ou
  // quando o texto do erro o faz crescer.
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, [keyboardOpen, problem]);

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
      // Fechado antes da resposta, o motivo fica na faixa do topo, e o foco com quem o tem.
      if (box.current === null) return;
      fail(`Não foi salvo. ${humanError(cause, "Tente de novo.")}`);
      onDismissGlobalError?.();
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
      // Com limite vigente sobra embaixo a altura do aviso e a de uma linha a
      // mais na frase: ele surge à vista, sem rolar a página.
      class={`hf-disclose scroll-mt-4 pt-3 text-center ${
        currentMinor === null
          ? "scroll-mb-[calc(6rem+env(safe-area-inset-bottom))]"
          : "scroll-mb-[calc(11rem+env(safe-area-inset-bottom))]"
      }`}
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
      {/* 5000 digitado onde havia R$ 500,00 vira R$ 50,00: avisa, sem bloquear. Fica
          abaixo dos botões para nada sair do lugar quando ele surge. Com valores
          ocultos não: "dez vezes" entregaria a ordem de grandeza do limite. */}
      {currentMinor !== null && !hideValues.value && settled === digits && (
        <div class="text-left">
          <TenfoldNotice previousMinor={currentMinor} nextMinor={limitMinor} />
        </div>
      )}
    </form>
  );
}
