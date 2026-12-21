import { describe, expect, it } from "vitest";
import { DELETED_AT } from "../model/row.fake";
import { monthlyTotals } from "../projections/breakdown";
import { categoriesAboveNormal } from "../projections/category-normal";
import { forecast, savingsRate } from "../projections/forecast";
import {
  cashbackSummary,
  categoryBreakdown,
  previousMonthComparison,
  spendingPace,
} from "../projections/insights";
import { lastMonths } from "../projections/periods";
import { listTransactions, totals } from "../projections/selectors";
import {
  adjustmentDate,
  adjustmentsTotal,
  availableBalance,
  listAdjustments,
  monthBalance,
  savedInMonth,
} from "./balances";
import { adjustment, movement, reserve, stateOf, tx } from "./fixtures.fake";

const TODAY = "2026-09-20";
const transactions = [
  tx("SAL8", "income", 500_000, "2026-08-05"),
  tx("MER8", "expense", 90_000, "2026-08-08", "ALI"),
  tx("SAL9", "income", 500_000, "2026-09-05"),
  tx("MER9", "expense", 80_000, "2026-09-08", "ALI", { cashbackMinor: 800 }),
];
const reserves = [reserve("R1")];
const movements = [movement("M1", "R1", 50_000, "2026-09-06")];

const without = stateOf({ transactions, reserves, movements });

describe("ajuste de saldo", () => {
  it("muda o Saldo total, para cima e para baixo", () => {
    const up = stateOf({
      transactions,
      reserves,
      movements,
      adjustments: [adjustment("A1", 1_234_00)],
    });
    const down = stateOf({
      transactions,
      reserves,
      movements,
      adjustments: [adjustment("A1", -300_00)],
    });
    // (500+500) - (90+80) = 830 mil - 50 guardados = 780 mil.
    expect(availableBalance(without, "2099-12-31")).toBe(780_000);
    expect(availableBalance(up, "2099-12-31")).toBe(780_000 + 123_400);
    expect(availableBalance(down, "2099-12-31")).toBe(780_000 - 30_000);
  });

  it("soma vários ajustes e ignora o excluído: excluir devolve o saldo anterior", () => {
    const state = stateOf({
      transactions,
      adjustments: [
        adjustment("A1", 100_000),
        adjustment("A2", -25_000),
        adjustment("A3", 999_999, "2026-09-13", { deletedAt: DELETED_AT }),
      ],
    });
    expect(adjustmentsTotal(state)).toBe(75_000);
    expect(availableBalance(state, "2099-12-31")).toBe(
      availableBalance(stateOf({ transactions }), "2099-12-31") + 75_000,
    );
  });

  it("degrada: linha sem valor numérico vale zero", () => {
    const broken = { ...adjustment("A1", 0), amountMinor: undefined } as never;
    const weird = { ...adjustment("A2", 0), amountMinor: "12" } as never;
    const state = stateOf({ transactions, adjustments: [broken, weird, adjustment("A3", 5_000)] });
    expect(adjustmentsTotal(state)).toBe(5_000);
  });

  it("não muda renda, despesa, saldo do mês, poupança nem o resto das projeções", () => {
    const withAdjustment = stateOf({
      transactions,
      reserves,
      movements,
      adjustments: [
        adjustment("A1", 2_000_000, "2026-09-12"),
        adjustment("A2", -70_000, "2026-08-12"),
      ],
    });
    const months = lastMonths(TODAY, 6);
    const probes = [
      (s: typeof without) => totals(listTransactions(s)),
      (s: typeof without) => monthlyTotals(listTransactions(s), months),
      (s: typeof without) => monthBalance(s, "2026-09"),
      (s: typeof without) => monthBalance(s, "2026-08"),
      (s: typeof without) => savedInMonth(s, "2026-09"),
      (s: typeof without) => spendingPace(listTransactions(s), "2026-09", TODAY),
      (s: typeof without) => categoryBreakdown(listTransactions(s), s),
      (s: typeof without) => cashbackSummary(listTransactions(s), s),
      (s: typeof without) => previousMonthComparison(listTransactions(s), "2026-09", TODAY),
      (s: typeof without) => forecast(listTransactions(s), s, TODAY),
      (s: typeof without) => categoriesAboveNormal(listTransactions(s), s, "2026-09", TODAY),
      (s: typeof without) => {
        const { incomeMinor, expenseMinor } = totals(listTransactions(s));
        return savingsRate(incomeMinor, expenseMinor);
      },
    ];
    for (const probe of probes) expect(probe(withAdjustment)).toEqual(probe(without));
    // E o Saldo total muda, de fato.
    expect(availableBalance(withAdjustment, "2099-12-31")).toBe(
      availableBalance(without, "2099-12-31") + 1_930_000,
    );
  });
});

describe("data do ajuste", () => {
  const withDate = (id: string, occurredOn: unknown) =>
    ({ ...adjustment(id, 1_000), occurredOn }) as never;

  it("só vale um YYYY-MM-DD que existe no calendário", () => {
    expect(adjustmentDate(adjustment("A1", 1, "2026-12-07"))).toBe("2026-12-07");
    expect(adjustmentDate(withDate("A2", undefined))).toBeNull();
    expect(adjustmentDate(withDate("A3", null))).toBeNull();
    expect(adjustmentDate(withDate("A4", 20261207))).toBeNull();
    expect(adjustmentDate(withDate("A5", "07/12/2026"))).toBeNull();
    expect(adjustmentDate(withDate("A6", "2026-02-30"))).toBeNull();
    expect(adjustmentDate(withDate("A7", ""))).toBeNull();
  });

  it("sem data válida a linha segue listada, no fim, e continua somando no saldo", () => {
    const state = stateOf({
      adjustments: [
        withDate("A1", undefined),
        withDate("A2", "lixo"),
        adjustment("A3", 5_000, "2026-12-01"),
        adjustment("A4", 7_000, "2026-12-05"),
      ],
    });
    expect(listAdjustments(state).map((a) => a.id)).toEqual(["A4", "A3", "A2", "A1"]);
    expect(availableBalance(state, "2099-12-31")).toBe(1_000 + 1_000 + 5_000 + 7_000);
  });
});
