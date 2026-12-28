import { useRef } from "preact/hooks";

/**
 * Preenchimento de uma barra: largura cheia deslocada para fora do trilho, e não `width`,
 * para crescer sem refluir a tela. O trilho precisa de `overflow-hidden`.
 *
 * Quando a fatia muda ela parte do tamanho anterior por keyframe. Uma transição falharia
 * justamente na linha que ultrapassa outra: ela troca de lugar no DOM, e mover o nó
 * cancela a transição. Ao abrir a tela não há tamanho anterior, então nada anima.
 */
export function GrowFill({
  share,
  color,
  class: className = "",
  live = true,
  testId,
}: {
  /** Fatia do trilho, de 0 a 1. */
  share: number;
  /** Cor CSS do preenchimento; sem ela vale a da `class`. */
  color?: string;
  class?: string;
  /** Falso enquanto o boot ainda muda números sem que ninguém tenha feito nada. */
  live?: boolean;
  testId?: string;
}) {
  const last = useRef<{ share: number; n: number; from?: number }>({ share, n: 0 });
  if (last.current.share !== share) {
    // Antes do boot a fatia nova é absorvida: vira o ponto de partida, sem keyframe.
    last.current = live
      ? { share, n: last.current.n + 1, from: last.current.share }
      : { share, n: last.current.n };
  }
  const { n, from } = last.current;
  // Vazia, passa um pouco da borda: em -100% exatos o arredondamento de subpixel deixava um fio
  // de cor no começo do trilho.
  const shift = (value: number) => `translateX(${value <= 0 ? -110 : (value - 1) * 100}%)`;

  return (
    <span
      key={n}
      data-testid={testId}
      data-grow={from === undefined ? undefined : "true"}
      class={`hf-grow block h-full rounded-full ${className}`.trim()}
      style={{
        transform: shift(share),
        ...(color === undefined ? {} : { backgroundColor: color }),
        ...(from === undefined ? {} : { "--hf-from": shift(from) }),
      }}
    />
  );
}
