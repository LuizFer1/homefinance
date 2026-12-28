import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";

export interface ScreenEnterProps {
  /** Identidade do conteúdo (aba, mês, segmento): mudou, o filho remonta e entra. */
  id: string;
  /** Lado de onde vem: `next` pela direita, `back` pela esquerda, `none` sem entrada. */
  dir: "next" | "back" | "none";
  class?: string;
  children: ComponentChildren;
}

/**
 * Entrada de tela pelo lado de onde ela veio. A primeira montagem não anima: na abertura do
 * app o movimento só atrasaria o saldo.
 *
 * A direção fica presa ao momento da troca. Lida a cada render, uma mudança de `dir` com a
 * mesma tela trocaria o nome da animação e a entrada rodaria de novo.
 */
export function ScreenEnter({ id, dir, class: className = "", children }: ScreenEnterProps) {
  const entered = useRef<{ id: string; dir?: "next" | "back" }>({ id });
  if (entered.current.id !== id) entered.current = { id, dir: dir === "none" ? undefined : dir };

  return (
    <div key={id} data-dir={entered.current.dir} class={`hf-screen ${className}`.trim()}>
      {children}
    </div>
  );
}
