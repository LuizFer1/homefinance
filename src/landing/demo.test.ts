import { describe, expect, it } from "vitest";
import { demoFrame, formatAmount, formatMoney, LOOP_MS, STILL_T } from "./demo";

describe("demoFrame", () => {
  it("comeca e termina com a tela apagada, para o corte do loop nao aparecer", () => {
    expect(demoFrame(0).screenVisible).toBe(false);
    expect(demoFrame(1000).screenVisible).toBe(true);
    expect(demoFrame(14_800).screenVisible).toBe(false);
  });

  it("segue o roteiro: inicio, valor, categoria, salvo", () => {
    expect(demoFrame(1000)).toMatchObject({ entryOpen: false, saved: false });
    expect(demoFrame(4000)).toMatchObject({ entryOpen: true, categoryPicked: false });
    expect(demoFrame(8000)).toMatchObject({ entryOpen: true, categoryPicked: true, saved: false });
    expect(demoFrame(9400)).toMatchObject({ entryOpen: true, savePressed: true, saved: false });
    expect(demoFrame(11_000)).toMatchObject({ entryOpen: false, saved: true, toast: true });
  });

  it("da pelo menos 2,5s para ler o lancamento preenchido e 3s para o aviso", () => {
    const seconds = (test: (t: number) => boolean) =>
      Array.from({ length: LOOP_MS / 50 }, (_, i) => i * 50).filter(test).length / 20;
    expect(
      seconds((t) => {
        const f = demoFrame(t);
        return f.entryOpen && f.categoryPicked && !f.savePressed;
      }),
    ).toBeGreaterThanOrEqual(2.5);
    expect(seconds((t) => demoFrame(t).toast)).toBeGreaterThanOrEqual(3);
  });

  it("o valor e digitado tecla a tecla ate R$ 38,90", () => {
    expect(demoFrame(3600).cents).toBe(0);
    expect(demoFrame(3900).cents).toBe(3);
    expect(demoFrame(4300).cents).toBe(38);
    expect(demoFrame(4800).cents).toBe(389);
    expect(demoFrame(5200).cents).toBe(3890);
  });

  it("afunda a tecla certa no toque", () => {
    expect(demoFrame(3700).pressedKey).toBe("3");
    expect(demoFrame(4150).pressedKey).toBe("8");
    expect(demoFrame(4000).pressedKey).toBeNull();
  });

  it("salvar tira 38,90 do saldo e soma no mes e na categoria, de uma vez", () => {
    expect(demoFrame(9700)).toMatchObject({ balance: 2988, spent: 2212, food: 210 });
    const after = demoFrame(9800);
    expect(after.balance).toBeCloseTo(2949.1, 2);
    expect(after.spent).toBeCloseTo(2250.9, 2);
    expect(after.food).toBeCloseTo(248.9, 2);
  });

  it("as camadas da barra crescem em ordem e cabem nela, antes e depois", () => {
    for (const t of [1000, 12_000]) {
      const [housing, groceries, food] = demoFrame(t).reach;
      expect(housing).toBeGreaterThan(0);
      expect(groceries).toBeGreaterThan(housing);
      expect(food).toBeGreaterThan(groceries);
      expect(food).toBeLessThanOrEqual(100);
    }
  });

  it("o toque do + aparece e some em volta do instante marcado", () => {
    expect(demoFrame(1500).taps.plus.o).toBe(0);
    expect(demoFrame(2300).taps.plus.o).toBeGreaterThan(0.5);
    expect(demoFrame(3000).taps.plus.o).toBe(0);
  });

  it("e periodico: t e t + LOOP_MS dao a mesma tela", () => {
    expect(demoFrame(5123 + LOOP_MS)).toEqual(demoFrame(5123));
    expect(demoFrame(-LOOP_MS + 5123)).toEqual(demoFrame(5123));
  });

  it("a tela parada de movimento reduzido e o inicio, sem lancamento nem aviso", () => {
    expect(demoFrame(STILL_T)).toMatchObject({
      screenVisible: true,
      entryOpen: false,
      saved: false,
      toast: false,
    });
  });
});

describe("dinheiro", () => {
  it("formata no padrao brasileiro em pt", () => {
    expect(formatAmount(2988, "pt")).toBe("2.988,00");
    expect(formatMoney(2949.1, "pt")).toBe("R$ 2.949,10");
  });

  it("formata no padrao americano em en", () => {
    expect(formatAmount(38.9, "en")).toBe("38.90");
    expect(formatMoney(2988, "en")).toBe("$2,988.00");
  });
});
