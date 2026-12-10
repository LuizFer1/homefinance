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

/**
 * A página rolou além do elemento `selector`, a ponto de ele ter saído por cima da tela?
 *
 * É o que faz o FAB do Início entrar só quando o "+" da linha de Lançamentos já não está à vista:
 * com o limite fixo de 24px os dois apareciam juntos e o FAB cobria o primeiro lançamento (#161).
 * Também exige `scrollY > thresholdPx`, de modo que sem rolagem nunca é verdadeiro. Sem o
 * elemento (outra tela, lista vazia) vale falso.
 */
export function useScrolledPast(selector: string, enabled: boolean, thresholdPx = 24): boolean {
  const [past, setPast] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setPast(false);
      return;
    }
    const update = () => {
      const element = document.querySelector(selector);
      setPast(
        window.scrollY > thresholdPx &&
          element !== null &&
          element.getBoundingClientRect().bottom <= 0,
      );
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [selector, enabled, thresholdPx]);

  return past;
}
