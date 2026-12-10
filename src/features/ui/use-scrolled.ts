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
