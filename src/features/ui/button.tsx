import type { ComponentChildren, JSX } from "preact";
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { Icon } from "../icons/icon";

/**
 * Dentro do `SheetFooter` o primario aperta o padding e perde o icone quando o rotulo e
 * longo: o rodape divide a linha com o secundario, e em 360px o rotulo cortava com
 * reticencias justo no que nomeia a acao. Contexto, e nao prop, para a regra valer
 * para todo sheet sem cada um lembrar dela.
 */
export const InSheetFooter = createContext(false);

/** Acima disto o icone sai do primario no rodape (rotulo + icone nao cabem ao lado do secundario). */
export const FOOTER_ICON_MAX_CHARS = 14;

/** Texto visivel de um filho JSX (strings e numeros), para medir o rotulo sem o aria-label. */
export function visibleText(children: ComponentChildren): string {
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(visibleText).join("");
  return "";
}

/**
 * Os botoes do redesign, como classes: `<label>` de arquivo e botoes `submit`
 * tambem precisam da mesma cara, e um componente so nao cobre os tres.
 *
 * Capsula (raio 999) e **preenchido**: o acento e o bloco de cor da acao
 * principal, com `on-highlight` por cima. Pressionado escurece o fundo em 10%;
 * desativado troca para `surface-2` com texto apagado, em vez de so baixar a
 * opacidade, porque um acento a 45% sobre o claro lia como "carregando".
 */
const BASE =
  "hf-press inline-flex min-w-0 items-center justify-center rounded-full font-semibold " +
  "disabled:pointer-events-none ";

export const PRIMARY =
  `${BASE}gap-2 h-[52px] bg-highlight px-6 text-base text-on-highlight ` +
  "active:bg-[color-mix(in_srgb,var(--color-highlight)_90%,var(--color-black))] " +
  "disabled:bg-surface-2 disabled:text-muted/60";

export const SECONDARY =
  `${BASE}gap-2 h-[52px] bg-surface-2 px-[22px] text-base text-fg ` +
  "active:bg-surface-3 disabled:text-muted/60";

/** Contorno: acao de menor peso ao lado de um primario (44px, texto 14). */
export const OUTLINE =
  `${BASE}gap-2 h-11 border border-divider px-4 text-sm text-fg ` +
  "active:bg-fg/[0.08] disabled:text-muted/60";

/** Pequeno: dentro de linha ou card, onde 52px empurraria o layout (36px, 44 de largura minima).
 * O toque alcanca 4px acima e abaixo, para os 44px. */
export const SMALL =
  `${BASE}relative h-9 min-w-11 gap-1.5 bg-surface-2 px-3.5 text-sm text-fg ` +
  "before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] " +
  "active:bg-surface-3 disabled:text-muted/60";

/**
 * Perigo: `danger` com `on-danger`. O texto de uma acao destrutiva que nao e
 * botao usa `danger-fg`; `expense-fg` no claro tem contraste baixo.
 */
export const DANGER =
  `${BASE}gap-2 h-[52px] bg-danger px-6 text-base text-on-danger ` +
  "active:bg-[color-mix(in_srgb,var(--color-danger)_90%,var(--color-black))] " +
  "disabled:bg-surface-2 disabled:text-muted/60";

const VARIANTS = {
  primary: PRIMARY,
  secondary: SECONDARY,
  outline: OUTLINE,
  small: SMALL,
  danger: DANGER,
} as const;

type NativeButton = Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "icon" | "class">;

export interface ButtonProps extends NativeButton {
  variant?: keyof typeof VARIANTS;
  /** Nome Phosphor. `arrow-right` avança; `check` conclui. */
  icon?: string;
  iconSide?: "left" | "right";
  class?: string;
  children: ComponentChildren;
}

export function Button({
  variant = "primary",
  icon,
  iconSide = "right",
  class: className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const inFooter = useContext(InSheetFooter);
  const footerPrimary = inFooter && variant === "primary";
  const dropIcon = footerPrimary && visibleText(children).length > FOOTER_ICON_MAX_CHARS;
  const glyph = icon === undefined || dropIcon ? null : <Icon name={icon} size={18} />;
  const base = footerPrimary ? VARIANTS.primary.replace("px-6", "px-4") : VARIANTS[variant];

  return (
    <button type={type} class={`${base} ${className}`.trim()} {...rest}>
      {iconSide === "left" && glyph}
      <span class="truncate">{children}</span>
      {iconSide === "right" && glyph}
    </button>
  );
}
