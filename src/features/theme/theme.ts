import { signal } from "@preact/signals";

/**
 * Preferência de tema do aparelho.
 *
 * Não é dado de domínio e por isso **não entra no IndexedDB**: as tabelas
 * sincronizam entre aparelhos, então gravar o tema ali imporia a escolha de um
 * celular ao outro. Tema é preferência local — mora no
 * `localStorage`, que é síncrono e por isso não pisca no primeiro paint.
 */
export type ThemePreference = "system" | "light" | "dark";

export const THEME_KEY = "hf:theme";
export const DATA_THEME = "data-theme";

const THEMES: Record<Exclude<ThemePreference, "system">, string> = {
  light: "hf-light",
  dark: "hf-dark",
};

/** Só o que este módulo usa do `Storage` — o teste injeta um mapa. */
export interface ThemeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function isPreference(value: string | null): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

export function readPreference(storage: ThemeStorage): ThemePreference {
  try {
    const stored = storage.getItem(THEME_KEY);
    return isPreference(stored) ? stored : "system";
  } catch {
    // Aba privada, quota, permissão negada: o tema é a última coisa que pode
    // derrubar o app. Sem preferência lida, o sistema decide.
    return "system";
  }
}

export function writePreference(storage: ThemeStorage, preference: ThemePreference): void {
  try {
    storage.setItem(THEME_KEY, preference);
  } catch {
    // A escolha vale para esta sessão mesmo sem conseguir persistir.
  }
}

/**
 * 'system' **remove** o atributo em vez de fixar um tema: é a ausência dele que
 * devolve a decisão ao `prefers-color-scheme` e faz o app acompanhar o sistema
 * quando ele vira sozinho ao anoitecer.
 */
export function applyPreference(root: HTMLElement, preference: ThemePreference): void {
  if (preference === "system") {
    root.removeAttribute(DATA_THEME);
    return;
  }
  root.setAttribute(DATA_THEME, THEMES[preference]);
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): "light" | "dark" {
  if (preference !== "system") return preference;
  return prefersDark ? "dark" : "light";
}

/**
 * Tema em vigor agora, resolvendo 'system' pelo `prefers-color-scheme`. Recebe o
 * `matchMedia` em vez de importá-lo, para o teste decidir o que o sistema diz.
 */
export function effectiveTheme(
  preference: ThemePreference,
  matchMedia: (query: string) => { matches: boolean },
): "light" | "dark" {
  if (preference !== "system") return preference;
  return resolveTheme(preference, matchMedia("(prefers-color-scheme: dark)").matches);
}

/**
 * Mantém a cor da barra do navegador coerente com o tema escolhido.
 *
 * As duas cores moram no `index.html`, nas metas com `media` — aqui elas são
 * lidas de lá em vez de repetidas, senão trocar a paleta exigiria lembrar de
 * dois lugares. Passe `null` para voltar ao comportamento do sistema.
 */
export function syncThemeColor(doc: Document, theme: "light" | "dark" | null): void {
  const existente = doc.head.querySelector<HTMLMetaElement>("meta[name=theme-color]:not([media])");

  if (theme === null) {
    existente?.remove();
    return;
  }

  const fonte = doc.head.querySelector<HTMLMetaElement>(
    `meta[name=theme-color][media*="${theme}"]`,
  );
  if (fonte === null) return;

  // Sem `media` e em primeiro lugar: o navegador usa a primeira meta cuja
  // media casa, e uma meta sem media casa sempre.
  const meta = existente ?? doc.createElement("meta");
  meta.name = "theme-color";
  meta.content = fonte.content;
  if (meta.parentNode === null) doc.head.prepend(meta);
}

/** Só o que `initTheme` usa do `matchMedia`: o teste injeta um falso. */
export interface MediaQueryLike {
  matches: boolean;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
}

/**
 * Preferência compartilhada: o botão do cabeçalho e o segmentado dos Ajustes
 * leem e gravam o mesmo valor. Com estados locais, um deixava o outro velho.
 */
export const themePreference = signal<ThemePreference>("system");

/** O que o sistema diz agora; só importa enquanto a preferência é 'system'. */
export const systemDark = signal(false);

let current: { storage: ThemeStorage; doc: Document } | null = null;
let stopWatching: (() => void) | null = null;

function applyCurrent(): void {
  if (current === null) return;
  const pref = themePreference.value;
  applyPreference(current.doc.documentElement, pref);
  syncThemeColor(current.doc, pref === "system" ? null : pref);
}

/**
 * Lê a preferência gravada, aplica no documento e passa a seguir o sistema.
 * Chamada uma vez antes do primeiro render (como `initPrivacy`); devolve a
 * função que cancela a assinatura. Em 'system' o atributo some e o CSS decide,
 * então o `change` só precisa atualizar `systemDark` para o ícone acompanhar.
 */
export function initTheme(deps: {
  storage: ThemeStorage;
  doc: Document;
  matchMedia: (query: string) => MediaQueryLike;
}): () => void {
  stopWatching?.();
  current = { storage: deps.storage, doc: deps.doc };
  themePreference.value = readPreference(deps.storage);
  applyCurrent();

  let query: MediaQueryLike | null = null;
  try {
    query = deps.matchMedia("(prefers-color-scheme: dark)");
  } catch {
    query = null;
  }
  systemDark.value = query?.matches ?? false;
  const onChange = () => {
    systemDark.value = query?.matches ?? false;
  };
  query?.addEventListener?.("change", onChange);
  stopWatching = () => query?.removeEventListener?.("change", onChange);
  return () => {
    stopWatching?.();
    stopWatching = null;
  };
}

/** Escolha do usuário: vale na hora, é gravada e fica visível aos dois controles. */
export function setThemePreference(preference: ThemePreference): void {
  themePreference.value = preference;
  if (current !== null) writePreference(current.storage, preference);
  applyCurrent();
}

/** Tema em vigor, para o ícone e o rótulo do botão do cabeçalho. */
export function currentTheme(): "light" | "dark" {
  return resolveTheme(themePreference.value, systemDark.value);
}
