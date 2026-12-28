import type { Transaction } from "../model/transaction";
import { countsInTotals } from "../transactions/counts-in-totals";
import { filterByMonth } from "./breakdown";
import { monthOf } from "./periods";

/**
 * Quanto do mês corrente já está nos totais mas ainda não aconteceu: receitas e despesas que
 * contam nos totais com `occurredOn` depois de hoje.
 *
 * Os totais do card somam o mês **inteiro** de propósito (um lançamento datado para
 * frente dentro do mês já é conhecido), então o chip "Parcial · até 9 dez" contradizia
 * os números. Estas somas deixam o chip dizer quanto veio de data futura, sem mudar
 * nenhum total. Separadas porque o Início mostra só a despesa: somadas no Resumo, as duas
 * telas diriam a mesma frase com números diferentes. O hub mostra a soma das duas
 * (HubFinance#86).
 */
export function futureDated(
  items: Transaction[],
  today: string,
): { incomeMinor: number; expenseMinor: number } {
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const item of filterByMonth(items, monthOf(today))) {
    if (item.occurredOn <= today || !countsInTotals(item)) continue;
    if (item.kind === "income") incomeMinor += Math.abs(item.amountMinor);
    else expenseMinor += Math.abs(item.amountMinor);
  }
  return { incomeMinor, expenseMinor };
}

/**
 * Lançamentos já cadastrados com data depois de `today`, de qualquer mês. São os que
 * o saldo ainda não conta (`availableBalance`): a tela os mostra à parte, senão
 * pareceriam ter sumido. Do mais próximo ao mais distante.
 */
export function comingUp(items: Transaction[], today: string): Transaction[] {
  return items
    .filter((item) => item.occurredOn > today)
    .sort((a, b) =>
      a.occurredOn === b.occurredOn
        ? a.id.localeCompare(b.id)
        : a.occurredOn.localeCompare(b.occurredOn),
    );
}
