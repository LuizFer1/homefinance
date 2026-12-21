import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { card, purchase } from "../../domain/cards/fixtures.fake";
import type { AppState } from "../../domain/model/app-state";
import { category } from "../../domain/model/books.fake";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { adjustment, movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { hideValues } from "../privacy/privacy";
import { HomePage } from "./home-page";

afterEach(cleanup);

function renderHome(
  parts: Parameters<typeof stateOf>[0],
  extra: {
    onAdjustBalance?: () => void;
    profile?: User | null;
    methods?: AppState["paymentMethods"];
    categories?: AppState["categories"];
    staleSync?: string;
  } = {},
) {
  const state: AppState = {
    ...stateOf(parts),
    paymentMethods: extra.methods ?? {},
    categories: extra.categories ?? {},
  };
  const items = Object.values(state.transactions);
  render(
    <HomePage
      items={items}
      state={state}
      profile={extra.profile ?? null}
      today="2026-09-20"
      hour={10}
      onCompose={vi.fn()}
      onImport={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={vi.fn()}
      onOpenProfile={vi.fn()}
      onAdjustBalance={extra.onAdjustBalance}
      staleSync={extra.staleSync}
    />,
  );
}

/** O Intl separa "R$" e o valor com espaço não separável. */
const text = (id: string) => screen.getByTestId(id).textContent?.replace(/ /g, " ");

const salary = tx("salario", "income", 600_000, "2026-09-05");
const goal = reserve("viagem");

describe("HomePage · saudação (INI-7)", () => {
  const luiz: User = {
    ...ALIVE,
    id: "01J9F3K2M7QX8YB4TVWZ0DCEHU",
    name: "Luiz Fernando",
    color: "teal",
    avatar: null,
  };

  it("o periodo e o nome ficam em linhas proprias, e o texto lido segue inteiro", () => {
    renderHome({}, { profile: luiz });

    const titulo = screen.getByTestId("greeting");
    const [periodo, nome] = Array.from(titulo.children);
    expect(periodo?.textContent).toBe("Bom dia, ");
    expect(periodo?.className).toContain("block");
    expect(nome?.textContent).toBe("Luiz Fernando");
    expect(nome?.className).toContain("line-clamp-2");
    expect(titulo.textContent).toBe("Bom dia, Luiz Fernando");
  });

  it("sem perfil so o periodo, sem virgula solta", () => {
    renderHome({});

    expect(screen.getByTestId("greeting").textContent).toBe("Bom dia");
  });
});

describe("HomePage com reservas", () => {
  it("desconta o guardado do disponível e não cita reserva em lugar nenhum", () => {
    renderHome({
      transactions: [salary],
      reserves: [goal],
      movements: [movement("m1", "viagem", 110_000, "2026-09-10")],
    });
    expect(screen.getByText("Podemos gastar")).toBeDefined();
    expect(screen.getByTestId("total-balance").textContent).toContain("4.900");
    expect(document.body.textContent).not.toMatch(/reserva/i);
  });
});

describe("HomePage · cartão a pagar", () => {
  const nu = card("NU");
  const buy = purchase("compra", "NU", "2026-09-19", 8_500);

  it("a compra no cartão sai do disponível na hora, e a linha explica quanto", () => {
    renderHome({ transactions: [salary, buy] }, { methods: { NU: nu } });
    expect(screen.getByTestId("total-balance").textContent).toContain("5.915");
    expect(text("card-debt")).toBe("Já descontados R$ 85,00 do cartão a pagar");
  });

  it("sem compra no cartão a linha não aparece", () => {
    renderHome({ transactions: [salary] }, { methods: { NU: nu } });
    expect(screen.queryByTestId("card-debt")).toBeNull();
  });
});

describe("HomePage · ainda vem", () => {
  const ipva = tx("ipva", "expense", 100_000, "2026-10-20", null, { description: "IPVA" });

  it("lançamento futuro não mexe no disponível, sai da lista e fica numa linha própria", () => {
    renderHome({ transactions: [salary, ipva] });
    expect(screen.getByTestId("total-balance").textContent).toContain("6.000");
    expect(text("coming-up")).toBe("Ainda vem · 1 lançamento−R$ 1.000,00");
    expect(screen.queryByText("IPVA")).toBeNull();
    fireEvent.click(screen.getByTestId("coming-up"));
    expect(screen.getByText("IPVA")).toBeDefined();
  });
});

describe("HomePage · gastamos no mês", () => {
  const categories = Object.fromEntries(
    ["Mercado", "Compras", "Contas", "Pets"].map((name) => [name, category(name, { name })]),
  );

  it("total do mês e as três maiores categorias, da maior para a menor", () => {
    renderHome(
      {
        transactions: [
          salary,
          tx("1", "expense", 1_000, "2026-09-08", "Pets"),
          tx("2", "expense", 50_000, "2026-09-08", "Mercado"),
          tx("3", "expense", 20_000, "2026-09-08", "Contas"),
          tx("4", "expense", 30_000, "2026-09-08", "Compras"),
        ],
      },
      { categories },
    );
    expect(screen.getByTestId("month-expense").textContent).toContain("1.010,00");
    expect(text("month-income")).toBe("R$ 6.000,00");
    expect(
      screen.getAllByTestId("top-category").map((row) => row.textContent?.replace(/\s/g, " ")),
    ).toEqual(["MercadoR$ 500,00", "ComprasR$ 300,00", "ContasR$ 200,00"]);
  });

  it("com Ocultar valores nenhum número aparece", () => {
    hideValues.value = true;
    try {
      renderHome(
        { transactions: [salary, tx("2", "expense", 50_000, "2026-09-08", "Mercado")] },
        { categories },
      );
      expect(screen.getByRole("region", { name: /Resumo de/ }).textContent).not.toMatch(/\d/);
    } finally {
      hideValues.value = false;
    }
  });

  it("avisa quanto do mês tem data futura", () => {
    renderHome({ transactions: [salary, tx("5", "expense", 7_000, "2026-09-28")] });
    expect(text("month-future")).toBe("Inclui R$ 70,00 com data futura");
  });
});

describe("HomePage · última sincronização", () => {
  it("só aparece quando está atrasada", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByTestId("stale-sync")).toBeNull();
    cleanup();
    renderHome({ transactions: [salary] }, { staleSync: "18 set." });
    expect(text("stale-sync")).toBe("Última sincronização: 18 set.");
  });
});

describe("HomePage · comparação com o mês anterior", () => {
  const lunch = (id: string, minor: number, date: string) => tx(id, "expense", minor, date);

  it("diz quanto a despesa está abaixo do mês anterior, no mesmo dia", () => {
    renderHome({
      transactions: [lunch("a", 10_000, "2026-08-10"), lunch("b", 8_000, "2026-09-10")],
    });
    expect(text("month-comparison")).toBe("Despesas 20% abaixo de agosto, no mesmo dia");
  });

  it("diz acima quando gastou mais", () => {
    renderHome({
      transactions: [lunch("a", 10_000, "2026-08-10"), lunch("b", 15_000, "2026-09-10")],
    });
    expect(text("month-comparison")).toBe("Despesas 50% acima de agosto, no mesmo dia");
  });

  it("some no primeiro mês, sem histórico", () => {
    renderHome({ transactions: [lunch("b", 15_000, "2026-09-10")] });
    expect(screen.queryByTestId("month-comparison")).toBeNull();
  });

  it("a porcentagem continua visível com os valores ocultos", () => {
    hideValues.value = true;
    renderHome({
      transactions: [lunch("a", 10_000, "2026-08-10"), lunch("b", 8_000, "2026-09-10")],
    });
    expect(text("month-comparison")).toContain("20%");
    hideValues.value = false;
  });

  it("o cabeçalho traz o botão de tema", () => {
    renderHome({ transactions: [salary] });
    expect(screen.getByRole("button", { name: /Mudar para o tema/ })).toBeDefined();
  });
});

describe("HomePage com ajuste de saldo", () => {
  it("o ajuste entra no saldo total e fica fora da renda e da despesa do mês", () => {
    renderHome({
      transactions: [salary, tx("mercado", "expense", 100_000, "2026-09-08")],
      adjustments: [adjustment("a1", 250_000, "2026-09-12")],
    });
    expect(screen.getByTestId("total-balance").textContent).toContain("7.500");
    const resumo = screen.getByRole("region", { name: /Resumo de/ }).textContent;
    expect(resumo).toContain("6.000");
    expect(resumo).toContain("1.000");
    cleanup();

    renderHome({ transactions: [salary, tx("mercado", "expense", 100_000, "2026-09-08")] });
    expect(screen.getByTestId("total-balance").textContent).toContain("5.000");
    expect(screen.getByRole("region", { name: /Resumo de/ }).textContent).toBe(resumo);
  });

  it("a ação Ajustar saldo só aparece com o gancho e o aciona", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByRole("button", { name: "Ajustar saldo" })).toBeNull();
    cleanup();

    const onAdjustBalance = vi.fn();
    renderHome({ transactions: [salary] }, { onAdjustBalance });
    fireEvent.click(screen.getByRole("button", { name: "Ajustar saldo" }));
    expect(onAdjustBalance).toHaveBeenCalledTimes(1);
  });
});

describe("HomePage: A confirmar", () => {
  const luz = tx("luz", "expense", 20_000, "2026-12-10", null, {
    description: "Conta de luz",
    estimated: true,
  });

  it("o link Confirmar tem alvo de 44 px e o mês vem como 'Dez 2026'", () => {
    renderHome({ transactions: [luz] });

    const link = screen.getByRole("button", { name: "Confirmar Conta de luz" });
    // 31 px de altura não eram alvo de toque; `min-h-11` são os 44 px.
    expect(link.className).toContain("min-h-11");
    const bloco = screen.getByRole("region", { name: "A confirmar" });
    expect(bloco.textContent).toContain("Dez 2026");
    expect(bloco.textContent).not.toContain("dez/2026");
  });
});

describe("HomePage · movimento", () => {
  const spend = (id: string, minor: number, category: string | null = null) =>
    tx(id, "expense", minor, "2026-09-20", category);
  const categories = {
    M: category("M", { name: "Mercado" }),
    P: category("P", { name: "Pets" }),
  };

  /** Devolve um "gravou": a mesma tela com outros lançamentos. */
  function mount(first: Transaction[], freshId: string | null = null, live = true) {
    const view = (rows: Transaction[], fresh: string | null, on = live) => (
      <HomePage
        live={on}
        items={rows}
        state={{ ...stateOf({ transactions: rows }), categories }}
        profile={null}
        today="2026-09-20"
        hour={10}
        freshId={fresh}
        onCompose={vi.fn()}
        onImport={vi.fn()}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onOpenProfile={vi.fn()}
      />
    );
    const { rerender } = render(view(first, freshId));
    return (rows: Transaction[], fresh: string | null = null, on = live) =>
      rerender(view(rows, fresh, on));
  }
  const change = () => screen.getByTestId("total-balance").parentElement?.dataset.change;
  afterEach(() => {
    hideValues.value = false;
  });

  it("o saldo não anima ao abrir; depois diz para que lado mudou", () => {
    const update = mount([salary]);
    expect(change()).toBeUndefined();
    update([salary, spend("a", 1_000)]);
    expect(change()).toBe("down");
    update([salary]);
    expect(change()).toBe("up");
  });

  it("antes do boot absorve as mudanças sem animar; depois, o sync que chega anima", () => {
    const rows = [salary, spend("a", 1_000, "M"), spend("b", 3_000, "P")];
    const update = mount(rows, null, false);
    update([...rows, spend("c", 6_000, "M")], null, false);
    expect(change()).toBeUndefined();
    expect(document.querySelectorAll("[data-grow]")).toHaveLength(0);
    update([...rows, spend("c", 6_000, "M")], null, true);
    expect(change()).toBeUndefined();
    update([...rows, spend("c", 6_000, "M"), spend("d", 500, "P")], null, true);
    expect(change()).toBe("down");
    expect(document.querySelectorAll("[data-grow]").length).toBeGreaterThan(0);
  });

  it("com valores ocultos não anima, nem guarda o movimento para quando mostrar", () => {
    const update = mount([salary]);
    act(() => {
      hideValues.value = true;
    });
    update([salary, spend("a", 1_000)]);
    expect(change()).toBeUndefined();
    act(() => {
      hideValues.value = false;
    });
    expect(change()).toBeUndefined();
  });

  it("ocultar e mostrar não repete o movimento que já tocou", () => {
    const update = mount([salary]);
    update([salary, spend("a", 1_000)]);
    act(() => {
      hideValues.value = true;
    });
    act(() => {
      hideValues.value = false;
    });
    expect(change()).toBeUndefined();
  });

  it("as barras só crescem quando a fatia muda, a partir do tamanho anterior", () => {
    const rows = [salary, spend("a", 1_000, "M"), spend("b", 3_000, "P")];
    const grown = () => document.querySelectorAll("[data-grow]").length;
    const update = mount(rows);
    expect(grown()).toBe(0);
    update([...rows, spend("c", 6_000, "M")]);
    expect(grown()).toBe(2);
    const first = screen.getAllByTestId("top-category")[0];
    expect(first?.textContent).toContain("Mercado");
    const bar = first?.querySelector<HTMLElement>("[data-grow]");
    expect(bar?.style.getPropertyValue("--hf-from")).toBe("translateX(-75%)");
    expect(bar?.style.transform).toMatch(/^translateX\(-30(\.0+\d*)?%\)$/);
  });

  it("a contagem da lista não inclui o que ainda vem", () => {
    mount([salary, spend("a", 1_000), tx("f", "expense", 2_000, "2026-09-28")]);
    expect(screen.getByText("2 lançamentos")).toBeDefined();
  });

  it("só o recém-salvo recebe a marca na lista", () => {
    const update = mount([salary, spend("a", 1_000)]);
    expect(document.querySelector("[data-fresh]")).toBeNull();
    update([salary, spend("a", 1_000), spend("b", 2_000)], "b");
    const marked = document.querySelectorAll("[data-fresh]");
    expect(marked).toHaveLength(1);
    expect(marked[0]?.textContent).toContain("20,00");
  });
});
