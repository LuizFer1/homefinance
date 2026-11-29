/**
 * As classes que definem "campo de formulário" neste app.
 *
 * Moram fora dos componentes porque o gatilho de data, o stepper e os inputs
 * precisam ser indistinguíveis lado a lado, e duas cópias da mesma string
 * divergem no primeiro ajuste de altura.
 */

/** Rótulo da prancha: 13px/600 em `muted`, sem caixa alta. */
export const LABEL = "block text-[13px] font-semibold text-muted";

/**
 * Input de 52px, fundo `surface-2` e contorno `divider` de 1px. Focado, o
 * contorno vira `accent` de 2px; com `aria-invalid`, `danger`. O contorno é
 * sombra interna, e não borda, para a largura não pular 1px ao focar.
 *
 * `FIELD_PAGE` e `FIELD_SHEET` são iguais desde o redesign (a prancha usa
 * `surface-2` nos dois); seguem separados para os chamadores não mudarem.
 * Fonte de 16px: abaixo disso o Safari dá zoom ao focar.
 */
const FIELD_START =
  "min-h-[52px] w-full rounded-2xl bg-surface-2 px-4 text-base font-medium text-fg outline-none " +
  "shadow-[inset_0_0_0_1px_var(--color-divider)] placeholder:text-muted " +
  "transition-shadow duration-150 ";
const FIELD_END =
  " aria-invalid:shadow-[inset_0_0_0_2px_var(--color-danger)] focus-visible:outline-none";
const FOCUS_ACCENT = "focus:shadow-[inset_0_0_0_2px_var(--color-accent)]";
const FOCUS_DANGER = "focus:shadow-[inset_0_0_0_2px_var(--color-danger)]";
const BASE = FIELD_START + FOCUS_ACCENT + FIELD_END;

export const FIELD_PAGE = BASE;
/** @deprecated igual a `FIELD_PAGE`; use `FIELD_PAGE`. */
export const FIELD_SHEET = BASE;

/** Campo de ação destrutiva (reset): o foco vira `danger`. */
export const FIELD_DANGER = FIELD_START + FOCUS_DANGER + FIELD_END;

/** Mensagem de erro sob o campo (13px, `danger-fg`). */
export const FIELD_ERROR = "mt-1.5 flex items-center gap-1.5 text-[13px] text-danger-fg";

/** Texto de ajuda sob um campo (13px, `muted`). */
export const HINT = "mt-2 text-[13px] leading-[1.45] text-muted text-pretty";
