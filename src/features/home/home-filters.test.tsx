import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { NO_FILTERS } from "../../domain/projections/filter";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { FilterRow } from "../transactions/filter-row";
import { HomePage } from "./home-page";

afterEach(cleanup);

const CAT = "cat-alimentacao";
const SAUDE = "cat-saude";
const PAGAMENTO = "cat-pagamento";

const state = {
  ...stateOf({
    transactions: [
      tx("a", "expense", 1_000, "2026-09-05", CAT, { description: "Padária Pão Quente" }),
      tx("b", "expense", 2_000, "2026-09-06", null, { description: "Mercado" }),
      tx("c", "income", 9_000, "2026-09-07", null, { description: "Salário" }),
      tx("d", "expense", 500, "2026-09-08", CAT, {
        description: "Padaria do Zé",
        reportState: "hidden",
      }),
    ],
  }),
  categories: {
    [SAUDE]: {
      ...ALIVE,
      id: SAUDE,
      name: "Saúde",
      icon: "heart",
      color: "rose" as const,
      kind: "expense" as const,
    },
    [PAGAMENTO]: {
      ...ALIVE,
      id: PAGAMENTO,
      name: "Pagamento",
      icon: "briefcase",
      color: "emerald" as const,
      kind: "income" as const,
    },
    [CAT]: {
      ...ALIVE,
      id: CAT,
      name: "Alimentação",
      icon: "utensils",
      color: "sky" as const,
      kind: "expense" as const,
    },
  },
};

function renderHome(items = Object.values(state.transactions), users: User[] = []) {
  render(
    <HomePage
      items={items}
      state={{ ...state, users: Object.fromEntries(users.map((user) => [user.id, user])) }}
      profile={null}
      today="2026-09-20"
      hour={10}
      onCompose={vi.fn()}
      onImport={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={vi.fn()}
      onOpenProfile={vi.fn()}
    />,
  );
}

/** A busca fica recolhida na lupa: abre o campo (se ainda fechado) e digita. */
const search = (value: string) => {
  const toggle = screen.queryByRole("button", { name: "Abrir busca" });
  if (toggle !== null) fireEvent.click(toggle);
  fireEvent.input(screen.getByLabelText("Buscar lançamentos"), { target: { value } });
};

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
/** Abre um filtro da fileira e toca na opção: aplica na hora. */
const filterBy = (filter: string, option: string) => {
  if (screen.queryByRole("button", { name: "Categoria" }) === null) tap(/^Filtros/);
  tap(filter);
  fireEvent.click(
    within(screen.getByRole("group", { name: filter })).getByRole("button", { name: option }),
  );
};

const rows = () => screen.queryAllByRole("button", { name: /^Editar / }).map((b) => b.textContent);

describe("busca na Início", () => {
  it("sem filtro mostra o mês e todas as linhas", () => {
    renderHome();
    expect(screen.getByRole("region", { name: /Resumo de/ })).toBeDefined();
    expect(screen.queryByRole("region", { name: "Resultado do filtro" })).toBeNull();
    expect(rows()).toHaveLength(4);
  });

  it("'padaria' acha 'Padária' e 'Padaria', e o selo do oculto continua na linha", () => {
    renderHome();
    search("padaria");

    expect(rows()).toHaveLength(2);
    expect(screen.getByText("Oculto")).toBeDefined();
  });

  it("o saldo do filtro soma só o que conta e troca o resumo do mês", () => {
    renderHome();
    search("padaria");

    const summary = screen.getByRole("region", { name: "Resultado do filtro" });
    expect(within(summary).getByText("Saldo do filtro")).toBeDefined();
    // R$ 10 da primeira; os R$ 5 do oculto ficam fora.
    expect(screen.getByTestId("filter-balance").textContent).toContain("10,00");
    expect(summary.textContent).toContain("2 lançamentos");
    expect(screen.queryByRole("region", { name: /Resumo de/ })).toBeNull();
  });

  it("sem resultado da busca a mensagem culpa a busca, e limpar devolve a lista", () => {
    renderHome();
    search("xyz");

    // Sem nenhum filtro: culpar "esses filtros" confundia quem só digitou.
    expect(screen.getByRole("heading", { name: "Nada com “xyz”" })).toBeDefined();
    expect(screen.queryByText(/esses filtros/)).toBeNull();
    expect(screen.queryByText("Nenhum lançamento ainda")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Buscar lançamentos"));
    expect(rows()).toHaveLength(4);
    expect(screen.queryByRole("heading", { name: "Nada com “xyz”" })).toBeNull();
  });

  it("sem resultado dos filtros a mensagem culpa os filtros", () => {
    renderHome();
    // Receita sem lançamento nesta categoria: o recorte esvazia a lista.
    filterBy("Categoria", "Pagamento");

    expect(screen.getByRole("heading", { name: "Nada com esses filtros" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Limpar filtros" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Limpar busca" })).toBeNull();

    // O botão some: o foco vai para a fileira, que continua aberta.
    tap("Limpar filtros");
    expect(rows()).toHaveLength(4);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Categoria" }));
  });

  it("com busca e filtros juntos a mensagem cita os dois", () => {
    renderHome();
    filterBy("Tipo", "Receitas");
    search("xyz");

    expect(screen.getByRole("heading", { name: "Nada com “xyz” e esses filtros" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Limpar busca e filtros" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Categoria" }));
    expect(rows()).toHaveLength(4);
  });

  it("o título diz quantos sobraram: '2 de 4 lançamentos', e sem recorte só o total", () => {
    renderHome();
    expect(screen.getByText("4 lançamentos")).toBeDefined();

    search("padaria");

    expect(screen.getByText("2 de 4 lançamentos")).toBeDefined();
    expect(screen.queryByText(/Filtrados de/)).toBeNull();
  });

  it("com contagens de três dígitos a legenda perde o substantivo, para caber na coluna do título", () => {
    // 1234 lançamentos, 100 deles com "padaria": "100 de 1234 lançamentos" não cabe em 128px.
    const muitos = Array.from({ length: 1_234 }, (_, i) =>
      tx(`m${i}`, "expense", 100, "2026-09-05", CAT, {
        description: i < 100 ? `Padaria ${i}` : `Mercado ${i}`,
      }),
    );
    renderHome(muitos);
    expect(screen.getByText("1234 lançamentos")).toBeDefined();

    search("padaria");

    expect(screen.getByText("100 de 1234")).toBeDefined();
    expect(screen.queryByText(/100 de 1234 lançamentos/)).toBeNull();
  });

  it("sem lançamento algum não mostra a busca: vale o estado vazio", () => {
    renderHome([]);
    expect(screen.queryByLabelText("Buscar lançamentos")).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir busca" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Nenhum lançamento ainda" })).toBeDefined();
  });

  it("a busca começa recolhida na lupa e abre o campo com foco ao tocar", () => {
    renderHome();
    expect(screen.queryByLabelText("Buscar lançamentos")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Abrir busca" }));

    const field = screen.getByLabelText("Buscar lançamentos");
    expect(document.activeElement).toBe(field);
    expect(screen.getByRole("button", { name: "Fechar busca" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("fechar a busca com texto limpa o filtro e devolve a lista inteira", () => {
    renderHome();
    search("padaria");
    expect(rows()).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Fechar busca" }));

    expect(screen.queryByLabelText("Buscar lançamentos")).toBeNull();
    expect(rows()).toHaveLength(4);
  });
});

describe("importar na Início", () => {
  function renderWith(items: Transaction[], onImport = vi.fn()) {
    render(
      <HomePage
        items={items}
        state={state}
        profile={null}
        today="2026-09-20"
        hour={10}
        onCompose={vi.fn()}
        onImport={onImport}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );
    return onImport;
  }

  it("com lançamentos é um ícone ao lado de Filtros, sem a faixa de largura inteira", () => {
    const onImport = renderWith(Object.values(state.transactions));

    expect(screen.queryByText("Importar fatura ou extrato")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Importar fatura ou extrato" }));
    expect(onImport).toHaveBeenCalledOnce();
  });

  it("sem lançamentos a faixa de largura inteira continua, à vista de quem começa", () => {
    const onImport = renderWith([]);

    fireEvent.click(screen.getByRole("button", { name: "Importar fatura ou extrato" }));
    expect(onImport).toHaveBeenCalledOnce();
    expect(screen.getByText("Importar fatura ou extrato")).toBeDefined();
  });
});

describe("filtros", () => {
  const user = (id: string, name: string): User => ({
    ...ALIVE,
    id,
    name,
    color: "sky",
    avatar: null,
  });

  it("nasce recolhida; o ícone abre e fecha a fileira, sem sheet", () => {
    renderHome();
    const icone = screen.getByRole("button", { name: "Filtros" });
    expect(icone.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "Categoria" })).toBeNull();

    fireEvent.click(icone);
    expect(icone.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Categoria" })).toBeDefined();
    // Sem filtro ativo não há o que limpar.
    expect(screen.queryByRole("button", { name: "Limpar" })).toBeNull();

    fireEvent.click(icone);
    expect(screen.queryByRole("button", { name: "Categoria" })).toBeNull();
  });

  it("escolher aplica na hora, recolhe as opções e o botão passa a mostrar o valor", async () => {
    renderHome();
    filterBy("Categoria", "Alimentação");

    expect(rows()).toHaveLength(2);
    expect(screen.queryByRole("group", { name: "Categoria" })).toBeNull();
    const botao = screen.getByRole("button", { name: "Categoria: Alimentação" });
    expect(botao.textContent).toBe("Alimentação");
    // A opção tocada saiu da tela: o foco volta ao botão do filtro.
    await waitFor(() => expect(document.activeElement).toBe(botao));
  });

  it("uma lista de opções por vez, e tocar no mesmo botão fecha", () => {
    renderHome();
    tap("Filtros");
    tap("Categoria");
    tap("Tipo");
    expect(screen.queryByRole("group", { name: "Categoria" })).toBeNull();
    expect(screen.getByRole("group", { name: "Tipo" })).toBeDefined();
    tap("Tipo");
    expect(screen.queryByRole("group", { name: "Tipo" })).toBeNull();
  });

  it("combina filtros e remove um a um pelo ×, sem sumir com a fileira", () => {
    renderHome();
    filterBy("Tipo", "Despesas");
    expect(rows()).toHaveLength(3);
    filterBy("Categoria", "Alimentação");
    expect(rows()).toHaveLength(2);

    tap("Remover filtro Despesas");
    expect(screen.queryByRole("button", { name: "Remover filtro Despesas" })).toBeNull();
    tap("Remover filtro Alimentação");
    expect(rows()).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Categoria" })).toBeDefined();
  });

  it("com filtro ativo o ícone não esconde a fileira: leva o foco a ela", () => {
    renderHome();
    filterBy("Tipo", "Despesas");
    tap("Filtros (1 ativos)");
    const icone = screen.getByRole("button", { name: "Filtros (1 ativos)" });
    expect(icone.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Categoria" }));
  });

  it("com tipo escolhido só as categorias dele são oferecidas", () => {
    renderHome();
    filterBy("Tipo", "Despesas");
    tap("Categoria");
    const opcoes = within(screen.getByRole("group", { name: "Categoria" }));
    expect(opcoes.getByRole("button", { name: "Alimentação" })).toBeDefined();
    expect(opcoes.queryByRole("button", { name: "Pagamento" })).toBeNull();
  });

  it("trocar o tipo solta a categoria que deixou de servir", () => {
    renderHome();
    filterBy("Categoria", "Alimentação");
    filterBy("Tipo", "Receitas");
    expect(screen.queryByRole("button", { name: "Remover filtro Alimentação" })).toBeNull();
    expect(rows()).toHaveLength(1);

    // A que ainda serve fica.
    tap("Remover filtro Receitas");
    filterBy("Categoria", "Alimentação");
    filterBy("Tipo", "Despesas");
    expect(screen.getByRole("button", { name: "Remover filtro Alimentação" })).toBeDefined();
  });

  it("a categoria escolhida vem marcada e antes das outras; 'Todas' solta o filtro", () => {
    renderHome();
    filterBy("Categoria", "Saúde");
    tap("Categoria: Saúde");
    const grupo = within(screen.getByRole("group", { name: "Categoria" }));
    expect(grupo.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Todas",
      "Sem categoria",
      "Saúde",
      "Alimentação",
      "Pagamento",
    ]);
    expect(grupo.getByRole("button", { name: "Saúde" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(grupo.getByRole("button", { name: "Todas" }));
    expect(rows()).toHaveLength(4);
  });

  it("'Sem categoria' e 'Sem forma de pagamento' recortam o que não tem", () => {
    renderHome();
    filterBy("Categoria", "Sem categoria");
    expect(rows()).toHaveLength(2);
    tap("Remover filtro Sem categoria");
    filterBy("Pagamento", "Sem forma de pagamento");
    expect(rows()).toHaveLength(4);
  });

  it("'Quem lançou' só aparece com mais de um perfil", () => {
    renderHome(undefined, [user("U1", "Ana")]);
    tap("Filtros");
    expect(screen.queryByRole("button", { name: "Quem lançou" })).toBeNull();

    cleanup();
    const items = Object.values(state.transactions).map((item) =>
      item.id === "a" ? { ...item, userId: "U1" } : item,
    );
    renderHome(items, [user("U1", "Ana"), user("U2", "Bia")]);
    filterBy("Quem lançou", "Ana");
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Quem lançou: Ana" })).toBeDefined();
  });

  it("Limpar solta os filtros e mantém a busca; fechar a busca mantém os filtros", () => {
    renderHome();
    search("padaria");
    filterBy("Tipo", "Despesas");
    tap("Limpar");
    expect(rows()).toHaveLength(2);
    expect((screen.getByLabelText("Buscar lançamentos") as HTMLInputElement).value).toBe("padaria");

    filterBy("Tipo", "Despesas");
    tap("Fechar busca");
    expect(rows()).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Remover filtro Despesas" })).toBeDefined();
  });

  it("o toque na fileira e nas opções não chega ao arraste entre abas", () => {
    const onPointerDown = vi.fn();
    render(
      <main onPointerDown={onPointerDown}>
        <FilterRow state={state} filters={NO_FILTERS} onChange={vi.fn()} />
      </main>,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "Categoria" }));
    tap("Categoria");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Todas" }));
    expect(onPointerDown).not.toHaveBeenCalled();
  });
});

describe("lançar na primeira dobra do Início (#161)", () => {
  it("o + fica na linha de Lançamentos, e não num botão flutuante sobre a lista", () => {
    const onCompose = vi.fn();
    render(
      <HomePage
        items={Object.values(state.transactions)}
        state={state}
        profile={null}
        today="2026-09-20"
        hour={10}
        onCompose={onCompose}
        onImport={vi.fn()}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onOpenProfile={vi.fn()}
      />,
    );

    const barra = screen.getByRole("region", { name: "Busca e filtros" });
    fireEvent.click(within(barra).getByRole("button", { name: "Lançamento" }));
    expect(onCompose).toHaveBeenCalledWith("expense");
  });
});
