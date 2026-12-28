import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import { Button, InSheetFooter, SECONDARY } from "./button";
import { pushSheet } from "./sheet-stack";

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ComponentChildren;
}

/** Quanto o sheet precisa descer pelo grabber para fechar ao soltar. */
export const DRAG_CLOSE_PX = 96;

/**
 * Bottom sheet sobre `<dialog>` nativo, e não uma div com overlay.
 *
 * O elemento nativo entrega foco preso, Esc para fechar, `inert` no resto da
 * página e o backdrop — sem uma linha de JavaScript e sem dependência. Por cima
 * dele o handoff pede só duas coisas: o grabber e arrastar por ele para fechar.
 *
 * O arraste mora **só no grabber**, não no sheet inteiro: o conteúdo rola, e um
 * gesto vertical no corpo teria que adivinhar se o dedo queria rolar ou fechar.
 */
export function Modal({ open, title, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;

  // Para o voltar do sistema. De layout: um gesto logo depois do toque já tem de achar o sheet.
  useLayoutEffect(() => {
    if (open) return pushSheet(() => latestClose.current());
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;

    // `showModal` lança se já estiver aberto, e `close` num diálogo fechado é
    // no-op mas dispara efeito redundante. Checar `open` evita os dois.
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) setDrag(0);
  }, [open]);

  function onDown(event: PointerEvent) {
    start.current = event.clientY;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  function onMove(event: PointerEvent) {
    if (start.current === null) return;
    // Só para baixo: puxar para cima não tem para onde ir.
    setDrag(Math.max(0, event.clientY - start.current));
  }

  function onUp() {
    if (start.current === null) return;
    start.current = null;
    if (drag > DRAG_CLOSE_PX) onClose();
    else setDrag(0);
  }

  return (
    // O equivalente de teclado do clique no backdrop é o Esc, que o <dialog>
    // nativo já trata e que chega aqui pelo evento `close`.
    // biome-ignore lint/a11y/useKeyWithClickEvents: ver comentário acima
    <dialog
      ref={ref}
      aria-label={title}
      // Foco inicial no próprio diálogo, e não no primeiro botão: sem isto o
      // `showModal` focava a lixeira da edição e ela abria com anel de foco,
      // a um Enter de distância de começar a excluir.
      autofocus
      // O `close` nativo dispara com Esc, e é por ele que o estado externo
      // acompanha o fechamento. Sem isto, fechar com Esc deixaria `open`
      // verdadeiro e o modal não reabriria.
      onClose={onClose}
      onClick={(event) => {
        // Clique no backdrop: o alvo é o próprio dialog só quando o clique caiu
        // fora do conteúdo, porque o conteúdo é um filho.
        if (event.target === ref.current) onClose();
      }}
      // O sheet é filho da tela no DOM: sem parar aqui, deslizar sobre ele arrastaria a tela de
      // trás e trocaria de aba com o sheet aberto. Os gestos de dentro já receberam o evento.
      onPointerDown={(event) => event.stopPropagation()}
      data-dragging={start.current !== null ? "true" : undefined}
      style={{ "--hf-drag": `${drag}px` }}
      class="hf-sheet m-0 mt-auto w-full max-w-none bg-transparent p-0 text-fg
        sm:mx-auto sm:max-w-md"
    >
      <div
        // Quem rola é este contêiner: as fases de um sheet o acham por aqui para abrir no topo.
        data-sheet-body=""
        class="max-h-[92dvh] overflow-y-auto rounded-t-[28px] bg-surface px-5
          shadow-[inset_0_0_0_1px_var(--color-divider),var(--hf-shadow)]"
      >
        <div
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          class="sticky top-0 z-10 -mx-5 flex cursor-grab touch-none justify-center bg-surface
            pt-2 pb-1"
        >
          <span class="h-[5px] w-10 rounded-full bg-surface-3" />
        </div>
        {children}
        {/* Espaçador, e não `pb` no container: o sticky do rodapé só anda dentro da caixa de
            conteúdo do pai, então o padding o deixaria 24px acima da base. */}
        <div aria-hidden="true" class="h-[max(1.5rem,env(safe-area-inset-bottom))]" />
      </div>
    </dialog>
  );
}

export interface SheetHeaderProps {
  title: string;
  onClose: () => void;
  /** Ações antes do fechar (a lixeira da edição). */
  actions?: ComponentChildren;
  /** Nome da etapa sob o título ("Nome e tipo"), como nas pranchas dos assistentes. */
  subtitle?: string;
}

/** Cabeçalho do sheet: título 20/700 e fechar circular de 44px. */
export function SheetHeader({ title, onClose, actions, subtitle }: SheetHeaderProps) {
  return (
    <div class={`flex gap-2.5 pt-2 ${subtitle === undefined ? "items-center" : "items-start"}`}>
      <div class={`min-w-0 flex-1 ${subtitle === undefined ? "" : "pt-1.5"}`}>
        <h2 class="line-clamp-2 text-xl break-words font-bold tracking-[-0.01em]">{title}</h2>
        {subtitle !== undefined && <p class="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {/* `mr-2`: a lixeira da edição fica longe do "Fechar", onde um dedo apressado a alcançaria. */}
      {actions !== undefined && <div class="mr-2 flex shrink-0">{actions}</div>}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar"
        class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface-2
          text-fg"
      >
        <Icon name="x" size={20} />
      </button>
    </div>
  );
}

/**
 * Rodapé fixo do sheet em etapas: Voltar e a ação principal.
 *
 * Gruda na base do sheet que rola (`sticky bottom-0`), com margem negativa que sobrepõe o espaçador final do sheet, com o mesmo fundo e uma
 * linha `divider` em cima, para o conteúdo passar por baixo sem vazar.
 */
export function SheetFooter({ children }: { children: ComponentChildren }) {
  return (
    <div
      class="sticky bottom-0 z-10 -mx-5 mt-4 -mb-[max(1.5rem,env(safe-area-inset-bottom))] flex gap-2.5
        border-t border-divider bg-surface px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <InSheetFooter.Provider value={true}>{children}</InSheetFooter.Provider>
    </div>
  );
}

/**
 * "Voltar" do rodape. Na ultima etapa (`compact`) vira so a seta, com o mesmo nome acessivel:
 * o espaco da linha e do primario, que ali nomeia a acao e nao pode cortar.
 */
export function FooterBack({
  onClick,
  compact = false,
  label = "Voltar",
}: {
  onClick: () => void;
  compact?: boolean;
  label?: string;
}) {
  if (!compact) {
    return (
      <Button variant="secondary" onClick={onClick}>
        {label}
      </Button>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      class={`${SECONDARY} w-[52px] shrink-0 px-0`}
    >
      <Icon name="caret-left" size={20} />
    </button>
  );
}
