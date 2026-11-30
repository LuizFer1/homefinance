import { useLayoutEffect, useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import {
  applyPreference,
  effectiveTheme,
  readPreference,
  syncThemeColor,
  type ThemePreference,
  type ThemeStorage,
  writePreference,
} from "./theme";

export interface ThemeButtonProps {
  storage?: ThemeStorage;
  doc?: Document;
  matchMedia?: (query: string) => { matches: boolean };
}

/**
 * Atalho de tema do cabeçalho: um toque grava a preferência **explícita** oposta
 * ao tema em vigor. Com 'system' o oposto depende do que o sistema diz agora,
 * por isso o tema é resolvido antes de inverter. Voltar a 'system' continua nos
 * Ajustes, onde há os três estados.
 */
export function ThemeButton({
  storage = localStorage,
  doc = document,
  matchMedia = (q) => window.matchMedia(q),
}: ThemeButtonProps) {
  const [preference, setPreference] = useState<ThemePreference>(() => readPreference(storage));
  const current = effectiveTheme(preference, matchMedia);

  useLayoutEffect(() => {
    applyPreference(doc.documentElement, preference);
    syncThemeColor(doc, preference === "system" ? null : preference);
  }, [doc, preference]);

  function toggle() {
    const next = current === "dark" ? "light" : "dark";
    setPreference(next);
    writePreference(storage, next);
  }

  return (
    <button
      type="button"
      aria-label={current === "light" ? "Mudar para o tema escuro" : "Mudar para o tema claro"}
      onClick={toggle}
      class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface text-fg
        shadow-[var(--hf-card-ring)]"
    >
      <Icon name={current === "dark" ? "moon" : "sun"} size={20} />
    </button>
  );
}
