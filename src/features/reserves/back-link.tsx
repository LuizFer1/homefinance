import { Icon } from "../icons/icon";

/** Voltar circular do detalhe (2b) para Planejar, Reservas; o formulário (2e) é um sheet e fecha pelo X. */
export function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Voltar para Reservas"
      class="hf-press grid size-11 shrink-0 place-items-center rounded-full text-fg"
    >
      <Icon name="caret-left" size={20} />
    </button>
  );
}
