import { useState } from "preact/hooks";
import type { MonthTotals } from "../../domain/projections/breakdown";
import { monthLabelLong, monthLabelShort } from "../../domain/projections/periods";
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
 *
 * Tocar nas barras de um mês abre a linha com a receita e a despesa dele (valor só sob
 * demanda, para as barras continuarem limpas). Mês sem lançamento não tem barra para
 * tocar: a sobra vira "—" e "sem lançamentos", e não um "R$ 0,00 sobrou" em verde que
 * parecia mês fechado no zero.
 */
export function BarChart({ data, partialMonth }: BarChartProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const peak = Math.max(0, ...data.flatMap((item) => [item.incomeMinor, item.expenseMinor]));
  // Série toda zerada não tem escala: quem chama mostra o vazio por extenso.
  if (peak === 0) return null;
  const width = (value: number) => `${(value / peak) * 100}%`;

  return (
    <ul class="mt-2">
      {[...data].reverse().map((item, index) => {
        const partial = item.month === partialMonth;
        const empty = item.incomeMinor === 0 && item.expenseMinor === 0;
        const balance = item.incomeMinor - item.expenseMinor;
        const open = picked === item.month;
        return (
          <li
            key={item.month}
            data-testid={`bar-row-${item.month}`}
            class={`grid min-h-[68px] grid-cols-[52px_1fr_auto] items-center gap-x-3 py-3 ${
              index > 0 ? "border-t border-divider" : ""
            }`}
          >
            <span>
              <span class="block text-[15px] font-bold capitalize">
                {monthLabelShort(item.month)}
              </span>
              {partial && <span class="block text-[11px] font-medium text-muted">parcial</span>}
            </span>
            {empty ? (
              <span aria-hidden="true" />
            ) : (
              <button
                type="button"
                data-testid={`bar-pick-${item.month}`}
                aria-expanded={open}
                aria-label={`${monthLabelLong(item.month)}: receita ${brl(item.incomeMinor)}, despesa ${brl(item.expenseMinor)}`}
                onClick={() => setPicked(open ? null : item.month)}
                class="hf-press flex min-h-11 min-w-0 flex-col justify-center gap-[5px] text-left"
              >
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
              </button>
            )}
            <span class="text-right">
              {empty ? (
                <>
                  <span class="block text-[15px] font-semibold text-muted">—</span>
                  <span class="block text-xs text-muted">sem lançamentos</span>
                </>
              ) : (
                <>
                  <span
                    class={`hf-num block text-[15px] font-semibold ${
                      balance < 0 ? "text-expense-fg" : "text-income-fg"
                    }`}
                  >
                    {signedBRL(balance, "always")}
                  </span>
                  <span class="block text-xs text-muted">{balance < 0 ? "faltou" : "sobrou"}</span>
                </>
              )}
            </span>
            {open && (
              <p
                data-testid={`bar-detail-${item.month}`}
                class="hf-num col-span-3 mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-16 text-sm"
              >
                <span class="flex items-center gap-2">
                  <span aria-hidden="true" class="size-2 rounded-full bg-income" />
                  Receita {brl(item.incomeMinor)}
                </span>
                <span class="flex items-center gap-2">
                  <span aria-hidden="true" class="size-2 rounded-full bg-expense" />
                  Despesa {brl(item.expenseMinor)}
                </span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
