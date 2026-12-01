const UNITS = ["B", "KB", "MB", "GB"] as const;

/** Tamanho legível em pt-BR, uma casa ("3,2 MB"). Base 1024, como o navegador mostra. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  // Bytes inteiros não ganham casa decimal: "512 B", não "512,0 B".
  const text =
    unit === 0
      ? String(Math.round(value))
      : value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${text} ${UNITS[unit]}`;
}

/**
 * Uso de armazenamento do site, em bytes. `null` quando a API não existe ou
 * falha: a tela some com o "· X MB" em vez de mostrar um número inventado.
 */
export async function readUsage(
  storage: Pick<StorageManager, "estimate"> | undefined,
): Promise<number | null> {
  try {
    if (storage === undefined || typeof storage.estimate !== "function") return null;
    const { usage } = await storage.estimate();
    return typeof usage === "number" && Number.isFinite(usage) ? usage : null;
  } catch {
    return null;
  }
}
