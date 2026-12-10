import { describe, expect, it } from "vitest";
import { defaultId } from "../defaults/defaults";
import { collidingId } from "../ids/collision.fake";
import { stableEntityIdV1, stableEntityIdV2 } from "../ids/stable-id";
import { EMPTY_APP_STATE } from "../model/app-state";
import type { Budget } from "../model/budget";
import type { Category } from "../model/category";
import { ALIVE, DELETED_AT } from "../model/row.fake";
import { budgetForCategory, budgetIdFor, budgetSeed, budgetTargetId } from "./budget-id";
import { budgetableCategories, budgetOf, isBudgetable, listBudgets } from "./list";

const category = (id: string, extra: Partial<Category> = {}): Category => ({
  ...ALIVE,
  id,
  name: id,
  icon: "tag",
  color: "sky",
  kind: "expense",
  ...extra,
});

const budget = (id: string, categoryId: string, extra: Partial<Budget> = {}): Budget => ({
  ...ALIVE,
  id,
  categoryId,
  limitMinor: 50_000,
  ...extra,
});

const state = (budgets: Budget[], categories: Category[]) => ({
  ...EMPTY_APP_STATE,
  budgets: Object.fromEntries(budgets.map((b) => [b.id, b])),
  categories: Object.fromEntries(categories.map((c) => [c.id, c])),
});

describe("budgetIdFor", () => {
  it("é o mesmo em qualquer aparelho e distinto entre categorias", () => {
    expect(budgetIdFor("CAT-A")).toBe(budgetIdFor("CAT-A"));
    expect(budgetIdFor("CAT-A")).not.toBe(budgetIdFor("CAT-B"));
    expect(budgetIdFor("CAT-A")).toHaveLength(26);
  });
});

describe("listBudgets", () => {
  it("lista as metas vivas de categorias vivas", () => {
    const s = state([budget("B1", "A"), budget("B2", "B")], [category("A"), category("B")]);
    expect(listBudgets(s).map((b) => b.id)).toEqual(["B1", "B2"]);
  });

  it("meta apagada some", () => {
    const s = state([budget("B1", "A", { deletedAt: DELETED_AT })], [category("A")]);
    expect(listBudgets(s)).toEqual([]);
  });

  it("categoria apagada ou inexistente esconde a meta, sem apagá-la", () => {
    const s = state(
      [budget("B1", "A"), budget("B2", "GONE")],
      [category("A", { deletedAt: DELETED_AT })],
    );
    expect(listBudgets(s)).toEqual([]);
    expect(s.budgets.B1?.deletedAt).toBeNull();
  });

  it("duas metas da mesma categoria (pós-fusão): vale a mais recente", () => {
    const s = state(
      [
        budget("OLD", "A", { limitMinor: 10_000, updatedAt: "1754568000000-0000-AAA" }),
        budget("NEW", "A", { limitMinor: 20_000, updatedAt: "1754568000005-0000-AAA" }),
      ],
      [category("A")],
    );
    expect(listBudgets(s).map((b) => b.id)).toEqual(["NEW"]);
    expect(budgetOf(s, "A")?.limitMinor).toBe(20_000);
    expect(budgetOf(s, "B")).toBeNull();
  });

  // Regra R (spec do id estável, §4.3 e §8): os mesmos vetores R1, R2 e R4 do hub
  // (`budgets.rs`, `regra_r`). O R3 do hub (sem `updatedAt` perde) não tem par: no app toda
  // meta gravada tem versão.
  describe("regra R: mesma categoria", () => {
    const CATEGORY = "01JZ0000000000000000000CT1";
    const ID_A = "01JZ000000000000000000BGTA";
    const ID_B = "01JZ000000000000000000BGTB";
    const H1 = "1793000000000-0000-01JZ0000000000000000000DV1";
    const H2 = "1793000000000-0001-01JZ0000000000000000000DV2";

    const linha = (id: string, updatedAt: string, limitMinor: number, deleted = false) =>
      budget(id, CATEGORY, { updatedAt, limitMinor, deletedAt: deleted ? updatedAt : null });

    const vencedor = (a: Budget, b: Budget) => {
      const limite = (x: Budget, y: Budget) => {
        const atual = listBudgets(state([x, y], [category(CATEGORY)]));
        expect(atual).toHaveLength(1);
        return atual[0]?.limitMinor;
      };
      const ida = limite(a, b);
      expect(limite(b, a)).toBe(ida);
      return ida;
    };

    it("R1: vale a de updatedAt maior, mesmo com o id menor", () => {
      expect(vencedor(linha(ID_A, H2, 20_000), linha(ID_B, H1, 30_000))).toBe(20_000);
    });

    it("R2: empate de updatedAt, vale a de id maior", () => {
      expect(vencedor(linha(ID_A, H1, 20_000), linha(ID_B, H1, 30_000))).toBe(30_000);
    });

    it("R4: apagada não concorre, mesmo mais nova", () => {
      expect(vencedor(linha(ID_A, H2, 20_000, true), linha(ID_B, H1, 30_000))).toBe(30_000);
    });
  });
});

describe("meta pela categoria", () => {
  const CAT_A = "01JZ0000000000000000000CTA";
  const CAT_B = collidingId("01JZ0000000000000000000", CAT_A, budgetSeed);
  const SLOT = stableEntityIdV1(budgetSeed(CAT_A));
  const V2_B = stableEntityIdV2(budgetSeed(CAT_B));
  const H1 = "1793000000000-0000-01JZ0000000000000000000DV1";
  const H2 = "1793000000000-0001-01JZ0000000000000000000DV2";

  it("o par de teste colide na v1", () => {
    expect(budgetIdFor(CAT_B)).toBe(SLOT);
  });

  it("lugar livre: v1, igual ao de hoje", () => {
    expect(budgetForCategory(state([], []), CAT_B)).toBeNull();
    expect(budgetTargetId(state([], []), CAT_B)).toBe(SLOT);
  });

  it("lugar com a meta de outra categoria, viva ou apagada: v2", () => {
    const viva = state([budget(SLOT, CAT_A)], []);
    expect(budgetForCategory(viva, CAT_B)).toBeNull();
    expect(budgetTargetId(viva, CAT_B)).toBe(V2_B);
    const apagada = state([budget(SLOT, CAT_A, { deletedAt: DELETED_AT })], []);
    expect(budgetTargetId(apagada, CAT_B)).toBe(V2_B);
  });

  it("a categoria já tem linha, em qualquer id e mesmo apagada: é ela", () => {
    const emV2 = budget(V2_B, CAT_B, { deletedAt: DELETED_AT });
    const s = state([budget(SLOT, CAT_A), emV2], []);
    expect(budgetForCategory(s, CAT_B)).toBe(emV2);
    expect(budgetTargetId(s, CAT_B)).toBe(V2_B);
  });

  it("duas vivas da categoria: a da regra R", () => {
    const a = budget("01JZ000000000000000000BGTA", CAT_B, { updatedAt: H2 });
    const b = budget("01JZ000000000000000000BGTB", CAT_B, { updatedAt: H1 });
    expect(budgetForCategory(state([a, b], []), CAT_B)).toBe(a);
    expect(budgetForCategory(state([b, a], []), CAT_B)).toBe(a);
  });
});

describe("budgetableCategories", () => {
  const TRANSFER = defaultId("categories", "transfer");
  const INVESTMENTS = defaultId("categories", "investments");
  const categories = [
    category("CAT-FOOD", { name: "Alimentação" }),
    category(TRANSFER, { name: "Transferência", kind: "both" }),
    category(INVESTMENTS, { name: "Investimentos", kind: "both" }),
    // `both` criada pela pessoa é gasto como qualquer outra: só os padrões que não são consumo saem.
    category("CAT-GIFT", { name: "Presentes", kind: "both" }),
    category("CAT-SALARY", { name: "Salário", kind: "income" }),
  ];

  it("oferece as de gasto e deixa de fora transferência, investimento e receita", () => {
    const names = budgetableCategories(state([], categories)).map((c) => c.name);
    expect(names).toEqual(["Alimentação", "Presentes"]);
  });

  it("isBudgetable só recusa os dois padrões que não são consumo", () => {
    expect(isBudgetable({ id: TRANSFER })).toBe(false);
    expect(isBudgetable({ id: INVESTMENTS })).toBe(false);
    expect(isBudgetable({ id: "CAT-FOOD" })).toBe(true);
  });

  it("meta já gravada para elas continua em listBudgets", () => {
    const s = state([budget("B-1", TRANSFER)], categories);
    expect(listBudgets(s).map((b) => b.categoryId)).toEqual([TRANSFER]);
    expect(budgetableCategories(s).map((c) => c.id)).not.toContain(TRANSFER);
  });
});
