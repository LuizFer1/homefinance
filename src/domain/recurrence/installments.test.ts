import { describe, expect, it } from "vitest";
import { series, world } from "../cards/fixtures.fake";
import type { Recurrence } from "../model/recurrence";
import { DELETED_AT } from "../model/row.fake";
import {
  installmentDescription,
  installmentOf,
  installmentPlan,
  installmentRule,
  maxInstallmentsFor,
  planInstallmentRepair,
  splitInstallments,
  validInstallments,
} from "./installments";

describe("splitInstallments", () => {
  it("divisão exata deixa todas as parcelas iguais", () => {
    expect(splitInstallments(30_000, 3)).toEqual({ amountMinor: 10_000, firstAmountMinor: 10_000 });
  });

  it("a sobra fica na 1ª parcela e a soma bate com o total", () => {
    const split = splitInstallments(10_000, 3);
    expect(split).toEqual({ amountMinor: 3_333, firstAmountMinor: 3_334 });
    expect(split.firstAmountMinor + split.amountMinor * 2).toBe(10_000);
  });

  it("aceita os limites 2 e 48", () => {
    expect(splitInstallments(3, 2)).toEqual({ amountMinor: 1, firstAmountMinor: 2 });
    expect(splitInstallments(4_800, 48).amountMinor).toBe(100);
  });

  it("recusa parcela de zero centavo e contagem fora do intervalo", () => {
    expect(() => splitInstallments(2, 3)).toThrow();
    expect(() => splitInstallments(1_000, 1)).toThrow();
    expect(() => splitInstallments(1_000, 49)).toThrow();
    expect(() => splitInstallments(1_000, 2.5)).toThrow();
  });
});

describe("maxInstallmentsFor", () => {
  it("é 48, ou o total em centavos quando menor", () => {
    expect(maxInstallmentsFor(100_000)).toBe(48);
    expect(maxInstallmentsFor(5)).toBe(5);
  });
});

describe("installmentRule", () => {
  it("mensal no dia da compra, terminando na última parcela", () => {
    expect(installmentRule("2026-11-15", 3)).toEqual({
      frequency: "monthly",
      scheduleType: "dayOfMonth",
      scheduleN: 15,
      endOn: "2027-01-15",
      variable: false,
    });
  });

  it("compra no dia 31 termina no último dia do mês curto", () => {
    expect(installmentRule("2026-12-31", 3).endOn).toBe("2027-02-28");
  });
});

describe("installmentDescription", () => {
  it("usa o mesmo sufixo da importação", () => {
    expect(installmentDescription("Geladeira", 10)).toBe("Geladeira (10x)");
  });
});

describe("installmentOf", () => {
  const serie = { startOn: "2026-11-27", installments: 10 };

  it("1ª parcela no mês do início, e a última no 10º mês", () => {
    expect(installmentOf(serie, "2026-11")).toEqual({ k: 1, n: 10 });
    expect(installmentOf(serie, "2027-08")).toEqual({ k: 10, n: 10 });
  });

  it("virada de ano conta mês a mês", () => {
    expect(installmentOf(serie, "2027-01")).toEqual({ k: 3, n: 10 });
  });

  it("compra no dia 31 e competência em mês curto continuam sendo a parcela do mês", () => {
    const dia31 = { startOn: "2026-01-31", installments: 4 };
    expect(installmentOf(dia31, "2026-02")).toEqual({ k: 2, n: 4 });
    expect(installmentOf(dia31, "2026-04")).toEqual({ k: 4, n: 4 });
  });

  it("aceita a data da ocorrência como competência", () => {
    expect(installmentOf(serie, "2027-02-27")).toEqual({ k: 4, n: 10 });
  });

  it("fora de 1..N devolve null", () => {
    expect(installmentOf(serie, "2026-10")).toBeNull();
    expect(installmentOf(serie, "2027-09")).toBeNull();
  });

  it("sem installments válido devolve null (série comum e valor de versão futura)", () => {
    expect(installmentOf({ startOn: "2026-11-27" }, "2026-11")).toBeNull();
    expect(installmentOf({ startOn: "2026-11-27", installments: null }, "2026-11")).toBeNull();
    for (const bad of [1, 49, 0, -3, 2.5, Number.NaN]) {
      expect(installmentOf({ startOn: "2026-11-27", installments: bad }, "2026-11")).toBeNull();
    }
  });

  it("série que não é mensal não é parcela", () => {
    expect(
      installmentOf({ startOn: "2026-11-27", installments: 4, frequency: "weekly" }, "2026-11"),
    ).toBeNull();
  });
});

describe("validInstallments", () => {
  it("só inteiros de 2 a 48", () => {
    expect(validInstallments(2)).toBe(2);
    expect(validInstallments(48)).toBe(48);
    expect(validInstallments(1)).toBeNull();
    expect(validInstallments(49)).toBeNull();
    expect(validInstallments("3")).toBeNull();
    expect(validInstallments(undefined)).toBeNull();
  });
});

describe("planInstallmentRepair", () => {
  const legada = (id: string, extra: Partial<Recurrence> = {}) =>
    series(id, "nu", {
      description: "Geladeira (10x)",
      startOn: "2026-11-27",
      scheduleN: 27,
      endOn: installmentRule("2026-11-27", 10).endOn,
      ...extra,
    });

  it("marca a série antiga cujo sufixo e data final batem", () => {
    const state = world({ recurrences: [legada("a")] });
    const plan = planInstallmentRepair(state);

    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ installments: 10 });
    expect(plan[0]?.row.id).toBe("a");
  });

  it("deixa de fora a série mensal com data final que não bate", () => {
    const state = world({ recurrences: [legada("a", { endOn: "2027-12-27" })] });
    expect(planInstallmentRepair(state)).toEqual([]);
  });

  it("deixa de fora (1x), (49x) e descrição sem sufixo", () => {
    const state = world({
      recurrences: [
        legada("um", { description: "Loja (1x)", endOn: installmentRule("2026-11-27", 1).endOn }),
        legada("muitos", {
          description: "Loja (49x)",
          endOn: installmentRule("2026-11-27", 49).endOn,
        }),
        legada("livre", { description: "Aluguel" }),
        legada("meio", { description: "Loja (10x) extra" }),
      ],
    });
    expect(planInstallmentRepair(state)).toEqual([]);
  });

  it("deixa de fora série que não é mensal por dia do mês, apagada ou já marcada", () => {
    const state = world({
      recurrences: [
        legada("semanal", { frequency: "weekly" }),
        legada("util", { scheduleType: "nthBusinessDay" }),
        legada("morta", { deletedAt: DELETED_AT }),
        legada("marcada", { installments: 10 }),
      ],
    });
    expect(planInstallmentRepair(state)).toEqual([]);
  });

  it("é idempotente: aplicado o plano, o segundo sai vazio", () => {
    const state = world({ recurrences: [legada("a")] });
    const [item] = planInstallmentRepair(state);
    const depois = world({
      recurrences: [{ ...(item?.row as Recurrence), installments: item?.installments }],
    });
    expect(planInstallmentRepair(depois)).toEqual([]);
  });

  it("installments de versão futura ou null explícito fica de fora", () => {
    const state = world({
      recurrences: [legada("a", { installments: 99 }), legada("b", { installments: null })],
    });
    expect(planInstallmentRepair(state)).toEqual([]);
  });

  it("olha as duas contas", () => {
    const state = world({ recurrences: [legada("a", { book: "business" }), legada("b")] });
    expect(planInstallmentRepair(state).map((i) => i.row.id)).toEqual(["a", "b"]);
  });
});

describe("installmentPlan", () => {
  it("uma parcela por mês no dia da compra, com a sobra na 1ª e a soma igual ao total", () => {
    const plan = installmentPlan("2026-08-08", 10_000, 3);
    expect(plan).toEqual([
      { k: 1, on: "2026-08-08", amountMinor: 3_334 },
      { k: 2, on: "2026-09-08", amountMinor: 3_333 },
      { k: 3, on: "2026-10-08", amountMinor: 3_333 },
    ]);
    expect(plan.reduce((sum, item) => sum + item.amountMinor, 0)).toBe(10_000);
  });

  it("compra no dia 31 cai no último dia do mês curto e volta ao 31 depois", () => {
    const plan = installmentPlan("2026-01-31", 9_000, 4);
    expect(plan.map((item) => item.on)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("vira o ano e a última parcela é a data final da regra da série", () => {
    const plan = installmentPlan("2026-11-15", 12_000, 6);
    expect(plan[1]?.on).toBe("2026-12-15");
    expect(plan[2]?.on).toBe("2027-01-15");
    expect(plan[5]?.on).toBe(installmentRule("2026-11-15", 6).endOn);
  });

  it("recusa o que splitInstallments recusa", () => {
    expect(() => installmentPlan("2026-08-08", 1, 3)).toThrow();
  });
});
