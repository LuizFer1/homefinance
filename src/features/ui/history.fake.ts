/**
 * Histórico de navegador em memória. `go` é assíncrono, como no real: o destino se calcula quando
 * a vez dele chega, e não quando foi pedido. O do happy-dom responde na mesma chamada e esconderia
 * toda corrida entre o nosso `go` e o gesto da pessoa.
 *
 * O índice 0 é a página de onde se veio; chegar nele é ter saído do app.
 */
export function createFakeHistory(initial: unknown[] = [null], at = initial.length - 1) {
  const entries: unknown[] = ["fora", ...initial];
  let index = at + 1;
  const queue: number[] = [];
  const onPop: ((state: unknown) => void)[] = [];

  const fake = {
    scrollRestoration: "auto",
    get state() {
      return entries[index];
    },
    pushState(state: unknown) {
      entries.splice(index + 1);
      entries.push(state);
      index += 1;
    },
    replaceState(state: unknown) {
      entries[index] = state;
    },
    go(delta: number) {
      queue.push(delta);
    },

    /** Entradas do app até a atual. */
    level: () => index,
    left: () => index === 0,
    pending: () => queue.length,
    entries: () => entries.slice(1),
    onPop: (listener: (state: unknown) => void) => {
      onPop.push(listener);
    },
    /** Link que troca só o fragmento: entrada nova sem marca. */
    navigate() {
      fake.pushState(null);
    },
    /** Entrega um `go` da fila. */
    deliver() {
      const delta = queue.shift();
      const next = index + (delta ?? 0);
      if (delta === undefined || next < 0 || next >= entries.length) return;
      index = next;
      if (index > 0) for (const listener of onPop) listener(entries[index]);
    },
  };
  return fake;
}
