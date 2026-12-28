import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

/** Onde o foco pode pousar: títulos, e o saldo do Início, que não tem título visível. */
const LANDMARKS = "h1, h2, h3, [data-balance]";

/** Os marcos da tela, sem os títulos dos sheets, que também moram no `<main>`. */
function landmarks(main: HTMLElement): HTMLElement[] {
  return [...main.querySelectorAll<HTMLElement>(LANDMARKS)].filter(
    (el) => el.closest("dialog") === null,
  );
}

/**
 * Devolve o foco quando o elemento focado some da tela: a linha apagada, ou o botão que levou a
 * outra tela. Sem isto ele cai no `body`, e quem usa teclado ou leitor de tela recomeça do topo.
 *
 * Vai para o marco mais próximo **acima** do que sumiu; se todos sumiram (trocou de tela), para o
 * título da tela nova. Quem já moveu o foco por conta própria (Precisa de atenção, "Mostrar
 * mais") não é tocado: os efeitos dos filhos rodam antes deste.
 *
 * Devolve os ouvintes do `<main>`.
 */
export function useFocusRescue(main: RefObject<HTMLElement>): {
  onFocusIn: (event: FocusEvent) => void;
  onFocusOut: (event: FocusEvent) => void;
} {
  const lost = useRef<{ target: HTMLElement; above: HTMLElement[] } | null>(null);

  useLayoutEffect(() => {
    const last = lost.current;
    if (last === null || last.target.isConnected || main.current === null) return;
    // Num sheet aberto, ou já em outro lugar: a pessoa sabe onde está.
    if (document.activeElement !== null && document.activeElement !== document.body) return;
    lost.current = null;
    const next = last.above.find((el) => el.isConnected) ?? landmarks(main.current)[0];
    if (next === undefined) return;
    if (!next.hasAttribute("tabindex") && next.tagName !== "BUTTON") next.tabIndex = -1;
    next.focus({ preventScroll: true });
  });

  function onFocusIn(event: FocusEvent) {
    const target = event.target as HTMLElement;
    if (main.current === null || target.closest("dialog") !== null) return;
    const above = landmarks(main.current).filter(
      (el) => el.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    lost.current = { target, above: above.reverse() };
  }

  /** Foi para outro elemento por vontade própria. Para um sheet não conta: ele devolve o foco. */
  function onFocusOut(event: FocusEvent) {
    const to = event.relatedTarget;
    if (to instanceof Element && to.closest("dialog") === null) lost.current = null;
  }

  return { onFocusIn, onFocusOut };
}
