import { useLayoutEffect, useRef } from "preact/hooks";

/**
 * Segura um elemento na mesma altura da janela enquanto o que está acima dele abre ou some.
 *
 * Quem chama passa o elemento tocado logo antes de mudar o estado; depois da atualização a
 * página rola a diferença. Sem isto o botão foge do dedo quando uma linha acima recolhe ou
 * quando filtrar tira os cards do Início. Perto do topo não há o que rolar, e ele sobe até
 * onde a página deixa.
 */
export function useHoldPlace(): (element: Element | null) => void {
  const held = useRef<{ element: Element; top: number } | null>(null);

  // Sem dependências: roda na atualização seguinte ao toque, qualquer que seja o estado mudado.
  useLayoutEffect(() => {
    const target = held.current;
    if (target === null) return;
    held.current = null;
    if (!target.element.isConnected) return;
    const moved = target.element.getBoundingClientRect().top - target.top;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: "instant" });
  });

  return (element) => {
    held.current = element === null ? null : { element, top: element.getBoundingClientRect().top };
  };
}
