/**
 * Os sheets abertos, do mais antigo ao de cima. Um módulo, e não estado do App: vários moram
 * dentro das páginas, e o voltar do sistema precisa contar e fechar todos do mesmo jeito.
 */
interface OpenSheet {
  close: () => void;
}

const sheets: OpenSheet[] = [];
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

/** Entra na pilha; devolve a saída, que pode ser chamada mais de uma vez. */
export function pushSheet(close: () => void): () => void {
  const sheet: OpenSheet = { close };
  sheets.push(sheet);
  changed();
  return () => {
    const at = sheets.indexOf(sheet);
    if (at === -1) return;
    sheets.splice(at, 1);
    changed();
  };
}

export const openSheets = () => sheets.length;

/**
 * Fecha o de cima, igual ao X. Sai da pilha já aqui, antes de a tela redesenhar: o segundo de dois
 * voltares seguidos acharia o mesmo sheet e gastaria o gesto nele.
 */
export function closeTopSheet(): boolean {
  const sheet = sheets.pop();
  if (sheet === undefined) return false;
  sheet.close();
  changed();
  return true;
}

export function onSheetsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
