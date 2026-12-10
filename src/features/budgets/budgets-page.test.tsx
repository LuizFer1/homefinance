import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultId } from "../../domain/defaults/defaults";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Budget } from "../../domain/model/budget";
import type { Category } from "../../domain/model/category";
import { ALIVE } from "../../domain/model/row.fake";
import { tx } from "../../domain/reserves/fixtures.fake";
import { hideValues } from "../privacy/privacy";
import { BudgetsPage } from "./budgets-page";
import type { BudgetsStore } from "./store";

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

const state = {
  ...EMPTY_APP_STATE,
  categories: Object.fromEntries(
    [category("FOOD", "Alimentação"), category("FUN", "Lazer"), category("PET", "Pet")].map((c) => [
      c.id,
      c,
    ]),
  ),
  budgets: Object.fromEntries(
    [budget("FOOD", 100_000), budget("FUN", 20_000)].map((b) => [b.id, b]),
  ),
};

const items = [
  tx("a", "expense", 85_000, "2026-09-02", "FOOD"),
  tx("b", "expense", 35_000, "2026-09-03", "FUN"),
  tx("c", "expense", 12_000, "2026-09-04", "PET"),
  tx("d", "expense", 90_000, "2026-09-05", "FOOD", { reportState: "transfer" }),
  tx("e", "expense", 4_000, "2026-09-06", null),
];

function open(overrides: Partial<{ state: typeof state; items: typeof items }> = {}) {
  const store: BudgetsStore = {
    set: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  render(
    <BudgetsPage
      state={overrides.state ?? state}
      items={overrides.items ?? items}
      today="2026-09-20"
      store={store}
      onBack={vi.fn()}
    />,
  );
  return store;
}

describe("BudgetsPage", () => {
  it("mostra gasto, limite, restante e uso de cada categoria", () => {
    open();
    const limites = within(screen.getByRole("list", { name: "Limites" }));

    const food = limites.getByRole("progressbar", { name: "Limite de Alimentação" });
    expect(food.getAttribute("aria-valuenow")).toBe("85");
    expect(food.getAttribute("aria-valuetext")).toBe("Perto do limite: 85% usado");
    const row = food.closest("li");
    expect(row?.textContent).toContain("850,00");
    expect(row?.textContent).toContain("1.000,00");
    expect(row?.textContent).toContain("sobram");
    expect(row?.textContent).toContain("85% · perto do limite");
    // A contagem de lançamentos só aparece com a linha expandida.
    expect(row?.textContent).not.toContain("1 lançamento");
    fireEvent.click(screen.getByRole("button", { name: "Lançamentos de Alimentação" }));
    expect(row?.textContent).toContain("85% · perto do limite · 1 lançamento");
  });

  it("'sobram' e 'passou' não quebram em duas linhas, e a que passou diz do limite", () => {
    open();
    const food = screen.getByRole("progressbar", { name: "Limite de Alimentação" }).closest("li");
    const remaining = within(food as HTMLElement).getByText(/^sobram/);
    expect(remaining.className).toContain("whitespace-nowrap");
    const fun = screen.getByRole("progressbar", { name: "Limite de Lazer" }).closest("li");
    const over = within(fun as HTMLElement).getByText(/passou/);
    expect(over.className).toContain("whitespace-nowrap");
    expect(over.textContent).toMatch(/passou R\$\s?150,00 do limite/);
  });

  it("a barra do resumo só muda para a cor de aviso quando a soma passa do limite", () => {
    open();
    // 85 + 35 de 100 + 20: exatamente 100%, ainda não passou.
    expect(screen.getByTestId("summary-fill").className).toContain("bg-accent");
    cleanup();
    open({ items: [...items, tx("f", "expense", 20_000, "2026-09-07", "FOOD")] });
    expect(screen.getByTestId("summary-fill").className).toContain("bg-warning");
    expect(screen.getByText(/^116% usado/).className).toContain("text-warning-fg");
  });

  it("transferência não entra no gasto do limite", () => {
    open();
    const food = screen.getByRole("progressbar", { name: "Limite de Alimentação" }).closest("li");
    // R$ 900 de transferência ficam de fora: 85% e não 175%.
    expect(food?.textContent).toContain("85%");
  });

  it("passar do limite destaca sem bloquear: diz quanto passou", () => {
    open();
    const fun = screen.getByRole("progressbar", { name: "Limite de Lazer" });
    expect(fun.getAttribute("aria-valuenow")).toBe("100");
    expect(fun.getAttribute("aria-valuetext")).toBe("Passou do limite: 175% usado");
    expect(fun.closest("li")?.textContent).toContain("passou");
    expect(fun.closest("li")?.textContent).toContain("150,00");
  });

  it("categoria com gasto e sem limite aparece à parte, com convite", () => {
    open();
    const semMeta = within(screen.getByRole("region", { name: "Gastos sem limite" }));
    expect(semMeta.getByText("Pet")).toBeDefined();
    expect(semMeta.getByRole("button", { name: "Definir limite para Pet" })).toBeDefined();
    // "Sem categoria" aparece, mas não oferece meta.
    expect(semMeta.getByText("Sem categoria")).toBeDefined();
    expect(semMeta.queryByRole("button", { name: /Sem categoria/ })).toBeNull();
  });

  it("a linha sem limite inteira é o botão: nome e valor dentro, sem rótulo repetido", () => {
    open();
    const semMeta = within(screen.getByRole("region", { name: "Gastos sem limite" }));
    const pet = semMeta.getByRole("button", { name: "Definir limite para Pet" });

    // Nome e gasto moram dentro do botão (toque em qualquer ponto da linha) e o texto
    // "Definir meta" não repete seis vezes ocupando ~135 px da linha.
    expect(pet.textContent).toContain("Pet");
    expect(pet.textContent).toMatch(/R\$/);
    expect(pet.textContent).not.toContain("Definir limite");
    // O "+" é o convite visual de 44 px, escondido do leitor de tela (o aria-label já diz).
    const mais = pet.querySelector("[aria-hidden='true'].size-11");
    expect(mais).not.toBeNull();
    // E o inverso: a linha de "Sem categoria" não vira botão.
    expect(semMeta.getByText("Sem categoria").closest("button")).toBeNull();
  });

  it("o estado do limite vem em texto: sobram dentro, passou fora, sem depender da cor", () => {
    open();
    const food = screen.getByRole("progressbar", { name: "Limite de Alimentação" }).closest("li");
    expect(food?.textContent).toContain("sobram");
    expect(food?.getAttribute("data-level")).toBe("warning");
    const fun = screen.getByRole("progressbar", { name: "Limite de Lazer" }).closest("li");
    expect(fun?.textContent).toContain("passou");
    expect(fun?.getAttribute("data-level")).toBe("over");
  });

  it("começa recolhida e expande/recolhe os lançamentos da categoria", () => {
    open();
    const toggle = screen.getByRole("button", { name: "Lançamentos de Alimentação" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("list", { name: "Lançamentos de Alimentação" })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const list = within(screen.getByRole("list", { name: "Lançamentos de Alimentação" }));
    // Só o gasto da categoria no mês: a transferência de R$ 900 e as outras categorias ficam fora.
    expect(list.getAllByRole("listitem")).toHaveLength(1);
    expect(list.getByText("a")).toBeDefined();
    expect(list.queryByText("d")).toBeNull();
    expect(list.queryByText("b")).toBeNull();
    expect(list.getByText("2 set")).toBeDefined();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("list", { name: "Lançamentos de Alimentação" })).toBeNull();
  });

  it("mostra os 3 mais recentes e 'Ver todos (N)' abre o resto", () => {
    const many = [
      tx("m1", "expense", 1_000, "2026-09-01", "FOOD"),
      tx("m2", "expense", 1_000, "2026-09-02", "FOOD"),
      tx("m3", "expense", 1_000, "2026-09-03", "FOOD"),
      tx("m4", "expense", 1_000, "2026-09-04", "FOOD"),
      tx("m5", "expense", 1_000, "2026-08-31", "FOOD"),
    ];
    open({ items: many });
    fireEvent.click(screen.getByRole("button", { name: "Lançamentos de Alimentação" }));
    const list = () => within(screen.getByRole("list", { name: "Lançamentos de Alimentação" }));
    expect(
      list()
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringContaining("m4"),
      expect.stringContaining("m3"),
      expect.stringContaining("m2"),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Ver todos (4)" }));
    // m5 é de agosto: não é do mês selecionado.
    expect(list().getAllByRole("listitem")).toHaveLength(4);
    expect(list().queryByText("m5")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver menos" }));
    expect(list().getAllByRole("listitem")).toHaveLength(3);
  });

  it("ocultar valores esconde também o valor de cada lançamento", () => {
    hideValues.value = true;
    open();
    fireEvent.click(screen.getByRole("button", { name: "Lançamentos de Alimentação" }));
    const list = screen.getByRole("list", { name: "Lançamentos de Alimentação" });
    expect(list.textContent).not.toContain("850");
  });

  it("expandir não abre o formulário; o lápis edita", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Lançamentos de Alimentação" }));
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Editar limite de Alimentação" }));
    expect(screen.getByLabelText("Limite por mês")).toBeDefined();
  });

  it("estado vazio convida a definir a primeira limite", () => {
    open({ state: { ...state, budgets: {} }, items: [] });
    expect(
      screen.getByRole("heading", { name: "Defina quanto gastar por categoria" }),
    ).toBeDefined();
    expect(screen.queryByRole("list", { name: "Limites" })).toBeNull();
  });

  it("define a limite de uma categoria sem limite pelo convite", () => {
    const store = open();
    fireEvent.click(screen.getByRole("button", { name: "Definir limite para Pet" }));

    // A categoria já veio do convite: abre direto no limite, com a etapa 1 acessível.
    fireEvent.click(screen.getByRole("button", { name: "Etapa anterior" }));
    expect((screen.getByRole("radio", { name: "Pet" }) as HTMLInputElement).checked).toBe(true);
    // Quem já tem meta não é oferecido de novo.
    expect(screen.queryByRole("radio", { name: "Alimentação" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Próxima etapa" }));

    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "15000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));

    expect(store.set).toHaveBeenCalledWith("PET", 15_000);
  });

  it("cria um limite nova passando pelas três etapas", () => {
    const store = open();
    fireEvent.click(screen.getByRole("button", { name: "Novo limite" }));

    // O botão não trava: sem categoria o toque explica o que falta e salvar só existe na prévia.
    const continuar = screen.getByRole("button", { name: "Continuar" }) as HTMLButtonElement;
    expect(continuar.disabled).toBe(false);
    fireEvent.click(continuar);
    expect(screen.getByRole("alert").textContent).toBe("Escolha uma categoria.");
    expect(screen.queryByRole("button", { name: "Salvar limite" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Pet" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    // Sem limite também não avança, e o erro fica sob o campo, que ganha o foco.
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    const campo = screen.getByLabelText("Limite por mês");
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toBe("Informe o limite do mês.");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.getAttribute("aria-describedby")).toBe(alerta.id);
    expect(document.activeElement).toBe(campo);
    fireEvent.input(campo, { target: { value: "20000" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
    expect(store.set).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));

    expect(store.set).toHaveBeenCalledWith("PET", 20_000);
  });

  it("a grade de categorias tem três colunas em telas estreitas e quatro a partir de 414 px", () => {
    // Em quatro colunas "Transporte" e "Alimentação" viravam reticências (#172, igual à #144).
    open();
    fireEvent.click(screen.getByRole("button", { name: "Novo limite" }));

    const grade = screen.getAllByRole("radio")[0]?.closest("div.grid");
    expect(grade?.className).toContain("grid-cols-3");
    expect(grade?.className).toContain("min-[414px]:grid-cols-4");
    expect(grade?.className).not.toMatch(/(^|\s)grid-cols-4/);
  });

  it("Transferência e Investimentos não são oferecidas como categoria de limite", () => {
    const extra = [
      { ...category(defaultId("categories", "transfer"), "Transferência"), kind: "both" as const },
      {
        ...category(defaultId("categories", "investments"), "Investimentos"),
        kind: "both" as const,
      },
    ];
    open({
      state: {
        ...state,
        categories: {
          ...state.categories,
          ...Object.fromEntries(extra.map((c) => [c.id, c])),
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Novo limite" }));

    expect(screen.getByRole("radio", { name: "Pet" })).toBeDefined();
    expect(screen.queryByRole("radio", { name: "Transferência" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Investimentos" })).toBeNull();
  });

  it("gasto em Transferência sem limite não oferece Definir limite", () => {
    const transfer = defaultId("categories", "transfer");
    open({
      state: {
        ...state,
        categories: {
          ...state.categories,
          [transfer]: { ...category(transfer, "Transferência"), kind: "both" },
        },
      },
      items: [...items, tx("t", "expense", 5_000, "2026-09-07", transfer)],
    });

    const semMeta = within(screen.getByRole("region", { name: "Gastos sem limite" }));
    expect(semMeta.getByText("Transferência")).toBeDefined();
    expect(semMeta.queryByRole("button", { name: "Definir limite para Transferência" })).toBeNull();
    expect(semMeta.getByRole("button", { name: "Definir limite para Pet" })).toBeDefined();
  });

  it("limite já gravada para Transferência continua na lista de limites", () => {
    const transfer = defaultId("categories", "transfer");
    open({
      state: {
        ...state,
        categories: {
          ...state.categories,
          [transfer]: { ...category(transfer, "Transferência"), kind: "both" },
        },
        budgets: {
          ...state.budgets,
          "B-TRF": { ...budget(transfer, 30_000), id: "B-TRF" },
        },
      },
    });

    expect(
      within(screen.getByRole("list", { name: "Limites" })).getByRole("progressbar", {
        name: "Limite de Transferência",
      }),
    ).toBeDefined();
  });

  it("a prévia compara o gasto do mês com o novo limite", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Definir limite para Pet" }));
    // Pet gastou R$ 120,00 em setembro: com limite de R$ 100,00 estoura.
    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const preview = screen.getByRole("progressbar", { name: "Prévia do limite de Pet" });
    expect(preview.getAttribute("aria-valuetext")).toBe("Passou do limite: 120% usado");
    const text = preview.closest('[data-testid="budget-preview"]')?.textContent ?? "";
    expect(text).toContain("120,00");
    expect(text).toContain("100,00");
    expect(text).toContain("120%");
    expect(text).toContain("Passaria");
  });

  it("a prévia respeita ocultar valores", () => {
    hideValues.value = true;
    open();
    fireEvent.click(screen.getByRole("button", { name: "Definir limite para Pet" }));
    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const preview = screen.getByRole("progressbar", { name: "Prévia do limite de Pet" });
    const text = preview.closest('[data-testid="budget-preview"]')?.textContent ?? "";
    expect(text).not.toContain("120,00");
    expect(text).not.toContain("100,00");
  });

  it("edita a limite existente já com o valor atual e a categoria travada", () => {
    const store = open();
    fireEvent.click(screen.getByRole("button", { name: "Editar limite de Alimentação" }));

    const field = screen.getByLabelText("Limite por mês") as HTMLInputElement;
    expect(field.value).toBe("1.000,00");

    // A categoria aparece, mas só ela: não dá para trocar.
    fireEvent.click(screen.getByRole("button", { name: "Etapa anterior" }));
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Próxima etapa" }));

    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "120000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));

    expect(store.set).toHaveBeenCalledWith("FOOD", 120_000);
  });

  it("editar a limite com valor dez vezes menor avisa na prévia, sem bloquear", () => {
    const store = open();
    fireEvent.click(screen.getByRole("button", { name: "Editar limite de Alimentação" }));

    // Havia R$ 1.000,00; 10000 com a máscara de centavos é R$ 100,00.
    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const aviso = screen.getByRole("status");
    expect(aviso.textContent).toContain("dez vezes menor");
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    expect(store.set).toHaveBeenCalledWith("FOOD", 10_000);
  });

  it("editar a limite com valor próximo do atual não avisa", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Editar limite de Alimentação" }));

    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "120000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.queryByText(/dez vezes/)).toBeNull();
  });

  it("limite nova não tem valor anterior para comparar: sem aviso", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Definir limite para Pet" }));

    fireEvent.input(screen.getByLabelText("Limite por mês"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.getByRole("button", { name: "Salvar limite" })).toBeDefined();
    expect(screen.queryByText(/dez vezes/)).toBeNull();
  });

  it("o campo do limite recusa letras", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Definir limite para Pet" }));
    const field = screen.getByLabelText("Limite por mês") as HTMLInputElement;
    fireEvent.input(field, { target: { value: "12ab" } });
    expect(field.value).toBe("0,12");
  });

  it("ocultar valores esconde os números, e a barra não lê reais", () => {
    hideValues.value = true;
    open();
    const row = screen.getByRole("progressbar", { name: "Limite de Alimentação" }).closest("li");
    expect(row?.textContent).not.toContain("850");
    expect(row?.textContent).not.toContain("1.000");
    expect(
      screen
        .getByRole("progressbar", { name: "Limite de Alimentação" })
        .getAttribute("aria-valuetext"),
    ).toBe("Perto do limite: 85% usado");
  });

  it("o seletor de mês recalcula: agosto não tem gasto", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    const food = screen.getByRole("progressbar", { name: "Limite de Alimentação" });
    expect(food.getAttribute("aria-valuenow")).toBe("0");
    expect(screen.queryByRole("region", { name: "Gastos sem limite" })).toBeNull();
  });
});
