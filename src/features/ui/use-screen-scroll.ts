import { useLayoutEffect, useRef } from "preact/hooks";

/**
 * Rolagem ao trocar de tela: a nova abre no topo, e voltar de uma sub-tela devolve a raiz da
 * aba onde ela estava.
 *
 * Quem rola é a janela, uma só para todas as telas, e trocar de tela é só trocar de estado: sem
 * isto a tela nova herda a posição da anterior e abre com o título fora da vista.
 *
 * `sub` é a sub-tela aberta dentro de `tab`, ou null na raiz. Só é lembrada a raiz de onde a
 * sub-tela foi aberta, que pode ser a de outra aba (Faturas, dos Ajustes, aberta pelo Início).
 * Sair para qualquer outra raiz, ou de uma raiz para outra, é entrar numa tela nova.
 */
export function useScreenScroll(tab: string, sub: string | null): void {
  const shown = useRef({ tab, sub });
  const leaving = useRef(0);
  const root = useRef<{ tab: string; y: number } | null>(null);

  // Lida aqui, e não no efeito: no render o DOM ainda é o da tela que sai. Depois da troca, uma
  // tela mais curta já teria prendido a posição no próprio fim, e a volta cairia no lugar errado.
  if (shown.current.tab !== tab || shown.current.sub !== sub) leaving.current = window.scrollY;

  // De layout: antes da pintura, para a tela não piscar rolada, e antes dos efeitos das páginas,
  // para a que rola até uma seção ao abrir ter a última palavra.
  useLayoutEffect(() => {
    const from = shown.current;
    if (from.tab === tab && from.sub === sub) return;
    shown.current = { tab, sub };

    if (from.sub === null) root.current = { tab: from.tab, y: leaving.current };
    const back = sub === null && from.sub !== null && root.current?.tab === tab;
    const top = back ? (root.current?.y ?? 0) : 0;
    if (sub === null) root.current = null;

    // `instant`: uma rolagem animada mostraria a tela nova correndo até o topo.
    window.scrollTo?.({ top, behavior: "instant" });
  }, [tab, sub]);
}
