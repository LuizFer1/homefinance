import { Icon } from "../icons/icon";
import { iconLabel } from "../icons/icon-labels";

export interface IconPickerProps {
  /** `name` do grupo de rádios. Único na tela. */
  name: string;
  /** Rótulo do grupo para leitor de tela. */
  legend: string;
  /** Chaves oferecidas, na ordem da grade. */
  keys: readonly string[];
  value: string;
  onChange: (key: string) => void;
  class?: string;
}

/**
 * Seletor de ícone único dos três assistentes (forma de pagamento/categoria, caixinha e
 * conta comercial): seis colunas, alvo de pelo menos 44 px em 360 px (a grade de 320 px com
 * `gap-2` dá 46 px por célula) e nome em português para o leitor de tela.
 *
 * Rádios nativos, como `Segmented`. Se o ícone já gravado não está na lista (o avião
 * duplicado que saiu dela, ou uma chave de versão mais nova chegada por sync), ele aparece
 * como primeira célula, marcado: abrir a edição de uma linha antiga e salvar não pode trocar
 * o ícone sem a pessoa pedir.
 */
export function IconPicker({
  name,
  legend,
  keys,
  value,
  onChange,
  class: className = "",
}: IconPickerProps) {
  const shown = value === "" || keys.includes(value) ? keys : [value, ...keys];

  return (
    <fieldset class={className}>
      <legend class="sr-only">{legend}</legend>
      <div class="grid grid-cols-6 gap-2">
        {shown.map((key) => {
          const on = key === value;
          return (
            <label
              key={key}
              class={`hf-press grid aspect-square min-h-11 min-w-11 cursor-pointer place-items-center
                rounded-[14px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                  on
                    ? "bg-accent-900 text-accent-200 shadow-[inset_0_0_0_2px_var(--color-accent)]"
                    : "bg-surface-2 text-fg"
                }`}
            >
              <input
                type="radio"
                name={name}
                value={key}
                aria-label={iconLabel(key)}
                checked={on}
                onChange={() => onChange(key)}
                class="sr-only"
              />
              <Icon name={key} size={22} />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
