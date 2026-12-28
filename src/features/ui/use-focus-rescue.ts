import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

/** Onde o foco pode pousar: títulos, e o saldo do Início, que não tem título visível. */
const LANDMARKS = "h1, h2, h3, [data-balance]";

/**
 * O foco caiu no `body`, ou ficou preso num sheet que já fechou: ao apagar segurando com o dedo a
 * linha some antes de o `<dialog>` devolver o foco a ela.
 */
function isFocusLost(): boolean {
  const active = document.activeElement;
  return (
    active === null || active === document.body || active.closest("dialog:not([open])") !== null
  );
}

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

  function rescue() {
    const last = lost.current;
    if (last === null || last.target.isConnected || main.current === null) return;
    // Num sheet aberto, ou já em outro lugar: a pessoa sabe onde está.
    if (!isFocusLost()) return;
    lost.current = null;
    // No Início o título é invisível: o saldo mostra onde o foco está.
    const top = main.current.querySelector<HTMLElement>("[data-balance]");
    const next = last.above.find((el) => el.isConnected) ?? top ?? landmarks(main.current)[0];
    if (next === undefined) return;
    if (!next.hasAttribute("tabindex") && next.tagName !== "BUTTON") next.tabIndex = -1;
    next.focus({ preventScroll: true });
  }

  useLayoutEffect(rescue);
  // O `close` chega depois do último render, e não borbulha: por isso a captura.
  useEffect(() => {
    document.addEventListener("close", rescue, true);
    return () => document.removeEventListener("close", rescue, true);
  }, []);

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
