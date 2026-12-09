import { useEffect, useRef, useState } from "preact/hooks";
import { focusField } from "./form-field";

/** Quem barrou o avanço: o id do campo culpado (se houver) e a frase que o explica. */
export interface FieldProblem {
  field?: string;
  message: string;
}

/**
 * Devolve `request(id)`: depois da próxima pintura, leva o foco ao campo `id`.
 *
 * O foco precisa esperar a pintura porque, ao validar do fim de um assistente ou ao
 * voltar para a etapa culpada, o campo ainda nem está montado quando o toque é tratado.
 * Cada chamada conta de novo: um segundo toque com o mesmo campo ainda inválido leva o
 * foco outra vez (o teclado pode ter sido fechado nesse meio-tempo).
 */
export function useFieldFocus(): (id: string | undefined) => void {
  const [count, setCount] = useState(0);
  const target = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (count > 0 && target.current !== undefined) focusField(target.current);
  }, [count]);
  return (id) => {
    target.current = id;
    setCount((n) => n + 1);
  };
}
