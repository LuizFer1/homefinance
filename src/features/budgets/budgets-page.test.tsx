import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { useState } from "preact/hooks";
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
  vi.useRealTimers();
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
  it("nome da categoria aparece inteiro mesmo ao lado de R$ 1.000.000,00", () => {
    open({ items: [tx("a", "expense", 100_000_000, "2026-09-02", "FOOD")] });
    const row = screen.getByRole("button", { name: "Lançamentos de Alimentação" });
    const name = within(row).getByText("Alimentação");
    expect(name.className).not.toContain("truncate");
    // Sem lugar para os dois na mesma linha, o valor desce em vez de o nome virar "Alim…".
    expect(name.parentElement?.className).toContain("flex-wrap");
  });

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
    const semMeta = within(screen.getByRole("region", { name: "Sem limite" }));
    expect(semMeta.getByText("Pet")).toBeDefined();
    expect(semMeta.getByRole("button", { name: "Definir limite para Pet" })).toBeDefined();
    // "Sem categoria" aparece, mas não oferece meta.
    expect(semMeta.getByText("Sem categoria")).toBeDefined();
    expect(semMeta.queryByRole("button", { name: /Sem categoria/ })).toBeNull();
  });

  it("a linha sem limite inteira é o botão: nome e valor dentro, sem rótulo repetido", () => {
    open();
    const semMeta = within(screen.getByRole("region", { name: "Sem limite" }));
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

  const campo = () => screen.getByLabelText("Limite por mês") as HTMLInputElement;
  const abrir = (nome: string) => fireEvent.click(screen.getByRole("button", { name: nome }));
  const digitar = (value: string) => fireEvent.input(campo(), { target: { value } });
  const salvar = () => fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));

  it("define o limite na própria linha, sem sheet", () => {
    const store = open();
    abrir("Definir limite para Pet");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(campo().closest("li")?.textContent).toContain("Pet");
    digitar("15000");
    salvar();
    expect(store.set).toHaveBeenCalledWith("PET", 15_000);
  });

  it("categoria sem gasto no mês também está na lista, depois das com gasto", () => {
    const store = open({
      state: {
        ...state,
        categories: { ...state.categories, CASA: category("CASA", "Casa") },
      },
    });
    const semLimite = within(screen.getByRole("region", { name: "Sem limite" }));
    expect(semLimite.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      expect.stringContaining("Pet"),
      expect.stringContaining("Sem categoria"),
      expect.stringMatching(/Casa.*Sem gasto em set/),
    ]);
    abrir("Definir limite para Casa");
    expect(screen.getByText("Nada gasto em setembro.")).toBeDefined();
    digitar("5000");
    salvar();
    expect(store.set).toHaveBeenCalledWith("CASA", 5_000);
  });

  it("uma linha aberta por vez: abrir um editor fecha o outro, e a lista de lançamentos também", () => {
    open();
    abrir("Lançamentos de Alimentação");
    abrir("Editar limite de Alimentação");
    expect(screen.queryByRole("list", { name: "Lançamentos de Alimentação" })).toBeNull();
    abrir("Definir limite para Pet");
    expect(screen.getAllByLabelText("Limite por mês")).toHaveLength(1);
    expect(campo().closest("li")?.textContent).toContain("Pet");
    // Tocar de novo na mesma linha fecha.
    abrir("Definir limite para Pet");
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
  });

  it("sem valor o botão não desabilita: mostra o erro e leva o foco ao campo", () => {
    const store = open();
    abrir("Definir limite para Pet");
    const botao = screen.getByRole("button", { name: "Salvar limite" }) as HTMLButtonElement;
    botao.focus();
    fireEvent.click(botao);
    expect(botao.disabled).toBe(false);
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toBe("Informe o limite do mês.");
    expect(campo().getAttribute("aria-describedby")).toContain(alerta.id);
    expect(document.activeElement).toBe(campo());
    expect(store.set).not.toHaveBeenCalled();
    digitar("20000");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("falha ao gravar mantém o editor, com o motivo e o que foi digitado", async () => {
    const store = open();
    vi.mocked(store.set).mockRejectedValue(new Error("QuotaExceededError"));
    abrir("Definir limite para Pet");
    digitar("20000");
    salvar();
    expect((await screen.findByRole("alert")).textContent).toContain("Não há espaço livre");
    expect(campo().value).toBe("200,00");
    await waitFor(() => expect(document.activeElement).toBe(campo()));
  });

  it("Esc fecha sem gravar e devolve o foco ao lápis", async () => {
    const store = open();
    abrir("Editar limite de Alimentação");
    fireEvent.keyDown(campo(), { key: "Escape" });
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
    expect(store.set).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Editar limite de Alimentação" }),
      ),
    );
  });

  it("trocar de mês: o conteúdo entra pelo lado, o seletor fica, e o editor fecha", () => {
    open();
    const tela = () => document.querySelector(".hf-screen");
    expect(tela()?.getAttribute("data-dir")).toBeNull();
    abrir("Editar limite de Alimentação");
    const seta = screen.getByRole("button", { name: "Mês anterior" });
    expect(tela()?.contains(seta)).toBe(false);
    seta.focus();
    fireEvent.click(seta);
    expect(tela()?.getAttribute("data-dir")).toBe("back");
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
    // O foco segue na seta: quem anda pelo teclado continua de onde estava.
    expect(document.activeElement).toBe(seta);
    fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(tela()?.getAttribute("data-dir")).toBe("next");
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
  });

  it("embutido, sem o cabeçalho, ainda diz que o limite vale todo mês", () => {
    const store = { set: vi.fn(), remove: vi.fn() };
    render(<BudgetsPage embedded state={state} items={items} today="2026-09-20" store={store} />);
    expect(screen.getByText("O limite vale todo mês")).toBeDefined();
    cleanup();
    open();
    expect(screen.queryByText("O limite vale todo mês")).toBeNull();
  });

  it("o + leva o foco à primeira linha sem limite, e some quando todas têm", () => {
    open();
    abrir("Novo limite");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Definir limite para Pet" }),
    );
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();

    cleanup();
    open({
      state: { ...state, budgets: { ...state.budgets, "B-PET": budget("PET", 1_000) } },
    });
    expect(screen.queryByRole("button", { name: "Novo limite" })).toBeNull();
  });

  /** Página com a store ligada ao estado: a categoria muda de seção de verdade. */
  function abrirViva() {
    function Viva() {
      const [current, setCurrent] = useState(state);
      const store: BudgetsStore = {
        set: async (id, limitMinor) => {
          setCurrent((now) => ({
            ...now,
            budgets: { ...now.budgets, [`B-${id}`]: budget(id, limitMinor) },
          }));
          await new Promise((resolve) => setTimeout(resolve, 5));
        },
        remove: async (id) => {
          setCurrent((now) => ({
            ...now,
            budgets: Object.fromEntries(
              Object.entries(now.budgets).filter(([key]) => key !== `B-${id}`),
            ),
          }));
          await new Promise((resolve) => setTimeout(resolve, 5));
        },
      };
      return (
        <BudgetsPage
          state={current}
          items={items}
          today="2026-09-20"
          store={store}
          onBack={vi.fn()}
        />
      );
    }
    render(<Viva />);
  }

  it("definir e remover mudam a categoria de seção e levam o foco à linha nova", async () => {
    abrirViva();
    abrir("Definir limite para Pet");
    digitar("20000");
    salvar();
    // A categoria muda de seção antes de a gravação responder: o editor não reabre lá.
    await screen.findByRole("button", { name: "Lançamentos de Pet" });
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Lançamentos de Pet" }),
      ),
    );

    abrir("Editar limite de Pet");
    abrir("Remover limite");
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Definir limite para Pet" }),
      ),
    );
    expect(screen.queryByLabelText("Limite por mês")).toBeNull();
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

    expect(screen.getByRole("button", { name: "Definir limite para Pet" })).toBeDefined();
    expect(screen.queryByText("Transferência")).toBeNull();
    expect(screen.queryByText("Investimentos")).toBeNull();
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

    const semMeta = within(screen.getByRole("region", { name: "Sem limite" }));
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

  it("a frase compara o gasto do mês mostrado com o valor digitado", () => {
    open();
    abrir("Definir limite para Pet");
    expect(screen.getByText(/120,00 gastos em setembro\.$/)).toBeDefined();
    digitar("10000");
    expect(screen.getByText(/120,00 gastos em setembro, 120% desse limite\.$/)).toBeDefined();
  });

  it("ocultar valores: nem o gasto, nem a porcentagem, nem o limite atual no campo", () => {
    hideValues.value = true;
    open();
    abrir("Editar limite de Alimentação");
    expect(campo().value).toBe("");
    expect(screen.queryByRole("button", { name: "Remover limite" })).not.toBeNull();
    vi.useFakeTimers();
    digitar("10000");
    act(() => void vi.advanceTimersByTime(1_000));
    // "dez vezes menor" entregaria a ordem de grandeza do limite escondido.
    expect(screen.queryByText(/dez vezes/)).toBeNull();
    vi.useRealTimers();
    const frase = screen.getByText(/gastos em setembro/).textContent ?? "";
    expect(frase).not.toContain("850");
    expect(frase).not.toContain("%");
  });

  it("muda o limite existente, partindo do valor atual", () => {
    const store = open();
    abrir("Editar limite de Alimentação");
    expect(campo().value).toBe("1.000,00");
    digitar("120000");
    expect(screen.queryByText(/dez vezes/)).toBeNull();
    salvar();
    expect(store.set).toHaveBeenCalledWith("FOOD", 120_000);
  });

  it("remove em um toque; categoria sem limite não oferece remover", () => {
    const store = open();
    abrir("Editar limite de Alimentação");
    abrir("Remover limite");
    expect(store.remove).toHaveBeenCalledWith("FOOD");

    abrir("Definir limite para Pet");
    expect(screen.queryByRole("button", { name: "Remover limite" })).toBeNull();
  });

  it("valor dez vezes menor avisa na linha, sem bloquear; limite novo não compara", () => {
    const store = open();
    abrir("Editar limite de Alimentação");
    // Havia R$ 1.000,00; 10000 com a máscara de centavos é R$ 100,00.
    vi.useFakeTimers();
    digitar("10000");
    // No meio da digitação não: o aviso empurraria o "Salvar" a cada tecla.
    expect(screen.queryByText(/dez vezes/)).toBeNull();
    act(() => void vi.advanceTimersByTime(700));
    const aviso = screen.getByRole("status");
    expect(aviso.textContent).toContain("dez vezes menor");
    // Abaixo dos botões: surgir não pode mover o "Salvar" sob o dedo.
    const remover = screen.getByRole("button", { name: "Remover limite" });
    expect(remover.compareDocumentPosition(aviso)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    digitar("100000");
    expect(screen.queryByText(/dez vezes/)).toBeNull();
    digitar("10000");
    vi.useRealTimers();
    salvar();
    expect(store.set).toHaveBeenCalledWith("FOOD", 10_000);

    abrir("Definir limite para Pet");
    digitar("5");
    expect(screen.queryByText(/dez vezes/)).toBeNull();
  });

  it("gravação que termina depois de abrir outra linha não a fecha nem leva o foco", async () => {
    const store = open();
    let gravou = () => {};
    vi.mocked(store.set).mockReturnValue(
      new Promise((resolve) => {
        gravou = resolve;
      }),
    );
    abrir("Editar limite de Alimentação");
    digitar("120000");
    salvar();
    abrir("Definir limite para Pet");
    await act(async () => gravou());
    expect(screen.getByRole("form", { name: "Limite de Pet" })).toBeDefined();
    expect(document.activeElement).toBe(campo());
  });

  it("falha ao gravar diz o motivo só no campo e mantém o editor à vista", async () => {
    const store: BudgetsStore = {
      set: vi.fn().mockRejectedValue(new Error("QuotaExceededError")),
      remove: vi.fn(),
    };
    const onDismissGlobalError = vi.fn();
    render(
      <BudgetsPage
        state={state}
        items={items}
        today="2026-09-20"
        store={store}
        onBack={vi.fn()}
        onDismissGlobalError={onDismissGlobalError}
      />,
    );
    abrir("Definir limite para Pet");
    digitar("20000");
    const form = screen.getByRole("form", { name: "Limite de Pet" });
    const scroll = vi.fn();
    form.scrollIntoView = scroll;
    salvar();
    expect((await screen.findByRole("alert")).textContent).toContain("Não há espaço livre");
    expect(onDismissGlobalError).toHaveBeenCalledOnce();
    await waitFor(() => expect(scroll).toHaveBeenCalledWith({ block: "nearest" }));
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
    const semLimite = screen.getByRole("region", { name: "Sem limite" });
    expect(semLimite.textContent).toContain("Sem gasto em ago");
    expect(semLimite.textContent).not.toContain("Sem categoria");
  });
});
