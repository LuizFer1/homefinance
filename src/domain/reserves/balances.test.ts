import { describe, expect, it } from "vitest";
import { card, payment, purchase, world } from "../cards/fixtures.fake";
import { DELETED_AT } from "../model/row.fake";
import { installmentPlan } from "../recurrence/installments";
import {
  actsAsEmergency,
  availableBalance,
  emergencyOf,
  isDuplicateEmergency,
  listReserves,
  monthBalance,
  reserveBalance,
  savedInMonth,
} from "./balances";
import { movement, reserve, stateOf, tx } from "./fixtures.fake";

const BASE = stateOf({
  transactions: [
    tx("SAL", "income", 600_000, "2026-09-05"),
    tx("ALUG", "expense", 200_000, "2026-09-10"),
    tx("AGO", "income", 100_000, "2026-08-05"),
  ],
  reserves: [reserve("R1"), reserve("R2", { deletedAt: DELETED_AT })],
  movements: [
    movement("M1", "R1", 50_000, "2026-09-06"),
    movement("M2", "R1", -10_000, "2026-09-20"),
    movement("M3", "R1", 30_000, "2026-08-06"),
    movement("M4", "R2", 20_000, "2026-09-01"),
    movement("M5", "R1", 99_999, "2026-09-02", { deletedAt: DELETED_AT }),
  ],
});

describe("reserveBalance", () => {
  it("soma os movimentos vivos da reserva", () => {
    expect(reserveBalance(BASE, "R1")).toBe(70_000);
  });
});

describe("savedInMonth", () => {
  it("é o líquido do mês, inclusive de reserva apagada", () => {
    expect(savedInMonth(BASE, "2026-09")).toBe(60_000);
    expect(savedInMonth(BASE, "2026-08")).toBe(30_000);
  });
});

describe("monthBalance", () => {
  it("receitas − despesas − guardado líquido do mês", () => {
    expect(monthBalance(BASE, "2026-09")).toBe(600_000 - 200_000 - 60_000);
  });
});

describe("availableBalance", () => {
  it("saldo de todos os lançamentos menos tudo que está separado", () => {
    expect(availableBalance(BASE, "2099-12-31")).toBe(500_000 - 90_000);
  });
});

describe("availableBalance · corte em hoje", () => {
  const state = stateOf({
    transactions: [
      tx("SAL", "income", 600_000, "2026-12-05"),
      tx("HOJE", "expense", 10_000, "2026-12-21"),
      tx("IPVA", "expense", 100_000, "2027-01-20"),
    ],
    reserves: [reserve("R1")],
    movements: [movement("M1", "R1", 5_000, "2027-01-05")],
  });

  it("sem data (linha de versão antiga ou corrompida) continua descontando", () => {
    const semData = stateOf({
      transactions: [
        tx("SAL", "income", 600_000, "2026-12-05"),
        { ...tx("X", "expense", 10_000, "2026-12-01"), occurredOn: undefined as unknown as string },
      ],
      reserves: [reserve("R1")],
      movements: [
        {
          ...movement("M1", "R1", 5_000, "2026-12-01"),
          occurredOn: undefined as unknown as string,
        },
      ],
    });
    expect(availableBalance(semData, "2026-12-21")).toBe(585_000);
  });

  it("o que tem data futura só conta no dia dele, e o de hoje já conta", () => {
    expect(availableBalance(state, "2026-12-21")).toBe(590_000);
    expect(availableBalance(state, "2027-01-04")).toBe(590_000);
    expect(availableBalance(state, "2027-01-05")).toBe(585_000);
    expect(availableBalance(state, "2027-01-20")).toBe(485_000);
  });
});

describe("emergência", () => {
  const two = stateOf({
    reserves: [
      reserve("B", { kind: "emergency" }),
      reserve("A", { kind: "emergency" }),
      reserve("C"),
    ],
  });

  it("a de menor id é a emergência; a outra é duplicada", () => {
    const a = two.reserves.A;
    const b = two.reserves.B;
    expect(emergencyOf(two)?.id).toBe("A");
    expect(b && isDuplicateEmergency(two, b)).toBe(true);
    expect(a && isDuplicateEmergency(two, a)).toBe(false);
  });

  it("actsAsEmergency: só a emergência vencedora; a duplicada e a caixinha não", () => {
    const [a, b, c] = [two.reserves.A, two.reserves.B, two.reserves.C];
    expect(a && actsAsEmergency(two, a)).toBe(true);
    expect(b && actsAsEmergency(two, b)).toBe(false);
    expect(c && actsAsEmergency(two, c)).toBe(false);
  });

  it("listReserves põe a emergência primeiro e as caixinhas por criação", () => {
    expect(listReserves(two).map((r) => r.id)).toEqual(["A", "B", "C"]);
  });

  it("listReserves ignora apagadas", () => {
    expect(listReserves(BASE).map((r) => r.id)).toEqual(["R1"]);
  });
});

describe("availableBalance · cartão", () => {
  it("marcar a fatura como paga não muda o disponível: a compra já saiu dele", () => {
    const parts = {
      methods: [card("NU")],
      transactions: [
        tx("SAL", "income", 500_000, "2026-11-05"),
        purchase("C1", "NU", "2026-11-02", 30_000),
      ],
    };
    const before = availableBalance(world(parts), "2026-12-21");
    const after = availableBalance(
      world({ ...parts, payments: [payment("P", "NU", "2026-11", { amountMinor: 30_000 })] }),
      "2026-12-21",
    );
    expect(after).toBe(before);
  });

  it("R$ 300 em 3x hoje tira R$ 100 do disponível, e as outras parcelas no dia delas", () => {
    const today = "2026-12-21";
    const parcels = installmentPlan(today, 30_000, 3).map((item) =>
      purchase(`P${item.k}`, "NU", item.on, item.amountMinor),
    );
    const salary = tx("SAL", "income", 500_000, "2026-12-05");
    const state = world({ methods: [card("NU")], transactions: [salary, ...parcels] });
    expect(availableBalance(state, today)).toBe(500_000 - 10_000);
  });
});
