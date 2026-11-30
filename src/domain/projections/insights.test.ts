import { describe, expect, it } from "vitest";
import { type AppState, EMPTY_APP_STATE } from "../model/app-state";
import type { Category } from "../model/category";
import type { PaymentMethod } from "../model/payment-method";
import { ALIVE, DELETED_AT } from "../model/row.fake";
import type { Transaction } from "../model/transaction";
import { monthlyTotals } from "./breakdown";
import { GRAFITE_TODAY, grafiteState } from "./grafite.fake";
import {
  averageSurplus,
  cashbackSummary,
  categoryBreakdown,
  categoryUsage,
  daysInMonth,
  firstMonthOf,
  monthComparison,
  previousMonthComparison,
  spendingPace,
} from "./insights";
import { lastMonths } from "./periods";
import { listTransactions } from "./selectors";

function record(overrides: Partial<Transaction> & { id: string }): Transaction {
  return {
    kind: "expense",
    description: "Mercado",
    amountMinor: 1000,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    occurredOn: "2026-09-07",
    userId: null,
    recurrenceId: null,
    occurrenceKey: null,
    ...ALIVE,
    ...overrides,
  };
}

function reference(overrides: Partial<Category> & { id: string }): Category {
  return {
    name: "Casa",
    icon: "house",
    color: "amber",
    kind: "expense",
    ...ALIVE,
    ...overrides,
  };
}

function method(overrides: Partial<PaymentMethod> & { id: string }): PaymentMethod {
  return {
    name: "Cartão",
    icon: "credit-card",
    color: "violet",
    kind: "credit",
    ...ALIVE,
    ...overrides,
  };
}

function stateWith(categories: Category[], paymentMethods: PaymentMethod[] = []): AppState {
  return {
    ...EMPTY_APP_STATE,
    categories: Object.fromEntries(categories.map((item) => [item.id, item])),
    paymentMethods: Object.fromEntries(paymentMethods.map((item) => [item.id, item])),
  };
}

describe("daysInMonth", () => {
  it("conhece fevereiro bissexto e os meses de 30", () => {
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2026-09")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
  });
});

describe("monthComparison", () => {
  it("compara o saldo do mês com a média dos 3 anteriores", () => {
    const items = [
      record({ id: "a", kind: "income", amountMinor: 10_000, occurredOn: "2026-09-02" }),
      record({ id: "b", amountMinor: 3000, occurredOn: "2026-09-10" }),
      record({ id: "c", kind: "income", amountMinor: 8000, occurredOn: "2026-08-02" }),
      record({ id: "d", amountMinor: 4000, occurredOn: "2026-08-20" }),
      record({ id: "e", kind: "income", amountMinor: 5000, occurredOn: "2026-07-02" }),
      record({ id: "f", amountMinor: 1000, occurredOn: "2026-06-02" }),
    ];

    const result = monthComparison(items, "2026-09");

    expect(result.current).toEqual({ incomeMinor: 10_000, expenseMinor: 3000, balanceMinor: 7000 });
    // (−1000 + 5000 + 4000) / 3 = 2666,67.
    expect(result.normalBalanceMinor).toBe(2667);
    expect(result.deltaMinor).toBe(4333);
    expect(result.count).toBe(2);
  });

  it("divide só pelos meses com dado", () => {
    const items = [
      record({ id: "a", kind: "income", amountMinor: 10_000, occurredOn: "2026-09-02" }),
      record({ id: "c", kind: "income", amountMinor: 8000, occurredOn: "2026-08-02" }),
      record({ id: "d", amountMinor: 4000, occurredOn: "2026-08-20" }),
    ];

    const result = monthComparison(items, "2026-09");

    expect(result.normalBalanceMinor).toBe(4000);
    expect(result.deltaMinor).toBe(6000);
  });

  it("atravessa a virada do ano", () => {
    const items = [record({ id: "a", amountMinor: 500, occurredOn: "2025-12-31" })];

    expect(monthComparison(items, "2026-01").normalBalanceMinor).toBe(-500);
  });

  it("sem mês de referência não compara", () => {
    const items = [record({ id: "a", amountMinor: 500, occurredOn: "2026-09-02" })];

    const result = monthComparison(items, "2026-09");

    expect(result.normalBalanceMinor).toBeNull();
    expect(result.deltaMinor).toBeNull();
  });

  it("fixture grafite: o normal de novembro é o saldo de outubro", () => {
    const result = monthComparison(listTransactions(grafiteState()), "2026-11");

    expect(result.current.balanceMinor).toBe(38_659);
    expect(result.normalBalanceMinor).toBe(141_029);
  });
});

describe("spendingPace", () => {
  // Setembro contra o normal de junho, julho e agosto (o primeiro lançamento é de junho).
  const items = [
    record({ id: "s1", amountMinor: 1000, occurredOn: "2026-09-01" }),
    record({ id: "s2", amountMinor: 2000, occurredOn: "2026-09-10" }),
    record({ id: "s3", amountMinor: 9999, occurredOn: "2026-09-28" }),
    record({ id: "a1", amountMinor: 1500, occurredOn: "2026-08-05" }),
    record({ id: "a2", amountMinor: 2500, occurredOn: "2026-08-20" }),
    record({ id: "a3", amountMinor: 800, occurredOn: "2026-08-31" }),
    record({ id: "j1", amountMinor: 3000, occurredOn: "2026-07-03" }),
    record({ id: "j2", amountMinor: 1000, occurredOn: "2026-07-24" }),
    record({ id: "u1", amountMinor: 500, occurredOn: "2026-06-15" }),
    // Receita não entra no ritmo de gasto.
    record({ id: "r", kind: "income", amountMinor: 50_000, occurredOn: "2026-09-02" }),
  ];

  it("acumula a despesa dia a dia e o normal é a média dos 3 anteriores no mesmo dia", () => {
    const pace = spendingPace(items, "2026-09", "2026-09-24");

    expect(pace.referenceMonths).toEqual(["2026-06", "2026-07", "2026-08"]);
    expect(pace.current).toHaveLength(30);
    // O normal acompanha os dias do mês escolhido.
    expect(pace.normal).toHaveLength(30);
    expect(pace.current[0]).toBe(1000);
    expect(pace.current[9]).toBe(3000);
    expect(pace.normal[0]).toBe(0);
    // Dia 24: (500 + 4000 + 4000) / 3 = 2833,33.
    expect(pace.normal[23]).toBe(2833);
  });

  it("no mês corrente corta em hoje e compara com o normal do mesmo dia", () => {
    const pace = spendingPace(items, "2026-09", "2026-09-24");

    expect(pace.cutoff).toBe(24);
    expect(pace.spentMinor).toBe(3000);
    expect(pace.normalAtCutoffMinor).toBe(2833);
    expect(pace.change).toBeCloseTo(3000 / 2833 - 1);
    expect(pace.changePercent).toBe(6);
  });

  it("num mês passado corta no último dia", () => {
    const pace = spendingPace(items, "2026-08", "2026-09-24");

    expect(pace.cutoff).toBe(31);
    expect(pace.spentMinor).toBe(4800);
    // Maio é anterior ao primeiro lançamento: o normal de agosto é junho e julho.
    expect(pace.referenceMonths).toEqual(["2026-06", "2026-07"]);
    // Dia 31: junho (30 dias) vale o dia 30 = 500; julho = 4000.
    expect(pace.normalAtCutoffMinor).toBe(2250);
  });

  it("sem gasto no normal não inventa porcentagem", () => {
    const pace = spendingPace(
      [
        ...items.slice(0, 3),
        record({ id: "ra", kind: "income", amountMinor: 1000, occurredOn: "2026-08-02" }),
      ],
      "2026-09",
      "2026-09-24",
    );

    expect(pace.referenceMonths).toEqual(["2026-08"]);
    expect(pace.normalAtCutoffMinor).toBe(0);
    expect(pace.change).toBeNull();
    expect(pace.changePercent).toBeNull();
  });

  it("dia de corte além do fim de um mês de referência usa o último dia dele", () => {
    // 31 de março contra fevereiro de 28 dias.
    const pace = spendingPace(
      [record({ id: "f", amountMinor: 700, occurredOn: "2026-02-28" })],
      "2026-03",
      "2026-03-31",
    );

    expect(pace.normalAtCutoffMinor).toBe(700);
  });

  it("divide só pelos meses com dado", () => {
    // Primeiro lançamento em agosto: junho e julho não existiam e não puxam o normal para baixo.
    const pace = spendingPace(items.slice(0, 6), "2026-09", "2026-09-24");

    expect(pace.referenceMonths).toEqual(["2026-08"]);
    expect(pace.normalAtCutoffMinor).toBe(4000);
    expect(pace.changePercent).toBe(-25);
  });

  it("mês sem gasto depois do primeiro lançamento conta como zero", () => {
    // Julho existe (é depois de junho) e não gastou nada: entra na média valendo zero.
    const pace = spendingPace(
      [...items.slice(0, 6), items[8] as Transaction],
      "2026-09",
      "2026-09-24",
    );

    expect(pace.referenceMonths).toEqual(["2026-06", "2026-07", "2026-08"]);
    expect(pace.normalAtCutoffMinor).toBe(1500);
  });

  it("sem mês de referência não compara", () => {
    const pace = spendingPace(items.slice(0, 3), "2026-09", "2026-09-24");

    expect(pace.referenceMonths).toEqual([]);
    expect(pace.normal).toEqual([]);
    expect(pace.normalAtCutoffMinor).toBeNull();
    expect(pace.change).toBeNull();
    expect(pace.changePercent).toBeNull();
  });

  it("lançamento marcado também define o primeiro mês", () => {
    // Mesma regra do custo essencial: o histórico começa no primeiro lançamento vivo,
    // conte ele nos totais ou não.
    const pace = spendingPace(
      [
        ...items.slice(0, 6),
        record({ id: "t", amountMinor: 9000, occurredOn: "2026-07-02", reportState: "transfer" }),
      ],
      "2026-09",
      "2026-09-24",
    );

    expect(pace.referenceMonths).toEqual(["2026-07", "2026-08"]);
    // A transferência não soma: julho vale zero. (0 + 4000) / 2.
    expect(pace.normalAtCutoffMinor).toBe(2000);
  });

  it("a porcentagem arredonda com sinal, como o hub", () => {
    // 1 contra 8: −87,5% arredonda para −87 (Math.round), não para 88 no módulo.
    const pace = spendingPace(
      [
        record({ id: "n", amountMinor: 1, occurredOn: "2026-09-01" }),
        record({ id: "o", amountMinor: 8, occurredOn: "2026-08-01" }),
      ],
      "2026-09",
      "2026-09-24",
    );

    expect(pace.changePercent).toBe(-87);
  });

  it("fixture grafite: 15% acima do normal de outubro no dia 19", () => {
    const pace = spendingPace(listTransactions(grafiteState()), "2026-11", GRAFITE_TODAY);

    expect(pace.referenceMonths).toEqual(["2026-10"]);
    expect(pace.spentMinor).toBe(311_341);
    expect(pace.normalAtCutoffMinor).toBe(270_500);
    expect(pace.changePercent).toBe(15);
    // Normal no fim (dia 30 de novembro) = outubro inteiro.
    expect(pace.normal[29]).toBe(366_200);
  });
});

describe("categoryBreakdown", () => {
  it("lista todas as categorias de despesa com a parte de cada uma", () => {
    const state = stateWith([
      reference({ id: "moradia", name: "Moradia" }),
      reference({ id: "lazer", name: "Lazer", icon: "film", color: "violet" }),
    ]);
    const items = [
      record({ id: "a", amountMinor: 7500, categoryId: "moradia" }),
      record({ id: "b", amountMinor: 2500, categoryId: "lazer" }),
      record({ id: "c", kind: "income", amountMinor: 99_999, categoryId: "moradia" }),
    ];

    const rows = categoryBreakdown(items, state);

    expect(rows.map((row) => [row.name, row.amountMinor, row.share])).toEqual([
      ["Moradia", 7500, 0.75],
      ["Lazer", 2500, 0.25],
    ]);
    expect(rows[1]?.icon).toBe("film");
  });

  it("junta o que não tem categoria (ou a perdeu) numa linha neutra", () => {
    const state = stateWith([reference({ id: "morta", deletedAt: DELETED_AT })]);
    const items = [
      record({ id: "a", amountMinor: 100, categoryId: null }),
      record({ id: "b", amountMinor: 300, categoryId: "morta" }),
    ];

    const rows = categoryBreakdown(items, state);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: null, name: "Sem categoria", amountMinor: 400 });
  });

  it("não devolve nada sem despesa", () => {
    expect(categoryBreakdown([], EMPTY_APP_STATE)).toEqual([]);
  });
});

describe("cashbackSummary", () => {
  it("soma o cashback e conta as compras no crédito e no débito", () => {
    const state = stateWith(
      [],
      [
        method({ id: "cc", kind: "credit" }),
        method({ id: "cd", kind: "debit" }),
        method({ id: "pix", kind: "pix" }),
      ],
    );
    const items = [
      record({ id: "a", paymentMethodId: "cc", cashbackMinor: 1270 }),
      record({ id: "b", paymentMethodId: "cd", cashbackMinor: null }),
      record({ id: "c", paymentMethodId: "pix" }),
      record({ id: "d", kind: "income", paymentMethodId: "cc", cashbackMinor: null }),
    ];

    expect(cashbackSummary(items, state)).toEqual({ totalMinor: 1270, purchases: 2 });
  });
});

describe("categoryUsage", () => {
  it("conta lançamentos por categoria só no mês pedido", () => {
    const items = [
      record({ id: "a", categoryId: "x", occurredOn: "2026-09-01" }),
      record({ id: "b", categoryId: "x", occurredOn: "2026-09-30" }),
      record({ id: "c", categoryId: "x", occurredOn: "2026-08-30" }),
      record({ id: "d", categoryId: null, occurredOn: "2026-09-02" }),
    ];

    expect(categoryUsage(items, "2026-09", "categoryId")).toEqual({ x: 2 });
  });
});

describe("averageSurplus", () => {
  const month = (m: string, incomeMinor: number, expenseMinor: number) => ({
    month: m,
    incomeMinor,
    expenseMinor,
  });

  it("é a média do que sobrou nos meses fechados com dado", () => {
    expect(
      averageSurplus(
        [month("2026-08", 1000, 400), month("2026-09", 1000, 800)],
        "2026-08",
        "2026-10",
      ),
    ).toEqual({ averageMinor: 400, months: 2 });
  });

  it("não conta mês antes do primeiro lançamento", () => {
    // Junho e julho não existiam: contá-los como zero dividiria a sobra pela metade.
    expect(
      averageSurplus(
        [
          month("2026-06", 0, 0),
          month("2026-07", 0, 0),
          month("2026-08", 1000, 400),
          month("2026-09", 1000, 800),
        ],
        "2026-08",
        "2026-10",
      ),
    ).toEqual({ averageMinor: 400, months: 2 });
  });

  it("não conta o mês corrente", () => {
    // O mês pela metade sempre parece ter sobrado muito (a receita já entrou, a despesa não).
    expect(
      averageSurplus(
        [month("2026-08", 1000, 400), month("2026-09", 1000, 800), month("2026-10", 5000, 0)],
        "2026-08",
        "2026-10",
      ),
    ).toEqual({ averageMinor: 400, months: 2 });
  });

  it("mês vazio depois do primeiro lançamento conta como zero", () => {
    expect(
      averageSurplus(
        [month("2026-07", 1000, 400), month("2026-08", 0, 0), month("2026-09", 1000, 800)],
        "2026-07",
        "2026-10",
      ),
    ).toEqual({ averageMinor: 267, months: 3 });
  });

  it("com 8 meses fechados, a média cobre os 8 (não só os 6 das barras)", () => {
    // Março a outubro, sobras de 1000 a 8000: (1000 + … + 8000) / 8 = 4500. Com a
    // janela de 6 das barras saía 5500 — e o hub, com 12, dizia 4500.
    const closed = lastMonths("2026-10-01", 8).map((m, index) => month(m, (index + 1) * 1000, 0));

    expect(averageSurplus([...closed, month("2026-11", 99_999, 0)], "2026-03", "2026-11")).toEqual({
      averageMinor: 4500,
      months: 8,
    });
  });

  it("com 14 meses fechados, só os últimos 12 contam", () => {
    // Setembro e outubro de 2025 ficam antes de novembro − 12: as sobras enormes deles
    // não podem puxar a média.
    const closed = lastMonths("2026-10-01", 14).map((m) =>
      month(m, m < "2025-11" ? 1_000_000 : 1000, 0),
    );

    expect(averageSurplus(closed, "2025-09", "2026-11")).toEqual({
      averageMinor: 1000,
      months: 12,
    });
  });

  it("sem mês fechado não mostra média", () => {
    expect(averageSurplus([month("2026-10", 1000, 400)], "2026-10", "2026-10")).toBeNull();
    expect(averageSurplus([month("2026-09", 0, 0)], null, "2026-10")).toBeNull();
    expect(averageSurplus([], "2026-08", "2026-10")).toBeNull();
  });

  it("fixture grafite: só outubro, R$ 1.410,29", () => {
    const items = listTransactions(grafiteState());
    const bars = monthlyTotals(items, lastMonths(`2026-11-01`, 6));

    expect(averageSurplus(bars, firstMonthOf(items), "2026-11")).toEqual({
      averageMinor: 141_029,
      months: 1,
    });
  });
});

describe("previousMonthComparison", () => {
  function gasto(id: string, occurredOn: string, amountMinor: number, extra = {}) {
    return record({ id, occurredOn, amountMinor, ...extra });
  }
  function ganho(id: string, occurredOn: string, amountMinor: number, extra = {}) {
    return record({ id, kind: "income", occurredOn, amountMinor, ...extra });
  }

  it("acumula os dois meses até o mesmo dia, e o que vem depois do corte fica fora", () => {
    const items = [
      ganho("r1", "2026-10-05", 500_000),
      gasto("a", "2026-10-10", 10_000),
      gasto("b", "2026-10-27", 20_000),
      gasto("c", "2026-10-28", 99_000),
      ganho("r2", "2026-11-05", 500_000),
      gasto("d", "2026-11-10", 10_000),
      gasto("e", "2026-11-27", 18_000),
      gasto("f", "2026-11-29", 77_000),
    ];

    const result = previousMonthComparison(items, "2026-11", "2026-11-27");

    expect(result).toMatchObject({
      cutoff: 27,
      previousMonth: "2026-10",
      current: { incomeMinor: 500_000, expenseMinor: 28_000, balanceMinor: 472_000 },
      previous: { incomeMinor: 500_000, expenseMinor: 30_000, balanceMinor: 470_000 },
      // 28/30 - 1 = -6,67% e (472 - 470) / 470 = +0,43%.
      expenseChangePercent: -7,
      balanceChangePercent: 0,
    });
  });

  it("arredonda com sinal, como o ritmo", () => {
    const abaixo = previousMonthComparison(
      [gasto("p", "2026-10-03", 200), gasto("c", "2026-11-03", 190)],
      "2026-11",
      "2026-11-10",
    );
    expect(abaixo.expenseChangePercent).toBe(-5);
    const acima = previousMonthComparison(
      [gasto("p", "2026-10-03", 200), gasto("c", "2026-11-03", 210)],
      "2026-11",
      "2026-11-10",
    );
    // Negativo mantém o sinal: -1%, nunca "1% abaixo" sem sinal.
    expect(acima.expenseChangePercent).toBe(5);
    const meio = previousMonthComparison(
      [gasto("p", "2026-10-03", 200), gasto("c", "2026-11-03", 198)],
      "2026-11",
      "2026-11-10",
    );
    expect(meio.expenseChangePercent).toBe(-1);
  });

  it("31 de março contra fevereiro limita o corte ao último dia de fevereiro", () => {
    const items = [
      gasto("f1", "2027-02-10", 1_000),
      gasto("f28", "2027-02-28", 2_000),
      gasto("m1", "2027-03-10", 3_000),
      gasto("m31", "2027-03-31", 4_000),
    ];

    const result = previousMonthComparison(items, "2027-03", "2027-03-31");

    expect(result.cutoff).toBe(31);
    expect(result.previous?.expenseMinor).toBe(3_000);
    expect(result.current.expenseMinor).toBe(7_000);
    expect(result.expenseChangePercent).toBe(133);
  });

  it("ano bissexto: o corte de 31 de março chega ao dia 29 de fevereiro", () => {
    const items = [gasto("f29", "2028-02-29", 5_000), gasto("m", "2028-03-31", 5_000)];
    const result = previousMonthComparison(items, "2028-03", "2028-03-31");
    expect(result.previous?.expenseMinor).toBe(5_000);
  });

  it("virada de ano: dezembro é o mês anterior de janeiro", () => {
    const items = [gasto("d", "2026-12-05", 1_000), gasto("j", "2027-01-05", 1_500)];
    const result = previousMonthComparison(items, "2027-01", "2027-01-10");
    expect(result.previousMonth).toBe("2026-12");
    expect(result.expenseChangePercent).toBe(50);
  });

  it("mês anterior ao primeiro lançamento é primeiro mês: previous e percentuais null", () => {
    const items = [gasto("a", "2026-11-03", 1_000)];
    const result = previousMonthComparison(items, "2026-11", "2026-11-10");
    expect(result.previous).toBeNull();
    expect(result.expenseChangePercent).toBeNull();
    expect(result.balanceChangePercent).toBeNull();
    expect(result.current.expenseMinor).toBe(1_000);
  });

  it("mês anterior vazio depois do primeiro lançamento: zerado e percentuais null (sem base)", () => {
    const items = [gasto("ant", "2026-09-03", 1_000), gasto("a", "2026-11-03", 1_000)];
    const result = previousMonthComparison(items, "2026-11", "2026-11-10");
    expect(result.previous).toEqual({ incomeMinor: 0, expenseMinor: 0, balanceMinor: 0 });
    expect(result.expenseChangePercent).toBeNull();
    expect(result.balanceChangePercent).toBeNull();
  });

  it("transferência e oculto ficam fora dos dois lados", () => {
    const items = [
      gasto("p", "2026-10-03", 1_000),
      gasto("pt", "2026-10-03", 9_000, { reportState: "transfer" }),
      gasto("c", "2026-11-03", 2_000),
      gasto("ch", "2026-11-03", 9_000, { reportState: "hidden" }),
    ];
    const result = previousMonthComparison(items, "2026-11", "2026-11-10");
    expect(result.previous?.expenseMinor).toBe(1_000);
    expect(result.current.expenseMinor).toBe(2_000);
    expect(result.expenseChangePercent).toBe(100);
  });

  it("mês fechado compara o mês inteiro com o anterior inteiro", () => {
    const items = [
      gasto("p1", "2026-09-05", 1_000),
      gasto("p2", "2026-09-30", 1_000),
      gasto("c1", "2026-10-05", 1_000),
      gasto("c2", "2026-10-31", 3_000),
    ];
    const result = previousMonthComparison(items, "2026-10", "2026-11-15");
    expect(result.cutoff).toBe(31);
    expect(result.previous?.expenseMinor).toBe(2_000);
    expect(result.current.expenseMinor).toBe(4_000);
    expect(result.expenseChangePercent).toBe(100);
  });

  it("saldo com base negativa usa o módulo da base: sair de -100 para -50 é +50%", () => {
    const items = [gasto("p", "2026-10-03", 10_000), gasto("c", "2026-11-03", 5_000)];
    const result = previousMonthComparison(items, "2026-11", "2026-11-10");
    expect(result.balanceChangePercent).toBe(50);
  });

  it("sem nenhum lançamento: tudo zerado e sem histórico", () => {
    const result = previousMonthComparison([], "2026-11", "2026-11-10");
    expect(result.previous).toBeNull();
    expect(result.current).toEqual({ incomeMinor: 0, expenseMinor: 0, balanceMinor: 0 });
  });
});
