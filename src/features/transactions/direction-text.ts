import type { SpendDirection } from "../../domain/projections/spend-direction";
import { monthWord } from "../dashboard/parts";
import { brl } from "../ui/money";

/** A frase de direção do gasto: uma informação só, com o valor digitado já somado. */
export function directionText({ kind, categoryName, month, amountMinor }: SpendDirection): string {
  const amount = brl(amountMinor);
  const when = monthWord(month);
  if (kind === "left") return `${categoryName}: restam ${amount} do limite de ${when}.`;
  if (kind === "over") return `${categoryName}: passa ${amount} do limite de ${when}.`;
  return `${categoryName} em ${when}: ${amount} com esta compra.`;
}
