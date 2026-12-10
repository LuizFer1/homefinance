import { useEffect, useState } from "preact/hooks";

/**
 * A página rolou além de `thresholdPx`?
 *
 * Só dois estados, de propósito: o consumidor (o FAB que recolhe) não precisa da posição,
 * e guardar o `scrollY` renderizaria a casca inteira a cada quadro de rolagem.
 */
export function useScrolled(thresholdPx = 24): boolean {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > thresholdPx);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [thresholdPx]);

  return scrolled;
}

/** Até aqui o que sobra à vista no topo é um fio (meia casa decimal de rolagem), e não dá para tocar. */
const GONE_PX = 2;

/**
 * O elemento `selector` saiu de vez da área tocável: já passou por cima da tela, ou ficou
 * parcial/inteiro sob a barra de abas fixa (`coverSelector`)?
 *
 * É a rede de segurança do FAB do Início: ele entra quando o "+" da linha de Lançamentos não está
 * inteiro à vista. Antes esperava `scrollY` passar de 24px e o "+" sair por cima, então um Início
 * mais alto que a tela (várias pendências em "A confirmar") deixava a página sem botão de lançar
 * de `scrollY` 0 até o "+" subir (#161). Nos tamanhos testados o Início aperta os espaços e o "+"
 * cabe na primeira dobra, de modo que o FAB só aparece ao rolar. Por cima vale só o "saiu de vez"
 * (restam {@link GONE_PX} ou menos à vista): com o "+" ainda parcialmente à vista, o FAB entrando junto cobria o próprio "+"
 * (era o defeito corrigido em ef9a82d). Sem o elemento (outra tela, lista vazia) vale falso.
 */
export function useAnchorOutOfSight(
  selector: string,
  enabled: boolean,
  coverSelector = "nav[aria-label='Seções']",
): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setHidden(false);
      return;
    }
    const update = () => {
      const element = document.querySelector(selector);
      if (element === null) {
        setHidden(false);
        return;
      }
      const rect = element.getBoundingClientRect();
      const cover = document.querySelector(coverSelector);
      const limit = cover === null ? window.innerHeight : cover.getBoundingClientRect().top;
      // Por cima só vale com a página rolada: no topo nada fica acima da tela, e sem layout (todos
      // os retângulos zerados) o elemento não deve contar como "saiu".
      setHidden((window.scrollY > 0 && rect.bottom <= GONE_PX) || rect.bottom > limit);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    // O "+" também se move sem rolagem: a lista carrega, a pendência some ao confirmar, a busca abre.
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => update());
    observer?.observe(document.body);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [selector, enabled, coverSelector]);

  return hidden;
}
