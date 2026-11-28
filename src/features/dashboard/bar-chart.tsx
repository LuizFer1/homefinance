import type { MonthTotals } from "../../domain/projections/breakdown";
import { monthLabelShort } from "../../domain/projections/periods";
import { brl, signedBRL } from "../ui/money";

export interface BarChartProps {
  /** Do mais antigo para o mais novo; o último é o mês escolhido. */
  data: MonthTotals[];
  /** Mês ainda em andamento: barras hachuradas e o rótulo "parcial". */
  partialMonth?: string;
}

/** Hachura do mês parcial: a mesma cor em dois tons, em listras de 4px. */
function hatch(token: "income" | "expense"): string {
  const color = `var(--color-${token})`;
  return `repeating-linear-gradient(135deg, ${color} 0 4px, color-mix(in srgb, ${color} 45%, transparent) 4px 8px)`;
}

/**
 * Receita × despesa mês a mês, uma linha por mês (o mais novo em cima): rótulo, duas
 * barras horizontais de 8px e a sobra do mês à direita.
 *
 * A escala é o maior valor da janela, em receita ou despesa, para as duas barras e
 * todas as linhas serem comparáveis. A sobra vai em texto, e não só na diferença de
 * comprimento: a privacidade esconde o número, nunca a forma.
 */
export function BarChart({ data, partialMonth }: BarChartProps) {
  const peak = Math.max(0, ...data.flatMap((item) => [item.incomeMinor, item.expenseMinor]));
  // Série toda zerada não tem escala: quem chama mostra o vazio por extenso.
  if (peak === 0) return null;
  const width = (value: number) => `${(value / peak) * 100}%`;

  return (
    <ul class="mt-2">
      {[...data].reverse().map((item, index) => {
        const partial = item.month === partialMonth;
        const balance = item.incomeMinor - item.expenseMinor;
        return (
          <li
            key={item.month}
            class={`grid min-h-[68px] grid-cols-[52px_1fr_auto] items-center gap-3 py-3 ${
              index > 0 ? "border-t border-divider" : ""
            }`}
          >
            <span>
              <span class="block text-[15px] font-bold capitalize">
                {monthLabelShort(item.month)}
              </span>
              {partial && <span class="block text-[11px] font-medium text-muted">parcial</span>}
            </span>
            <span class="flex min-w-0 flex-col gap-[5px]" aria-hidden="true">
              <span
                data-testid={`bar-income-${item.month}`}
                title={`Receita: ${brl(item.incomeMinor)}`}
                class="h-2 rounded-full bg-income"
                style={{
                  width: width(item.incomeMinor),
                  ...(partial ? { backgroundImage: hatch("income") } : {}),
                }}
              />
              <span
                data-testid={`bar-expense-${item.month}`}
                title={`Despesa: ${brl(item.expenseMinor)}`}
                class="h-2 rounded-full bg-expense"
                style={{
                  width: width(item.expenseMinor),
                  ...(partial ? { backgroundImage: hatch("expense") } : {}),
                }}
              />
            </span>
            <span class="text-right">
              <span
                class={`hf-num block text-[15px] font-semibold ${
                  balance < 0 ? "text-expense-fg" : "text-income-fg"
                }`}
              >
                {signedBRL(balance, "always")}
              </span>
              <span class="block text-xs text-muted">{balance < 0 ? "faltou" : "sobrou"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
