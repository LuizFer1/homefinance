export type HelpVote = "yes" | "no";

/** Subconjunto do `Storage` que a Ajuda usa; injetado para o teste não depender do navegador. */
export interface FeedbackStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface HelpFeedback {
  get(id: string): HelpVote | null;
  set(id: string, vote: HelpVote): void;
}

export const FEEDBACK_KEY = "hf:help-feedback";

/**
 * "Este artigo ajudou?" fica só neste aparelho: um mapa id -> voto no
 * armazenamento local. Sem contagem, sem envio. Armazenamento negado, cheio
 * ou com conteúdo estranho nunca derruba a Ajuda: a resposta vale na sessão
 * (memória) e só deixa de reaparecer na próxima abertura.
 */
export function createHelpFeedback(storage: FeedbackStorage | null): HelpFeedback {
  const memory = new Map<string, HelpVote>();

  function read(): Record<string, unknown> {
    try {
      const raw = storage?.getItem(FEEDBACK_KEY);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  return {
    get(id) {
      const mem = memory.get(id);
      if (mem !== undefined) return mem;
      const stored = read()[id];
      // Valor desconhecido (versão futura) degrada para "sem resposta".
      return stored === "yes" || stored === "no" ? stored : null;
    },
    set(id, vote) {
      memory.set(id, vote);
      try {
        storage?.setItem(FEEDBACK_KEY, JSON.stringify({ ...read(), [id]: vote }));
      } catch {
        // Quota ou acesso negado: a resposta segue valendo nesta sessão.
      }
    },
  };
}

/** O `localStorage` real, ou null quando nem o acesso à propriedade é permitido. */
export function browserFeedback(): HelpFeedback {
  let storage: Storage | null = null;
  try {
    storage = globalThis.localStorage ?? null;
  } catch {
    storage = null;
  }
  return createHelpFeedback(storage);
}
