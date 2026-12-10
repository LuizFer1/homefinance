import type { ComponentChildren } from "preact";
import { FIELD_ERROR, LABEL } from "./field";

/** O que o controle precisa receber do `Field` para ficar ligado à mensagem de erro. */
export interface FieldControlProps {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
}

export interface FieldProps {
  /** Id do controle; o da mensagem é `${id}-error`. */
  id: string;
  label: ComponentChildren;
  /** Mensagem de erro; `null` ou ausente = campo válido. */
  error?: string | null;
  /** Recebe o que ligar ao controle (`id`, `aria-invalid`, `aria-describedby`). */
  children: (control: FieldControlProps) => ComponentChildren;
  class?: string;
  /** Substitui a margem padrão do rótulo (`mb-2`) e qualquer classe extra dele. */
  labelClass?: string;
  errorClass?: string;
}

/** Id da mensagem de erro de um `Field`; exposto para os testes e para `aria-describedby` manuais. */
export function fieldErrorId(id: string): string {
  return `${id}-error`;
}

/**
 * Rótulo, controle e erro de um campo de formulário.
 *
 * O erro fica logo abaixo do controle e é ligado a ele por `aria-describedby`;
 * o controle ganha `aria-invalid`, que o `field.ts` já pinta de `danger`. A mensagem
 * sai da tela quando quem chama passa `error` nulo (no `onInput`), sem novo toque.
 * Desenhar o erro longe do campo (depois do teclado, por exemplo) deixa a pessoa
 * achando que o botão travou: por isso ele mora aqui, e não num `<p>` solto no fim.
 */
export function Field({
  id,
  label,
  error = null,
  children,
  class: wrapperClass = "",
  labelClass = "mb-2",
  errorClass = "",
}: FieldProps) {
  const invalid = error !== null;
  return (
    <div class={wrapperClass}>
      <label class={`${LABEL} ${labelClass}`} for={id}>
        {label}
      </label>
      {children({
        id,
        "aria-invalid": invalid ? true : undefined,
        "aria-describedby": invalid ? fieldErrorId(id) : undefined,
      })}
      {invalid && (
        <p id={fieldErrorId(id)} role="alert" class={`${FIELD_ERROR} ${errorClass}`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Leva o foco ao campo culpado; some em silêncio se o controle não estiver na tela. */
export function focusField(id: string): void {
  document.getElementById(id)?.focus();
}
