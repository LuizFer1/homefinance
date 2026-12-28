import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Budget } from "../../domain/model/budget";
import type { Category } from "../../domain/model/category";
import { ALIVE } from "../../domain/model/row.fake";
import { tx } from "../../domain/reserves/fixtures.fake";
import { DashboardPage } from "../dashboard/dashboard-page";
import { HomePage } from "../home/home-page";
import { hideValues } from "../privacy/privacy";

afterEach(() => {
  cleanup();
  hideValues.value = false;
});

const category = (id: string, name: string): Category => ({
  ...ALIVE,
  id,
  name,
  icon: "tag",
  color: "sky",
  kind: "expense",
});

const budget = (categoryId: string, limitMinor: number): Budget => ({
  ...ALIVE,
  id: `B-${categoryId}`,
  categoryId,
  limitMinor,
});

const categories = Object.fromEntries(
  [category("FOOD", "Alimentação"), category("FUN", "Lazer"), category("CAR", "Carro")].map((c) => [
    c.id,
    c,
  ]),
);

// Alimentação a 85%, Lazer estourada, Carro a 10%.
const items = [
  tx("a", "expense", 85_000, "2026-09-02", "FOOD"),
  tx("b", "expense", 35_000, "2026-09-03", "FUN"),
  tx("c", "expense", 5_000, "2026-09-04", "CAR"),
];

const withBudgets = {
  ...EMPTY_APP_STATE,
  categories,
  transactions: Object.fromEntries(items.map((t) => [t.id, t])),
  budgets: Object.fromEntries(
    [budget("FOOD", 100_000), budget("FUN", 20_000), budget("CAR", 50_000)].map((b) => [b.id, b]),
  ),
};
const withoutBudgets = { ...withBudgets, budgets: {} };

function home(state: typeof withBudgets, onOpenBudgets?: () => void) {
  render(
    <HomePage
      items={items}
      state={state}
      profile={null}
      today="2026-09-20"
      onCompose={vi.fn()}
      onImport={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={vi.fn()}
      onOpenSettings={vi.fn()}
      onOpenStatement={vi.fn()}
      onOpenBills={vi.fn()}
      onOpenInvoices={vi.fn()}
      onOpenSummary={vi.fn()}
      onOpenBudgets={onOpenBudgets}
    />,
  );
}

function dashboard(state: typeof withBudgets, onOpenBudgets?: () => void) {
  render(
    <DashboardPage items={items} state={state} today="2026-09-20" onOpenBudgets={onOpenBudgets} />,
  );
}

describe("aviso de limite em risco na Início", () => {
  it("mostra as duas limites em risco, a estourada primeiro, e abre o Orçamento", () => {
    const onOpen = vi.fn();
    home(withBudgets, onOpen);

    const alert = screen.getByTestId("budget-alert");
    // Um verbo só para o que ultrapassou e "perto" para o que não.
    expect(alert.textContent).not.toContain("estourou");
    expect(alert.textContent).not.toContain("em risco");
    expect(alert.textContent).toContain("Lazer passou do limite");
    expect(alert.textContent).toContain("Alimentação está perto");
    expect(alert.textContent?.indexOf("Lazer")).toBeLessThan(
      alert.textContent?.indexOf("Alimentação") ?? 0,
    );

    fireEvent.click(alert);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("limite estourada: gravidade 'over', dita no texto e não só na cor", () => {
    home(withBudgets, vi.fn());
    const alert = screen.getByTestId("budget-alert");
    expect(alert.getAttribute("data-level")).toBe("over");
    expect(alert.textContent).toContain("Lazer passou do limite");
  });

  it("é uma linha só da lista de pendências, com qualquer número de limites", () => {
    home(withBudgets, vi.fn());
    const row = screen.getByRole("list", { name: "Pendências" });
    expect(within(row).getByTestId("budget-alert")).toBeDefined();
    expect(within(row).getAllByRole("listitem")).toHaveLength(1);
  });

  it("só atenção: gravidade 'warning', singular e porcentagem", () => {
    const warn = {
      ...withBudgets,
      budgets: { "B-FOOD": budget("FOOD", 100_000) },
    };
    home(warn, vi.fn());
    const alert = screen.getByTestId("budget-alert");
    expect(alert.getAttribute("data-level")).toBe("warning");
    expect(alert.textContent).toContain("Alimentação está perto do limite");
    expect(alert.textContent).toContain("85% já usados");
    expect(alert.textContent).not.toContain("passou");
  });

  it("só limites que passaram: plural 'passaram do limite', sem 'perto'", () => {
    const allOver = {
      ...withBudgets,
      budgets: Object.fromEntries(
        [budget("FOOD", 50_000), budget("FUN", 20_000)].map((b) => [b.id, b]),
      ),
    };
    home(allOver, vi.fn());
    const alert = screen.getByTestId("budget-alert");
    expect(alert.getAttribute("data-level")).toBe("over");
    expect(alert.textContent).toContain("2 categorias passaram do limite");
    expect(alert.textContent).toContain("Lazer e Alimentação");
    expect(alert.textContent).not.toContain("perto");
  });

  it("limites em risco e sem categoria dividem a mesma lista, cada uma com o seu destino", () => {
    const loose = tx("z", "expense", 1_000, "2026-09-05", null);
    const all = [...items, loose];
    const onOpenBudgets = vi.fn();
    const onClassify = vi.fn();
    render(
      <HomePage
        items={all}
        state={{
          ...withBudgets,
          transactions: Object.fromEntries(all.map((t) => [t.id, t])),
        }}
        profile={null}
        today="2026-09-20"
        onCompose={vi.fn()}
        onImport={vi.fn()}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenStatement={vi.fn()}
        onOpenBills={vi.fn()}
        onOpenInvoices={vi.fn()}
        onOpenSummary={vi.fn()}
        onOpenBudgets={onOpenBudgets}
        onClassify={onClassify}
      />,
    );

    const row = screen.getByRole("list", { name: "Pendências" });
    expect(within(row).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(within(row).getByTestId("budget-alert"));
    fireEvent.click(within(row).getByTestId("uncategorized-counter"));
    expect(onOpenBudgets).toHaveBeenCalledOnce();
    expect(onClassify).toHaveBeenCalledOnce();
  });

  it("sem limites, nada aparece", () => {
    home(withoutBudgets, vi.fn());
    expect(screen.queryByTestId("budget-alert")).toBeNull();
  });

  it("limite longe do limite não avisa", () => {
    const calm = {
      ...withBudgets,
      budgets: { "B-CAR": budget("CAR", 50_000) },
    };
    home(calm, vi.fn());
    expect(screen.queryByTestId("budget-alert")).toBeNull();
  });

  it("sem o callback o aviso não aparece", () => {
    home(withBudgets);
    expect(screen.queryByTestId("budget-alert")).toBeNull();
  });

  it("ocultar valores: o aviso não carrega valor algum", () => {
    hideValues.value = true;
    home(withBudgets, vi.fn());
    expect(screen.getByTestId("budget-alert").textContent).not.toMatch(/R\$|\d\d\d,\d\d/);
    cleanup();

    // Com um só passado e nenhum perto, a linha diz quanto passou: aí a máscara entra.
    const one = { ...withBudgets, budgets: { "B-FUN": budget("FUN", 20_000) } };
    home(one, vi.fn());
    expect(screen.getByTestId("budget-alert").textContent).toContain("além do definido");
    expect(screen.getByTestId("budget-alert").textContent).not.toMatch(/\d/);
    hideValues.value = false;
    cleanup();
    home(one, vi.fn());
    expect(screen.getByTestId("budget-alert").textContent).toMatch(/R\$\s150,00 além do definido/);
  });
});

describe("limites nas categorias do Resumo", () => {
  // O card "Metas" saiu: a meta agora é a barra da própria categoria em "Para onde foi".
  it("mostra o uso de cada limite na linha da categoria e leva ao Orçamento", () => {
    const onOpen = vi.fn();
    dashboard(withBudgets, onOpen);

    expect(screen.queryByRole("region", { name: "Limites" })).toBeNull();
    const card = within(screen.getByRole("region", { name: "Para onde foi" }));
    expect(card.getByRole("progressbar", { name: "Limite de Lazer" })).toBeDefined();
    expect(card.getByRole("progressbar", { name: "Limite de Alimentação" })).toBeDefined();
    expect(card.getByText("175% · passou do limite")).toBeDefined();

    fireEvent.click(card.getByRole("button", { name: /Lazer passou do limite do mês\./ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("limite de categoria sem gasto no mês não vira linha: fica no Orçamento", () => {
    const many = {
      ...withBudgets,
      categories: { ...categories, X: category("X", "Extra") },
      budgets: {
        ...withBudgets.budgets,
        "B-X": budget("X", 1_000_000),
      },
    };
    dashboard(many, vi.fn());
    const card = within(screen.getByRole("region", { name: "Para onde foi" }));
    expect(card.getAllByRole("progressbar")).toHaveLength(3);
    expect(card.queryByRole("progressbar", { name: "Limite de Extra" })).toBeNull();
  });

  it("sem limites, as barras são só a escala e o link do Orçamento some", () => {
    dashboard(withoutBudgets, vi.fn());
    const card = within(screen.getByRole("region", { name: "Para onde foi" }));
    expect(card.queryByRole("progressbar")).toBeNull();
    expect(card.queryByRole("button", { name: "Ver orçamento" })).toBeNull();
    // Sem meta não há porcentagem na linha: a fatia do mês fica no sheet "Todas as categorias".
    expect(card.queryByText("68%")).toBeNull();
    expect(card.queryByTestId("limit-legend")).toBeNull();
  });

  it("ocultar valores: a linha com limite não carrega valor algum, nem para o leitor de tela", () => {
    hideValues.value = true;
    dashboard(withBudgets, vi.fn());
    const card = screen.getByRole("region", { name: "Para onde foi" });
    expect(card.textContent).not.toMatch(/R\$\s?\d|\d\d\d,\d\d/);
    for (const bar of within(card).getAllByRole("progressbar")) {
      expect(bar.getAttribute("aria-valuetext")).toMatch(/^(Passou do limite: )?\d+% /);
      expect(bar.getAttribute("aria-label")).not.toMatch(/\d/);
    }
  });
});
