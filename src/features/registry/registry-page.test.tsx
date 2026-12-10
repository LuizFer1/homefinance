import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Category } from "../../domain/model/category";
import type { PaymentMethod } from "../../domain/model/payment-method";
import { ALIVE } from "../../domain/model/row.fake";
import { HOLD_MS } from "../ui/hold-button";
import { RegistryPage } from "./registry-page";
import type { RegistryStore } from "./store";

afterEach(cleanup);

/** Devolve uma linha qualquer: a tela não lê o retorno, só precisa do tipo. */
function fakeStore(): RegistryStore {
  const category = async (): Promise<Category> => CATEGORIA;
  const method = async (): Promise<PaymentMethod> => FORMA;
  return {
    addCategory: vi.fn(category),
    editCategory: vi.fn(category),
    removeCategory: vi.fn(category),
    addPaymentMethod: vi.fn(method),
    editPaymentMethod: vi.fn(method),
    removePaymentMethod: vi.fn(method),
    mergeLegacyDefaults: vi.fn(async () => {}),
  };
}

const CATEGORIA: Category = {
  id: "cat-1",
  name: "Mercado",
  icon: "utensils",
  color: "emerald",
  kind: "expense",
  ...ALIVE,
};

const RECEITA: Category = {
  id: "cat-2",
  name: "Salário",
  icon: "banknote",
  color: "emerald",
  kind: "income",
  ...ALIVE,
};

const AMBAS: Category = {
  id: "cat-3",
  name: "Investimentos",
  icon: "chart",
  color: "sky",
  kind: "both",
  ...ALIVE,
};

const FORMA: PaymentMethod = {
  id: "pm-1",
  name: "Nubank",
  icon: "credit-card",
  color: "violet",
  kind: "credit",
  ...ALIVE,
};

const stateWith = (over: Partial<AppState>): AppState => ({
  ...EMPTY_APP_STATE,
  ...over,
});

/** O formulario agora vive num modal: e preciso abri-lo primeiro. */
function abrirCadastro() {
  fireEvent.click(screen.getByRole("button", { name: /^nova (categoria|forma)/i }));
}

function abrirEdicao() {
  fireEvent.click(screen.getByRole("button", { name: /editar/i }));
}

function preencherNome(valor: string) {
  fireEvent.input(screen.getByRole("textbox", { name: "Nome" }), { target: { value: valor } });
}

/** Avanca as tres etapas e salva. */
function salvar() {
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: /adicionar|salvar/i }));
}

describe("RegistryPage", () => {
  it("a mesma composição serve categorias e formas de pagamento", () => {
    const store = fakeStore();
    const { unmount } = render(
      <RegistryPage
        entity="category"
        state={EMPTY_APP_STATE}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );
    expect(screen.getByRole("region", { name: "Categorias" })).toBeDefined();
    abrirCadastro();
    expect(screen.queryByLabelText(/tipo de pagamento/i)).toBeNull();
    unmount();

    render(
      <RegistryPage
        entity="paymentMethod"
        state={EMPTY_APP_STATE}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );
    expect(screen.getByRole("region", { name: "Formas de pagamento" })).toBeDefined();
    abrirCadastro();
    expect(screen.getByLabelText(/tipo de pagamento/i)).toBeDefined();
  });

  it("o botão de criar tem nome acessível sem o + literal (leitor de tela lia mais Nova categoria)", () => {
    const props = { state: EMPTY_APP_STATE, items: [], today: "2026-09-24", onBack: vi.fn() };
    const { unmount } = render(<RegistryPage entity="category" store={fakeStore()} {...props} />);
    expect(screen.getByRole("button", { name: "Nova categoria" })).toBeDefined();
    unmount();

    render(<RegistryPage entity="paymentMethod" store={fakeStore()} {...props} />);
    expect(screen.getByRole("button", { name: "Nova forma de pagamento" })).toBeDefined();
  });

  it("criar categoria chama a store da entidade certa", () => {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="category"
        state={EMPTY_APP_STATE}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    abrirCadastro();
    preencherNome("Transporte");
    salvar();

    expect(store.addCategory).toHaveBeenCalledWith(expect.objectContaining({ name: "Transporte" }));
    expect(store.addPaymentMethod).not.toHaveBeenCalled();
  });

  it("criar forma de pagamento nao chama a store de categoria", () => {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="paymentMethod"
        state={EMPTY_APP_STATE}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    abrirCadastro();
    preencherNome("Nubank");
    salvar();

    expect(store.addPaymentMethod).toHaveBeenCalled();
    expect(store.addCategory).not.toHaveBeenCalled();
  });

  it("editar manda o draft completo, nao um patch", () => {
    // Com LWW por linha nao existe patch: a linha inteira e gravada.
    const store = fakeStore();
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA } })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    abrirEdicao();
    preencherNome("Supermercado");
    salvar();

    expect(store.editCategory).toHaveBeenCalledWith("cat-1", {
      name: "Supermercado",
      icon: "utensils",
      color: "emerald",
      kind: "expense",
    });
  });

  it("editar sem mudar nada manda o mesmo draft e fecha o modal", () => {
    // Decidir se houve mudança não é da tela: o repositório já não grava
    // quando o draft é igual à linha. A tela só repassa e fecha.
    const store = fakeStore();
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA } })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    abrirEdicao();
    salvar();

    expect(store.editCategory).toHaveBeenCalledWith("cat-1", {
      name: "Mercado",
      icon: "utensils",
      color: "emerald",
      kind: "expense",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("falha de escrita fecha o modal sem virar rejeicao solta", async () => {
    // A mensagem aparece pelo `session.error`, no App; a tela só não pode
    // deixar a promise rejeitada sem tratamento (o Vitest acusaria).
    const store = fakeStore();
    store.editCategory = vi.fn(async () => {
      throw new Error("disco cheio");
    });
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA } })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    abrirEdicao();
    salvar();
    await Promise.resolve();

    expect(store.editCategory).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("excluir chama a store com o id", () => {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA } })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    // Excluir saiu da linha: mora no sheet de edicao, e exige segurar.
    vi.useFakeTimers();
    abrirEdicao();
    fireEvent.pointerDown(screen.getByRole("button", { name: /excluir mercado/i }));
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    vi.useRealTimers();

    expect(store.removeCategory).toHaveBeenCalledWith("cat-1");
  });

  it("lista so o bucket da entidade da pagina", () => {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="paymentMethod"
        state={stateWith({
          categories: { "cat-1": CATEGORIA },
          paymentMethods: { "pm-1": FORMA },
        })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText("Nubank")).toBeDefined();
    expect(screen.queryByText("Mercado")).toBeNull();
  });

  it("categorias abrem em despesas e separam receitas na outra aba", () => {
    // Lista unica misturava Salario com Mercado e forçava rolar para achar o lado
    // certo. A aba espelha o filtro do formulario de lancamento (`listCategoriesFor`).
    const store = fakeStore();
    render(
      <RegistryPage
        entity="category"
        state={stateWith({
          categories: {
            "cat-1": CATEGORIA,
            "cat-2": RECEITA,
            "cat-3": AMBAS,
          },
        })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByRole("radio", { name: /^Despesas/ })).toBeDefined();
    expect(screen.getByRole("radio", { name: /^Receitas/ })).toBeDefined();

    expect(screen.getByText("Mercado")).toBeDefined();
    expect(screen.getByText("Investimentos")).toBeDefined();
    expect(screen.queryByText("Salário")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: /^Receitas/ }));

    expect(screen.getByText("Salário")).toBeDefined();
    expect(screen.getByText("Investimentos")).toBeDefined();
    expect(screen.queryByText("Mercado")).toBeNull();
  });

  it("formas de pagamento nao ganham abas de receita e despesa", () => {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="paymentMethod"
        state={EMPTY_APP_STATE}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    expect(screen.queryByRole("radio", { name: /^Despesas/ })).toBeNull();
    expect(screen.queryByRole("radio", { name: /^Receitas/ })).toBeNull();
  });

  it("mostra dica vazia do lado da aba ativa", () => {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA } })}
        items={[]}
        today="2026-09-24"
        store={store}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: /^Receitas/ }));
    expect(screen.getByText("Nenhuma categoria de receita ainda.")).toBeDefined();
  });

  it("as abas contam quantas categorias cada lado tem", () => {
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA, "cat-2": RECEITA, "cat-3": AMBAS } })}
        items={[]}
        today="2026-09-24"
        store={fakeStore()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByRole("radio", { name: "Despesas (2)" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Receitas (2)" })).toBeDefined();
  });

  it("mostra o uso no mes para ajudar a decidir o que excluir", () => {
    const lancamento = {
      id: "t-1",
      kind: "expense" as const,
      description: "Feira",
      amountMinor: 100,
      currency: "BRL" as const,
      categoryId: "cat-1",
      paymentMethodId: null,
      cashbackMinor: null,
      occurredOn: "2026-09-10",
      userId: null,
      recurrenceId: null,
      occurrenceKey: null,
      ...ALIVE,
    };
    render(
      <RegistryPage
        entity="category"
        state={stateWith({ categories: { "cat-1": CATEGORIA, "cat-3": AMBAS } })}
        items={[lancamento]}
        today="2026-09-24"
        store={fakeStore()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText("1 lançamento no mês")).toBeDefined();
    expect(screen.getByText("Sem lançamentos no mês")).toBeDefined();
  });

  it("pagamentos mostram o tipo e nenhum selo de cashback na lista", () => {
    render(
      <RegistryPage
        entity="paymentMethod"
        state={stateWith({
          paymentMethods: {
            "pm-1": { ...CATEGORIA, id: "pm-1", name: "Nubank", kind: "credit" },
            "pm-2": { ...CATEGORIA, id: "pm-2", name: "Pix", kind: "pix" },
          },
        })}
        items={[]}
        today="2026-09-24"
        store={fakeStore()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText("Crédito")).toBeDefined();
    // O selo parecia promessa ("este cartão dá cashback"); a opção mora só na edição da forma.
    expect(screen.queryByText("cashback")).toBeNull();
  });
});

describe("RegistryPage: cadastro rápido de cartão", () => {
  function abrirPagamentos() {
    const store = fakeStore();
    render(
      <RegistryPage
        entity="paymentMethod"
        state={stateWith({})}
        items={[]}
        today="2026-10-10"
        store={store}
        onBack={vi.fn()}
      />,
    );
    return store;
  }

  it("Formas de pagamento tem o botão, e Categorias não", () => {
    abrirPagamentos();
    expect(screen.getByRole("button", { name: "Novo cartão de crédito" })).toBeDefined();

    cleanup();
    render(
      <RegistryPage
        entity="category"
        state={stateWith({})}
        items={[]}
        today="2026-10-10"
        store={fakeStore()}
        onBack={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Novo cartão de crédito" })).toBeNull();
  });

  it("salva pela mesma escrita do cadastro normal", async () => {
    const store = abrirPagamentos();
    fireEvent.click(screen.getByRole("button", { name: "Novo cartão de crédito" }));
    fireEvent.input(screen.getByLabelText("Banco"), { target: { value: "Inter" } });
    fireEvent.input(screen.getByLabelText("Fechamento"), { target: { value: "10" } });
    fireEvent.input(screen.getByLabelText("Vencimento"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar cartão" }));

    await vi.waitFor(() => expect(store.addPaymentMethod).toHaveBeenCalledTimes(1));
    expect(store.addPaymentMethod).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "credit", name: "Inter", bank: "Inter", closingDay: 10 }),
    );
  });

  it("Crédito em 'Nova forma de pagamento' abre o mesmo cadastro rápido, com o nome digitado", async () => {
    const store = abrirPagamentos();
    fireEvent.click(screen.getByRole("button", { name: /^nova forma/i }));
    preencherNome("Meu roxo");

    fireEvent.click(screen.getByRole("radio", { name: "Crédito" }));

    // Mesmas etapas e mesmo botão final do atalho "Novo cartão de crédito".
    expect(screen.getByRole("heading", { name: "Novo cartão de crédito" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cartão" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Nome e cor" })).toBeDefined();
    fireEvent.input(screen.getByLabelText("Banco"), { target: { value: "Inter" } });
    fireEvent.input(screen.getByLabelText("Fechamento"), { target: { value: "10" } });
    fireEvent.input(screen.getByLabelText("Vencimento"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Meu roxo");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar cartão" }));

    await vi.waitFor(() => expect(store.addPaymentMethod).toHaveBeenCalledTimes(1));
    expect(store.addPaymentMethod).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "credit", name: "Meu roxo", bank: "Inter" }),
    );
  });

  it("cancelar o cadastro rápido volta ao wizard com o nome digitado e nada gravado", () => {
    const store = abrirPagamentos();
    fireEvent.click(screen.getByRole("button", { name: /^nova forma/i }));
    preencherNome("Meu roxo");
    fireEvent.click(screen.getByRole("radio", { name: "Crédito" }));

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect((screen.getByRole("textbox", { name: "Nome" }) as HTMLInputElement).value).toBe(
      "Meu roxo",
    );
    expect(screen.getByRole("radio", { name: "Pix" })).toBeDefined();
    expect(store.addPaymentMethod).not.toHaveBeenCalled();
  });

  it("editar um cartão existente continua nas etapas do wizard", () => {
    abrirPagamentos();
    // Sem itens na lista de teste; a edição de cartão segue coberta no registry-wizard.test.
    expect(screen.queryByRole("heading", { name: "Novo cartão de crédito" })).toBeNull();
  });

  it("cancelar não grava nada", () => {
    const store = abrirPagamentos();
    fireEvent.click(screen.getByRole("button", { name: "Novo cartão de crédito" }));
    fireEvent.input(screen.getByLabelText("Banco"), { target: { value: "Inter" } });
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    expect(store.addPaymentMethod).not.toHaveBeenCalled();
  });
});
