import { tenfoldChange } from "../../domain/money/magnitude";
import { Icon } from "../icons/icon";

/**
 * Aviso da prévia quando o valor novo é dez vezes maior ou menor que o anterior: o campo
 * de dinheiro é por centavos (5000 vira R$ 50,00) e a prévia é a última chance de notar.
 * Não bloqueia: pode ser mesmo o que a pessoa quer.
 */
export function TenfoldNotice({
  previousMinor,
  nextMinor,
}: {
  previousMinor: number;
  nextMinor: number;
}) {
  const change = tenfoldChange(previousMinor, nextMinor);
  if (change === null) return null;
  return (
    <p
      role="status"
      class="mt-3 flex items-start gap-2 text-[13px] font-semibold text-warning-fg text-pretty"
    >
      <Icon name="warning" size={16} class="mt-px shrink-0" />
      <span>
        O novo valor é dez vezes {change === "bigger" ? "maior" : "menor"} que o anterior. Digitou
        com os centavos?
      </span>
    </p>
  );
}
