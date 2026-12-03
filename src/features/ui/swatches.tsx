import type { ColorToken } from "../../domain/model/tokens";
import { COLOR_NAMES, COLOR_TOKENS, cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";

export interface SwatchesProps {
  name: string;
  legend: string;
  value: string;
  onChange: (token: ColorToken) => void;
  /**
   * Cor do fundo onde a grade mora. O anel de seleção é `0 0 0 3px <fundo>,
   * 0 0 0 5px <cor>`: sem o fundo certo, o vão entre a bola e o anel some.
   */
  surface?: "bg" | "surface";
  /** Nome da cor sob cada bola (12px), como no onboarding. */
  labels?: boolean;
  class?: string;
}

/**
 * Grade de 12 cores, 44px, seis por linha.
 *
 * O nome acessível é o nome da cor em português ("Céu"), não o token gravado:
 * quem ouve a tela não sabe o que é "sky" e não deveria precisar saber.
 */
export function Swatches({
  name,
  legend,
  value,
  onChange,
  surface = "bg",
  labels = false,
  class: className = "",
}: SwatchesProps) {
  const gap = `var(--color-${surface})`;

  return (
    <fieldset class={className}>
      <legend class="sr-only">{legend}</legend>
      <div class="grid grid-cols-[repeat(6,2.75rem)] justify-between gap-y-4">
        {COLOR_TOKENS.map((token) => {
          const on = token === value;
          const color = cssVarForToken(token);

          return (
            <label
              key={token}
              class="hf-press flex cursor-pointer flex-col items-center gap-1.5 rounded-full
                has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4
                has-[:focus-visible]:outline-accent"
            >
              <span
                class="grid size-11 place-items-center rounded-full"
                style={{
                  backgroundColor: color,
                  boxShadow: on ? `0 0 0 3px ${gap}, 0 0 0 5px var(--color-fg)` : undefined,
                }}
              >
                <input
                  type="radio"
                  name={name}
                  value={token}
                  aria-label={COLOR_NAMES[token]}
                  checked={on}
                  onChange={() => onChange(token)}
                  class="sr-only"
                />
                {on && <Icon name="check" size={18} class="text-bg" />}
              </span>
              {labels && (
                <span
                  aria-hidden="true"
                  class={`text-xs ${on ? "font-semibold text-fg" : "font-medium text-muted"}`}
                >
                  {COLOR_NAMES[token]}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
