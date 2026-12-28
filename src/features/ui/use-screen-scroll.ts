import { useLayoutEffect, useRef } from "preact/hooks";

/**
 * Rolagem ao trocar de tela: a nova abre no topo, e voltar devolve cada tela onde ela estava.
 *
 * Quem rola é a janela, uma só para todas as telas, e trocar de tela é só trocar de estado: sem
 * isto a tela nova herda a posição da anterior e abre com o título fora da vista.
 *
 * `trail` são as telas para onde ainda se pode voltar. Só a posição delas é lembrada: ir para
 * qualquer outra é entrar numa tela nova.
 */
export function useScreenScroll(screen: string, trail: readonly string[]): void {
  const shown = useRef(screen);
  const leaving = useRef(0);
  const kept = useRef(new Map<string, number>());

  // Lida aqui, e não no efeito: no render o DOM ainda é o da tela que sai. Depois da troca, uma
  // tela mais curta já teria prendido a posição no próprio fim, e a volta cairia no lugar errado.
  if (shown.current !== screen) leaving.current = window.scrollY;

  // De layout: antes da pintura, para a tela não piscar rolada, e antes dos efeitos das páginas,
  // para a que rola até uma seção ao abrir ter a última palavra.
  useLayoutEffect(() => {
    const from = shown.current;
    if (from === screen) return;
    shown.current = screen;

    const top = kept.current.get(screen) ?? 0;
    if (trail.includes(from)) kept.current.set(from, leaving.current);
    for (const id of kept.current.keys()) if (!trail.includes(id)) kept.current.delete(id);

    // `instant`: uma rolagem animada mostraria a tela nova correndo até o topo.
    window.scrollTo?.({ top, behavior: "instant" });
  }, [screen]);
}
