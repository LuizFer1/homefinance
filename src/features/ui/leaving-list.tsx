import type { ComponentChildren, JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

/**
 * Quanto a linha que saiu ainda fica montada, e a que entrou, cortada: os 200ms do `hf-collapse`
 * e uma folga. É prazo, e não `transitionend`, porque com movimento reduzido ou aba em segundo
 * plano o evento pode não vir, e a linha resolvida ficaria presa na lista.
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
  phase: "still" | "opening" | "leaving";
  /** Só no primeiro quadro da linha que entra: montada fechada, para ter de onde abrir. */
  closed: boolean;
}

/**
 * Põe cada linha que saiu logo depois da vizinha de cima que ela tinha, e abre a que entrou ou
 * voltou. `previous` nulo é a primeira montagem, em que nada anima.
 */
function merge(
  previous: readonly Row[] | null,
  present: readonly Pick<Row, "key" | "node">[],
): Row[] {
  if (previous === null) return present.map((row) => ({ ...row, phase: "still", closed: false }));
  const before = new Map(previous.map((row) => [row.key, row]));
  const rows = present.map((row): Row => {
    const old = before.get(row.key);
    if (old === undefined) return { ...row, phase: "opening", closed: true };
    return { ...row, phase: old.phase === "still" ? "still" : "opening", closed: old.closed };
  });
  const keys = new Set(present.map((row) => row.key));
  previous.forEach((row, i) => {
    if (keys.has(row.key)) return;
    const above = previous[i - 1];
    const at = above === undefined ? 0 : rows.findIndex((r) => r.key === above.key) + 1;
    rows.splice(at, 0, { ...row, phase: "leaving", closed: false });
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
 * A linha que ocupa a vaga abre com o mesmo tempo e a mesma curva, senão ela entraria inteira de
 * uma vez e empurraria o que vem abaixo, que é o salto que a saída evita.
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
  const rows = useRef<Row[] | null>(null);
  const timers = useRef(
    new Map<string, { phase: Row["phase"]; id: ReturnType<typeof setTimeout> }>(),
  );
  const list = useRef<HTMLUListElement>(null);

  const shown = merge(
    rows.current,
    items.map((item) => ({ key: keyOf(item), node: children(item) })),
  );
  rows.current = shown;

  // Medir a lista fixa a linha nova em 0fr e dispara a saída da antiga; abrir em seguida, antes da
  // pintura, põe as duas no mesmo quadro, e a soma das alturas não muda no caminho.
  useLayoutEffect(() => {
    if (!shown.some((row) => row.closed)) return;
    void list.current?.offsetHeight;
    rows.current = shown.map((row) => ({ ...row, closed: false }));
    refresh((n) => n + 1);
  });

  // Sem dependências: um prazo por linha, que nem outra saída nem outro render reiniciam.
  useEffect(() => {
    for (const { key, phase } of shown) {
      const timer = timers.current.get(key);
      if (timer?.phase === phase) continue;
      // Mudou de sentido (o "Desfazer") antes do prazo: conta de novo.
      clearTimeout(timer?.id);
      timers.current.delete(key);
      if (phase === "still") continue;
      const id = setTimeout(() => {
        timers.current.delete(key);
        rows.current = (rows.current ?? []).flatMap((row): Row[] => {
          if (row.key !== key) return [row];
          return phase === "leaving" ? [] : [{ ...row, phase: "still" }];
        });
        refresh((n) => n + 1);
      }, LEAVE_ROW_MS);
      timers.current.set(key, { phase, id });
    }
  });

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const { id } of pending.values()) clearTimeout(id);
      pending.clear();
    };
  }, []);

  return (
    <ul ref={list} aria-label={label} class={className}>
      {shown.map(({ key, node, phase, closed }) => (
        <li
          key={key}
          data-open={phase === "leaving" || closed ? "false" : "true"}
          inert={phase === "leaving"}
          aria-hidden={phase === "leaving" ? "true" : undefined}
          class="hf-collapse"
        >
          {/* O corte só enquanto a linha recolhe ou abre: parada, ela não pode aparar o contorno
              de foco. O `px-1` devolve a margem de -4px do `hf-collapse-body`, senão o texto
              andaria de lado. */}
          <div class={phase === "still" ? "min-w-0" : "hf-collapse-body px-1"}>{node}</div>
        </li>
      ))}
    </ul>
  );
}
