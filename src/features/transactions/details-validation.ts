/** Campos da etapa "Dados" que a validação sabe apontar. */
export type DetailsField = "amount" | "description";

export interface DetailsProblem {
  field: DetailsField;
  message: string;
}

/**
 * Devolve o primeiro campo inválido da etapa "Dados", na ordem em que aparecem na
 * tela: o valor vem antes da descrição. Quem chama marca o campo, leva o foco a ele
 * e desenha a mensagem ali; o erro só do fim da etapa ficava depois do teclado.
 */
export function firstDetailsProblem(
  amountMinor: number,
  description: string,
): DetailsProblem | null {
  if (amountMinor === 0) return { field: "amount", message: "Informe um valor maior que zero." };
  if (description.trim() === "") return { field: "description", message: "Informe uma descrição." };
  return null;
}
