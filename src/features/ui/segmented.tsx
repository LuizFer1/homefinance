import { Icon } from "../icons/icon";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Nome Phosphor opcional, à esquerda do rótulo. */
  icon?: string;
  /** Peso do ícone quando a opção está marcada (Aparência → "Escuro" preenchido). */
  iconFillWhenOn?: boolean;
  /**
   * Tom semântico: a opção marcada pinta na cor de receita ou despesa em vez
   * do acento. Só o segmentado Despesa/Receita usa — lá a cor **é** a resposta.
   */
  tone?: "income" | "expense";
  /** Fora de alcance: continua visível, mas não recebe toque nem foco. */
  disabled?: boolean;
}

export interface SegmentedProps<T extends string> {
  /** `name` do grupo de rádios. Único na tela. */
  name: string;
  /** Rótulo do grupo para leitor de tela. */
  legend: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * @deprecated Os dois formatos viraram o mesmo trilho `surface-2` em cápsula,
   * como na prancha; a prop fica para não quebrar os chamadores.
   */
  variant?: "pill" | "bordered";
  /** Texto de 13px para caber cinco opções na largura do celular (Frequência). */
  dense?: boolean;
  /**
   * Largura pelo conteúdo, e não igual para todas: com rótulos de comprimentos muito diferentes
   * ("Só este mês", "Este e os próximos", "Reajustar") a divisão igual cortava o mais longo.
   */
  fit?: boolean;
  /**
   * @deprecated Legado (Reservas 2f): o trilho `surface-2` já se destaca de um card `surface`,
   * então a prop não muda mais nada. Fica para não quebrar os chamadores.
   */
  onSurface?: boolean;
  class?: string;
}

const TONE_ON: Record<"income" | "expense", string> = {
  income:
    "bg-income/[0.14] text-income-fg shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--color-income)_50%,transparent)]",
  expense:
    "bg-expense/[0.14] text-expense-fg shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--color-expense)_50%,transparent)]",
};

/**
 * Rádios nativos com cara de segmentado.
 *
 * `<input type="radio">` de verdade, e não botões com `aria-pressed`: setas,
 * grupo, foco e anúncio do leitor de tela vêm do navegador.
 */
export function Segmented<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  dense = false,
  fit = false,
  class: className = "",
}: SegmentedProps<T>) {
  return (
    // `aria-label` no grupo, além da legenda: é o que deixa o grupo ser achado
    // pelo nome ("Onde aparece", "Tipo") como um campo comum do formulário.
    <fieldset class={className} aria-label={legend}>
      <legend class="sr-only">{legend}</legend>
      <div class="flex gap-1 rounded-full bg-surface-2 p-1">
        {options.map((option) => {
          const on = option.value === value;
          const toneOn =
            option.tone === undefined
              ? // O anel de acento importa no claro: `accent-900` sobre o trilho `surface-2` dá 1,01:1,
                // e a opção marcada ficava invisível. O anel dá 4,3:1 contra o trilho.
                "bg-accent-900 font-semibold text-accent-200 shadow-[inset_0_0_0_1.5px_var(--color-accent)]"
              : TONE_ON[option.tone];

          return (
            <label
              key={option.value}
              class={`hf-press flex min-w-0 ${fit ? "flex-auto px-1" : "flex-1"} cursor-pointer items-center justify-center gap-1.5
                ${dense ? "px-0.5 text-[13px]" : "text-sm"} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent
                h-10 rounded-full
                ${on ? toneOn : "font-semibold text-muted"}
                ${option.disabled === true ? "cursor-not-allowed opacity-40" : ""}`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={on}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                class="sr-only"
              />
              {option.icon !== undefined && (
                <Icon
                  name={option.icon}
                  size={16}
                  weight={on && option.iconFillWhenOn ? "fill" : "regular"}
                />
              )}
              <span class="truncate">{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
