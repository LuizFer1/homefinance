import type { Transaction } from "../model/transaction";
import { countsInTotals } from "../transactions/counts-in-totals";
import { filterByMonth } from "./breakdown";
import { monthOf } from "./periods";

/**
 * Quanto do mês corrente já está nos totais mas ainda não aconteceu: a soma, em módulo,
 * de receitas e despesas que contam nos totais com `occurredOn` depois de hoje.
 *
 * Os totais do card somam o mês **inteiro** de propósito (um lançamento datado para
 * frente dentro do mês já é conhecido), então o chip "Parcial · até 9 dez" contradizia
 * os números. Esta soma deixa o chip dizer quanto veio de data futura, sem mudar
 * nenhum total. Receita e despesa somam juntas (ambas "estão" nos totais), por isso o
 * módulo: um sinal aqui revelaria o que é cada uma e não é o que o chip quer dizer.
 * O hub faz a mesma soma (HubFinance#86).
 */
export function futureDatedMinor(items: Transaction[], today: string): number {
  let sum = 0;
  for (const item of filterByMonth(items, monthOf(today))) {
    if (item.occurredOn > today && countsInTotals(item)) sum += Math.abs(item.amountMinor);
  }
  return sum;
}
