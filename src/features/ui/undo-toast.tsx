import { useEffect, useRef, useState } from "preact/hooks";

/** Tempo para ler e reagir; depois disso, corrige-se tocando no lançamento. */
export const UNDO_MS = 6_000;

/**
 * Teto da saída (a transição de `.hf-toast` leva 160 ms). O `transitionend` não chega numa
 * aba em segundo plano, e sem o teto o aviso ficaria preso no DOM, invisível.
 */
export const LEAVE_MS = 240;

export interface UndoToastProps {
  text: string;
  /** Sem ele o aviso só informa (parcelas e repetição não se desfazem num toque). */
  onUndo?: () => void;
  /** Começou a sair, no prazo ou no toque: quem cedeu espaço ao aviso já pode voltar. */
  onLeave: () => void;
  /** Terminou de sair: pode desmontar. */
  onGone: () => void;
}

/**
 * Confirmação do que acabou de ser gravado, com "Desfazer". Quem monta dá uma `key`
 * por gravação: sem ela, o segundo gasto seguido herdaria o relógio do primeiro.
 */
export function UndoToast({ text, onUndo, onLeave, onGone }: UndoToastProps) {
  const [leaving, setLeaving] = useState(false);
  // Ref, e não só o estado: dois toques no mesmo quadro leriam `leaving` ainda falso e
  // desfariam duas vezes.
  const left = useRef(false);

  function leave() {
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    onLeave();
  }

  useEffect(() => {
    const timer = setTimeout(leave, UNDO_MS);
    return () => {
      clearTimeout(timer);
      // Um sheet que abre desmonta o aviso, e isso o encerra: sem avisar daqui, ele voltaria
      // ao fechar o sheet com o texto de antes, oferecendo desfazer uma linha que o sheet
      // pode ter acabado de editar (StaleRowsError) ou que já foi desfeita.
      onGone();
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onGone, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    // Sem `role` aqui: quem anuncia é a região que já estava montada antes do aviso (ver
    // app.tsx). Uma região que nasce junto com o texto não é lida pela maioria dos leitores.
    <div
      data-leaving={leaving ? "true" : undefined}
      onTransitionEnd={(event) => {
        // O `transitionend` do botão (`hf-press`) borbulha até aqui.
        if (leaving && event.target === event.currentTarget) onGone();
      }}
      class="hf-toast pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-2xl
        bg-fg py-1 pr-2 pl-4 text-sm text-bg shadow-[var(--hf-shadow)]"
    >
      <span class="min-w-0 truncate">{text}</span>
      {onUndo !== undefined && (
        <button
          type="button"
          onClick={() => {
            if (left.current) return;
            leave();
            onUndo();
          }}
          class="hf-press min-h-11 shrink-0 rounded-full px-3 font-semibold"
        >
          Desfazer
        </button>
      )}
    </div>
  );
}
