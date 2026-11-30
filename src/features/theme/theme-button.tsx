import { Icon } from "../icons/icon";
import { currentTheme, setThemePreference } from "./theme";

/**
 * Atalho de tema do cabeçalho: um toque grava a preferência **explícita** oposta
 * ao tema em vigor. Com 'system' o oposto depende do que o sistema diz agora,
 * por isso `currentTheme` resolve antes de inverter. Voltar a 'system' continua
 * nos Ajustes, onde há os três estados.
 */
export function ThemeButton() {
  const theme = currentTheme();

  return (
    <button
      type="button"
      aria-label={theme === "light" ? "Mudar para o tema escuro" : "Mudar para o tema claro"}
      onClick={() => setThemePreference(theme === "dark" ? "light" : "dark")}
      class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface text-fg
        shadow-[var(--hf-card-ring)]"
    >
      <Icon name={theme === "dark" ? "moon" : "sun"} size={20} />
    </button>
  );
}
