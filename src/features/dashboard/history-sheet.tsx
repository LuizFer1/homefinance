import type { MonthTotals } from "../../domain/projections/breakdown";
import type { SurplusAverage } from "../../domain/projections/insights";
import { hideValues } from "../privacy/privacy";
import { MINUS, wholeBRL } from "../ui/money";
import { BarChart } from "./bar-chart";
import { ListSheet } from "./list-sheet";

export interface HistorySheetProps {
  open: boolean;
  /** Do mais antigo para o mais novo; o último é o mês escolhido. */
  bars: MonthTotals[];
  /**
   * Sobra média dos meses fechados com dado dos últimos 12 — não das barras, que são 6.
   * `null` sem mês fechado.
   */
  average: SurplusAverage | null;
  /** Mês em andamento (o corrente): as barras dele saem hachuradas, com "parcial". */
  partialMonth?: string;
  onClose: () => void;
}

/**
 * "Últimos 6 meses": receita × despesa mês a mês e a sobra média dos meses
 * fechados (a regra mora em `averageSurplus`; aqui só a frase). A frase diz "nos
 * meses fechados", sem número, de propósito: a média cobre até 12 deles (como o hub)
 * e as barras só 6, então "nos últimos 6 meses" seria falso.
 *
 * O título diz "6" e o vazio diz "seis" por extenso: os dois dependem de
 * `HISTORY_MONTHS` na página, e não dá para compor a frase a partir do número.
 */
export function HistorySheet({ open, bars, average, partialMonth, onClose }: HistorySheetProps) {
  const empty = bars.every((item) => item.incomeMinor === 0 && item.expenseMinor === 0);

  return (
    <ListSheet open={open} title="Últimos 6 meses" onClose={onClose}>
      {empty ? (
        <p class="text-sm text-muted">Sem movimento nos últimos seis meses</p>
      ) : (
        <>
          <p class="text-sm text-muted text-pretty">
            {average === null
              ? "Ainda não há mês fechado"
              : `${average.averageMinor < 0 ? "Faltou" : "Sobrou"} em média ${wholeBRL(
                  Math.abs(average.averageMinor),
                )} por mês nos meses fechados`}
          </p>
          {average !== null && (
            <div class="mt-4 rounded-2xl bg-surface-2 px-3.5 py-3">
              <p class="text-xs text-muted">Sobra média</p>
              <p class="hf-num mt-1 text-lg font-semibold">
                {/* Sem o menos com os valores ocultos: o sinal diria se sobrou ou faltou (INI-8). */}
                {average.averageMinor < 0 && !hideValues.value ? MINUS : ""}
                {wholeBRL(Math.abs(average.averageMinor))}
              </p>
            </div>
          )}
          <p class="mt-4 flex items-center gap-4 text-[13px] text-muted">
            <span class="flex items-center gap-2">
              <span aria-hidden="true" class="h-2 w-3.5 rounded-full bg-income" />
              Receitas
            </span>
            <span class="flex items-center gap-2">
              <span aria-hidden="true" class="h-2 w-3.5 rounded-full bg-expense" />
              Despesas
            </span>
          </p>
          <BarChart data={bars} partialMonth={partialMonth} />
        </>
      )}
    </ListSheet>
  );
}
