import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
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

function renderHome(items = Object.values(state.transactions)) {
  render(
    <HomePage
      items={items}
      state={state}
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
    expect(rows()).toHaveLength(4);
    expect(screen.queryByRole("heading", { name: "Nada com “xyz”" })).toBeNull();
  });

  it("sem resultado dos filtros a mensagem culpa os filtros", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("radio", { name: "Receitas" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    // Receita sem lançamento nesta categoria: o recorte esvazia a lista.
    fireEvent.click(screen.getByRole("radio", { name: "Pagamento" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver 0 lançamentos" }));

    expect(screen.getByRole("heading", { name: "Nada com esses filtros" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Limpar filtros" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Limpar busca" })).toBeNull();
  });

  it("com busca e filtros juntos a mensagem cita os dois", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("radio", { name: "Receitas" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver 1 lançamento" }));
    search("xyz");

    expect(screen.getByRole("heading", { name: "Nada com “xyz” e esses filtros" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Limpar busca e filtros" }));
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
  it("'Ver N lançamentos' é o primário já na etapa 1: filtrar só por tipo não passa pelas outras", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));

    fireEvent.click(screen.getByRole("radio", { name: "Despesas" }));
    // Continuar fica ao lado, como secundário.
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Ver 3 lançamentos" }));

    expect(rows()).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Remover filtro Despesas" })).toBeDefined();
  });

  it("'Ver N' também vale na etapa do meio", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Sem categoria" }));

    fireEvent.click(screen.getByRole("button", { name: /^Ver \d+ lançamentos?$/ }));
    expect(rows()).toHaveLength(2);
  });

  it("o titulo e fixo: o nome da etapa nao vira subtitulo, so aria-label do Progress (#179, TRV-5)", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(
      screen.queryByText(/^(Tipo e pessoa|Forma de pagamento)$/, { selector: "p" }),
    ).toBeNull();
    expect(screen.queryByText("Tipo", { selector: "p" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.queryByText("Categoria", { selector: "p" })).toBeNull();
    expect(screen.getByRole("button", { name: "Categoria" })).toBeDefined();
  });

  it("com Despesas a etapa 2 não oferece categoria só de receita, e com Receitas não oferece despesa", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("radio", { name: "Despesas" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.getByRole("radio", { name: "Alimentação" })).toBeDefined();
    expect(screen.queryByRole("radio", { name: "Pagamento" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tipo" }));
    fireEvent.click(screen.getByRole("radio", { name: "Receitas" }));
    fireEvent.click(screen.getByRole("button", { name: "Categoria" }));
    expect(screen.getByRole("radio", { name: "Pagamento" })).toBeDefined();
    expect(screen.queryByRole("radio", { name: "Alimentação" })).toBeNull();
  });

  it("trocar o tipo solta a categoria que deixou de servir", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Alimentação" }));
    fireEvent.click(screen.getByRole("button", { name: "Tipo" }));
    fireEvent.click(screen.getByRole("radio", { name: "Receitas" }));
    fireEvent.click(screen.getByRole("button", { name: "Categoria" }));

    expect((screen.getByRole("radio", { name: "Todas" }) as HTMLInputElement).checked).toBe(true);
  });

  it("a categoria marcada nesta mesma abertura sobe ao topo ao voltar para a etapa", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Saúde" }));
    // Durante a escolha a linha não pula sob o dedo: segue na ordem alfabética.
    expect((screen.getAllByRole("radio")[0] as HTMLInputElement).value).not.toBe("Saúde");

    fireEvent.click(screen.getByRole("button", { name: "Pagamento" }));
    fireEvent.click(screen.getByRole("button", { name: "Categoria" }));

    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios[0]?.value).toBe("Saúde");
    expect(radios[0]?.checked).toBe(true);
  });

  it("a categoria que já filtra sobe ao topo da etapa 2 e aparece marcada", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Saúde" }));
    fireEvent.click(screen.getByRole("button", { name: /^Ver \d+ lançamentos?$/ }));

    fireEvent.click(screen.getByRole("button", { name: "Filtros (1 ativos)" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    // Por ordem alfabética "Saúde" ficaria abaixo de "Alimentação" e de "Pagamento".
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios[0]?.value).toBe("Saúde");
    expect(radios[0]?.checked).toBe(true);
    expect(radios.filter((radio) => radio.checked)).toHaveLength(1);
  });

  it("combina categoria e tipo pela folha, mostra chips e remove um a um", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));

    fireEvent.click(screen.getByRole("radio", { name: "Despesas" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Alimentação" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    // Nada muda atrás do sheet até o botão final, que diz quantos lançamentos sobram.
    expect(rows()).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Ver 2 lançamentos" }));

    expect(rows()).toHaveLength(2);
    const chips = screen.getByRole("list", { name: "Filtros ativos" });
    expect(within(chips).getAllByRole("button", { name: /^Remover filtro/ })).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Remover filtro Despesas" }));
    expect(screen.queryByRole("button", { name: "Remover filtro Despesas" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remover filtro Alimentação" })).toBeDefined();
  });

  it("'Sem categoria' recorta o que não tem categoria", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Sem categoria" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: /^Ver \d+ lançamentos?$/ }));

    expect(rows()).toHaveLength(2);
    expect(screen.getAllByText("Sem categoria").length).toBeGreaterThan(0);
  });

  it("navega pelas três etapas com Continuar/Voltar e pela barra de progresso", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));

    expect(screen.getByRole("radio", { name: "Receitas" })).toBeDefined();
    // Na primeira etapa não há Voltar: o lugar é do Limpar.
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("radio", { name: "Todas" })).toBeDefined();
    // Nas etapas do meio o Continuar é o secundário; voltar é pela barra, pelas setas e pelo arraste.
    expect(screen.getByRole("button", { name: "Etapa anterior" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("radio", { name: "Sem forma de pagamento" })).toBeDefined();
    // Na última não há mais para onde avançar: sobra o Voltar em seta e o "Ver N".
    expect(screen.queryByRole("button", { name: "Continuar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Voltar" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Tipo" }));
    expect(screen.getByRole("radio", { name: "Receitas" })).toBeDefined();
  });

  it("Limpar zera a escolha do rascunho sem mexer na lista", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    fireEvent.click(screen.getByRole("radio", { name: "Receitas" }));
    fireEvent.click(screen.getByRole("button", { name: "Limpar" }));
    expect((screen.getByRole("radio", { name: "Todos" }) as HTMLInputElement).checked).toBe(true);
    expect(rows()).toHaveLength(4);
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
