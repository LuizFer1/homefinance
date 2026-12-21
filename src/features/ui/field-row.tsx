import type { ComponentChildren } from "preact";
import { Icon } from "../icons/icon";

export interface FieldRowProps {
  label: string;
  /** O que vale agora ("Nubank", "Hoje"): a linha já vem respondida. */
  value: string;
  open: boolean;
  onToggle: () => void;
  /** As opções, que abrem no lugar. */
  children: ComponentChildren;
}

/**
 * Linha pronta de formulário: rótulo à esquerda, valor à direita, opções abrindo logo
 * abaixo. É o que deixa o formulário numa tela só sem esconder campo: a pessoa lê o
 * que será gravado e só toca no que quer mudar. Quem monta mantém uma aberta por vez.
 */
export function FieldRow({ label, value, open, onToggle, children }: FieldRowProps) {
  return (
    <div class="border-t border-divider first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        class="hf-press flex min-h-12 w-full items-center gap-3 text-left text-sm"
      >
        <span class="shrink-0 text-muted">{label}</span>
        <span class="min-w-0 flex-1 truncate text-right font-semibold">{value}</span>
        {/* Um ícone só, que gira: trocar de desenho não teria meio do caminho. */}
        <Icon
          name="caret-down"
          size={16}
          class={`shrink-0 text-muted transition-[rotate] duration-200 ease-out-soft ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && <div class="hf-disclose pb-3">{children}</div>}
    </div>
  );
}
