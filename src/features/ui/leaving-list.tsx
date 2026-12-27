import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

/**
 * Quanto a linha que saiu ainda fica montada: os 200ms do `hf-collapse` e uma folga. É prazo, e
 * não `transitionend`, porque com movimento reduzido ou aba em segundo plano o evento pode não
 * vir, e a linha resolvida ficaria presa na lista.
 */
export const LEAVE_ROW_MS = 240;

export interface LeavingListProps<T> {
  items: readonly T[];
  keyOf: (item: T) => string;
  children: (item: T) => ComponentChildren;
  /** Nome acessível da lista. */
  label: string;
  class?: string;
}

interface Row {
  key: string;
  node: ComponentChildren;
  leaving: boolean;
}

/** Põe cada linha que saiu logo depois da vizinha de cima que ela tinha. */
function merge(previous: readonly Row[], present: readonly Row[]): Row[] {
  const rows = [...present];
  const keys = new Set(present.map((row) => row.key));
  previous.forEach((row, i) => {
    if (keys.has(row.key)) return;
    const above = previous[i - 1];
    const at = above === undefined ? 0 : rows.findIndex((r) => r.key === above.key) + 1;
    rows.splice(at, 0, { ...row, leaving: true });
  });
  return rows;
}

/**
 * Lista em que a linha resolvida recolhe antes de sair, para o que vem abaixo não saltar.
 *
 * A saída é decidida no próprio render, e não num efeito: um render sem a linha a desmontaria, e
 * ela voltaria já fechada, sem ter de onde recolher. O conteúdo é o do último render em que o
 * item existia, então `children` nunca recebe um item que já saiu.
 *
 * O respiro entre linhas mora dentro de cada uma: um `gap` na lista sobraria com a linha fechada
 * e sumiria de repente no fim do prazo.
 */
export function LeavingList<T>({
  items,
  keyOf,
  children,
  label,
  class: className,
}: LeavingListProps<T>): JSX.Element {
  const [, refresh] = useState(0);
  const rows = useRef<Row[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  rows.current = merge(
    rows.current,
    items.map((item) => ({ key: keyOf(item), node: children(item), leaving: false })),
  );

  // Sem dependências: um prazo por linha, que nem outra saída nem outro render reiniciam.
  useEffect(() => {
    for (const { key, leaving } of rows.current) {
      const timer = timers.current.get(key);
      if (leaving && timer === undefined) {
        timers.current.set(
          key,
          setTimeout(() => {
            timers.current.delete(key);
            rows.current = rows.current.filter((row) => row.key !== key);
            refresh((n) => n + 1);
          }, LEAVE_ROW_MS),
        );
      } else if (!leaving && timer !== undefined) {
        // Voltou (o "Desfazer") antes do prazo.
        clearTimeout(timer);
        timers.current.delete(key);
      }
    }
  });

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return (
    <ul aria-label={label} class={className}>
      {rows.current.map(({ key, node, leaving }) => (
        <li
          key={key}
          data-open={leaving ? "false" : "true"}
          inert={leaving}
          aria-hidden={leaving ? "true" : undefined}
          class="hf-collapse"
        >
          {/* O corte só na saída: parada, a linha não pode aparar o contorno de foco. O `px-1`
              devolve a margem de -4px do `hf-collapse-body`, senão o texto andaria de lado. */}
          <div class={leaving ? "hf-collapse-body px-1" : "min-w-0"}>{node}</div>
        </li>
      ))}
    </ul>
  );
}
