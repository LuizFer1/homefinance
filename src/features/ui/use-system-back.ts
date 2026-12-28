import { useLayoutEffect, useRef } from "preact/hooks";
import { createHistoryMirror } from "./history-mirror";
import { closeTopSheet, onSheetsChange, openSheets } from "./sheet-stack";

/** O que o navegador conta como toque da pessoa. */
const INPUTS = ["pointerup", "click", "keydown"] as const;

/**
 * Liga o voltar do sistema (gesto ou botão do Android, seta do navegador) ao app: fecha o sheet de
 * cima; sem nenhum, `back`. `depth` é a profundidade da navegação, sem contar os sheets, e os dois
 * leem o estado de agora, e não o do último render. `animated`: o navegador já mostrou a tela
 * voltando (o deslize da borda do iPhone), e uma segunda entrada pareceria um tranco.
 */
export function useSystemBack(depth: () => number, back: (animated: boolean) => void): void {
  const latest = useRef({ depth, back });
  latest.current = { depth, back };
  const mirror = useRef<ReturnType<typeof createHistoryMirror> | null>(null);

  // De layout: um efeito comum espera a pintura, e um gesto nesse intervalo sairia do app.
  useLayoutEffect(() => {
    const { history } = window;
    // Quem devolve a rolagem é `useScreenScroll`; a do navegador chegaria por cima, na tela errada.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";

    let animated = false;
    const created = createHistoryMirror({
      history,
      depth: () => openSheets() + latest.current.depth(),
      back: () => {
        if (!closeTopSheet()) latest.current.back(animated);
      },
    });
    mirror.current = created;

    const onPop = (event: PopStateEvent) => {
      animated = event.hasUAVisualTransition === true;
      created.onPopState(event.state);
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) created.onRestore();
    };
    const offSheets = onSheetsChange(created.schedule);
    window.addEventListener("popstate", onPop);
    // `main.tsx` ouve antes, na carga do módulo: aqui o link já foi lido e limpo.
    window.addEventListener("hashchange", created.onHashChange);
    window.addEventListener("pageshow", onShow);
    for (const type of INPUTS) window.addEventListener(type, created.onInput, true);
    return () => {
      created.stop();
      offSheets();
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", created.onHashChange);
      window.removeEventListener("pageshow", onShow);
      for (const type of INPUTS) window.removeEventListener(type, created.onInput, true);
    };
  }, []);

  const level = depth();
  useLayoutEffect(() => mirror.current?.schedule(), [level]);
}
