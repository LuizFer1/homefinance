import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../icons/icon";

/** Quanto o dedo fica no botão antes de a exclusão disparar. Exportado para o teste. */
export const HOLD_MS = 2000;

/** Quanto tempo o aviso "Segure para excluir" fica na tela depois de um toque curto. */
export const HINT_MS = 2500;

/**
 * Toque captura o ponteiro no alvo por padrão, e com captura o `pointerleave`
 * nunca dispara: arrastar o dedo para fora deixaria de cancelar — justamente o
 * único jeito de desistir depois de ter começado a segurar.
 *
 * O encadeamento opcional é por causa do `happy-dom`, que não implementa a API.
 */
function releaseCapture(target: HTMLElement, pointerId: number) {
  if (target.hasPointerCapture?.(pointerId)) target.releasePointerCapture(pointerId);
}

/** O clique chega logo depois do `pointerup`; no toque, numa tarefa à parte. */
const RELEASE_CLICK_MS = 100;

/**
 * O sheet fecha com o dedo ainda na tela, e o toque termina no que estava embaixo da lixeira: no
 * Início abria "De onde vem este valor"; no Extrato, a edição de outro lançamento. Engole só esse
 * clique, e o `mousedown` que vem antes dele e poria o foco (e o teclado) na busca.
 *
 * Só arma no `pointerup`: armado desde já, um `pointerup` que nunca chegasse deixaria o app
 * inteiro sem responder a toque.
 */
function swallowRelease() {
  const disarm = () => {
    window.removeEventListener("mousedown", swallow, true);
    window.removeEventListener("click", swallow, true);
  };
  function swallow(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (event.type === "click") disarm();
  }
  const end = (event: Event) => {
    for (const type of ["pointerup", "pointercancel", "pointerdown"]) {
      window.removeEventListener(type, end, true);
    }
    if (event.type !== "pointerup") return;
    window.addEventListener("mousedown", swallow, true);
    window.addEventListener("click", swallow, true);
    window.setTimeout(disarm, RELEASE_CLICK_MS);
  };
  for (const type of ["pointerup", "pointercancel", "pointerdown"]) {
    window.addEventListener(type, end, true);
  }
}

export interface HoldToDeleteProps {
  /** "Excluir Mercado" — a instrução de segurar é anexada ao nome acessível. */
  label: string;
  onConfirm: () => void;
}

/**
 * Lixeira 44×44 que exclui só depois de segurar.
 *
 * Excluir é a única ação sem desfazer do app: não há tela para restaurar uma
 * linha apagada, e o sync propaga o `deletedAt` para o outro aparelho. O redesign tirou a lixeira de cada linha e a trouxe para
 * o sheet de edição, mas manteve o segurar — um toque só, ao lado do "Fechar",
 * seria o mesmo escorregão permanente de antes, em outro lugar.
 *
 * O preenchimento que sobe é a leitura de quanto falta, e é o que permite
 * desistir no meio. Por isso ele tem recorte próprio no bloco de movimento
 * reduzido do `app.css`.
 *
 * A regra por risco, para as três confirmações do app não parecerem acaso: apagar um registro
 * (uma linha, desfazível só refazendo) pede segurar 2 s, aqui; desconectar o hub (reversível:
 * basta parear de novo) pede confirmação em linha, Cancelar/Desconectar; apagar tudo do
 * aparelho (sem volta) pede digitar APAGAR.
 *
 * Um toque curto não faz nada, e só o `title` e o nome acessível diziam "segure": quem usa
 * o dedo não vê nenhum dos dois e achava o botão quebrado. Soltar antes da hora mostra, ao
 * lado, o aviso "Segure para excluir". Arrastar o dedo para fora é desistir de propósito e
 * não mostra nada.
 */
export function HoldToDelete({ label, onConfirm }: HoldToDeleteProps) {
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const timer = useRef<number | null>(null);
  const hintTimer = useRef<number | null>(null);

  function cancel(early = false) {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
      if (early) showHint();
    }
    setHolding(false);
  }

  function showHint() {
    setHint(true);
    if (hintTimer.current !== null) clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => {
      hintTimer.current = null;
      setHint(false);
    }, HINT_MS);
  }

  function start(byPointer: boolean) {
    // O teclado repete `keydown` enquanto a tecla desce; sem a guarda, cada
    // repetição reiniciaria o cronômetro e segurar nunca chegaria ao fim.
    if (timer.current !== null) return;
    setHolding(true);
    setHint(false);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      if (byPointer) swallowRelease();
      onConfirm();
    }, HOLD_MS);
  }

  // Confirmar desmonta o sheet. Sem a limpeza, um hold interrompido por outro
  // motivo deixaria um timer vivo mirando um componente morto.
  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      if (hintTimer.current !== null) clearTimeout(hintTimer.current);
    };
  }, []);

  return (
    <span class="relative shrink-0">
      <button
        type="button"
        // A instrução entra no nome acessível porque ela **é** a interação: um
        // botão que só diz "Excluir" e não responde ao clique lê como quebrado.
        aria-label={`${label} (segure para confirmar)`}
        title="Segure para excluir"
        data-holding={holding ? "true" : undefined}
        onPointerDown={(event) => {
          releaseCapture(event.currentTarget, event.pointerId);
          start(true);
        }}
        onPointerUp={() => cancel(true)}
        onPointerLeave={() => cancel()}
        onPointerCancel={() => cancel()}
        onBlur={() => cancel()}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          // Sem isto o Espaço rola a página enquanto o usuário segura o botão.
          event.preventDefault();
          start(false);
        }}
        onKeyUp={() => cancel(true)}
        class="hf-hold hf-press grid size-11 shrink-0 select-none place-items-center rounded-lg
        bg-danger/[0.12] text-danger-fg shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--color-danger)_35%,transparent)]"
      >
        {/* `relative` para o ícone pintar acima do preenchimento, e não sob ele. */}
        <Icon name="trash" size={18} class="relative" />
      </button>
      {hint && (
        // Ao lado da lixeira, e não embaixo: embaixo ele cobria as setas de etapa do Progress, que
        // moram na linha seguinte do cabeçalho, enquanto o aviso aparecia.
        <span
          role="status"
          class="absolute top-1/2 right-full z-20 mr-2 -translate-y-1/2 rounded-lg bg-surface-3 px-2.5
          py-1.5 text-xs font-medium whitespace-nowrap text-fg shadow-lg"
        >
          Segure para excluir
        </span>
      )}
    </span>
  );
}
