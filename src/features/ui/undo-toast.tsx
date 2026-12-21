import { useEffect } from "preact/hooks";

/** Tempo para ler e reagir; depois disso, corrige-se tocando no lançamento. */
export const UNDO_MS = 6_000;

export interface UndoToastProps {
  text: string;
  /** Sem ele o aviso só informa (parcelas e repetição não se desfazem num toque). */
  onUndo?: () => void;
  onExpire: () => void;
}

/**
 * Confirmação do que acabou de ser gravado, com "Desfazer". Quem monta dá uma `key`
 * por gravação: sem ela, o segundo gasto seguido herdaria o relógio do primeiro.
 */
export function UndoToast({ text, onUndo, onExpire }: UndoToastProps) {
  useEffect(() => {
    const timer = setTimeout(onExpire, UNDO_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      class="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-fg py-1 pr-2 pl-4
        text-sm text-bg shadow-[var(--hf-shadow)]"
    >
      <span class="min-w-0 truncate">{text}</span>
      {onUndo !== undefined && (
        <button
          type="button"
          onClick={onUndo}
          class="hf-press min-h-11 shrink-0 rounded-full px-3 font-semibold"
        >
          Desfazer
        </button>
      )}
    </div>
  );
}
