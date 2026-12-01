import { useEffect, useState } from "preact/hooks";

/** Quanto o viewport visual precisa encolher para contar como teclado, e não barra do navegador. */
const KEYBOARD_MIN_PX = 150;

/**
 * Teclado virtual aberto?
 *
 * O teclado encolhe o viewport **visual**, não o de layout (`innerHeight`), então
 * a diferença entre os dois é o sinal. Sem `visualViewport` (navegador antigo,
 * happy-dom) vale falso: o botão fica visível, que é o lado seguro.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined) return;
    // Pinch-zoom também encolhe o viewport visual, mas não é teclado.
    const update = () =>
      setOpen(viewport.scale <= 1 && window.innerHeight - viewport.height > KEYBOARD_MIN_PX);
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, []);

  return open;
}
