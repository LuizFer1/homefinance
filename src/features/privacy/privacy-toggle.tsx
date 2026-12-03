import { Icon } from "../icons/icon";
import { hideValues, setHideValues } from "./privacy";

/**
 * Olho de 44px em disco `surface` com anel de card (prancha). `aria-pressed`
 * marca o estado, e o rótulo fixo ("Ocultar valores") descreve a ação do botão,
 * não o estado: o leitor de tela anuncia "pressionado" sozinho.
 */
export function PrivacyToggle() {
  const hidden = hideValues.value;

  return (
    <button
      type="button"
      aria-pressed={hidden}
      aria-label="Ocultar valores"
      onClick={() => setHideValues(!hidden)}
      class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface text-fg
        shadow-[var(--hf-card-ring)]"
    >
      <Icon name={hidden ? "eye-slash" : "eye"} size={20} />
    </button>
  );
}
