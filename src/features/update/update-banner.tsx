import { Icon } from "../icons/icon";

/**
 * Aviso discreto, não modal: a versão nova pode esperar a pessoa terminar o
 * que está fazendo. Atualizar recarrega a tela, então a decisão é dela.
 *
 * Faixa `accent-900` com texto `accent-200`; "Atualizar" é o primário da prancha
 * (`highlight`/`on-highlight`).
 */
export function UpdateBanner({ onApply }: { onApply: () => void }) {
  return (
    <div
      role="status"
      class="mb-4 flex items-center gap-2.5 rounded-[18px] bg-accent-900 py-2.5 pr-2.5 pl-4 text-accent-200"
    >
      <Icon name="arrows-clockwise" size={18} class="shrink-0" />
      <p class="min-w-0 flex-1 text-sm font-semibold">Nova versão disponível</p>
      <button
        type="button"
        onClick={onApply}
        class="hf-press h-9 shrink-0 rounded-full bg-highlight px-3.5 text-sm font-semibold text-on-highlight"
      >
        Atualizar
      </button>
    </div>
  );
}
