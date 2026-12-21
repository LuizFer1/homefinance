import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { card, legacyCard, payment, purchase, world } from "../../domain/cards/fixtures.fake";
import { InvoicesPage } from "./invoices-page";

afterEach(cleanup);

const nu = card("nu", { name: "Nubank", closingDay: 5, dueDay: 12 });

function montar(state = world({ methods: [nu] }), extra: Record<string, () => void> = {}) {
  render(<InvoicesPage state={state} today="2026-10-10" onBack={vi.fn()} {...extra} />);
}

describe("InvoicesPage", () => {
  it("rotula a fatura aberta como estimativa e oferece as anteriores em chips", () => {
    montar(
      world({
        methods: [nu],
        transactions: [
          purchase("a", "nu", "2026-09-20", 10_000),
          purchase("b", "nu", "2026-10-06", 4_000),
        ],
      }),
    );

    expect(screen.getByRole("radio", { name: "Nov · aberta" })).toHaveProperty("checked", true);
    expect(screen.getByRole("radio", { name: "Out · fechada" })).toHaveProperty("checked", false);
    const aberta = screen.getByTestId("invoice");
    expect(aberta.getAttribute("data-status")).toBe("open");
    expect(screen.getByTestId("invoice-estimate")).toBeDefined();
    // Título só com o cartão; o mês vai para o selo (o título cortava no mês com "Paga" ao lado).
    const card = within(screen.getByTestId("card-invoices"));
    expect(card.getByRole("heading", { name: "Nubank" })).toBeDefined();
    expect(card.getByText("Novembro")).toBeDefined();
    expect(card.queryByText(/fatura de/)).toBeNull();
    expect(screen.getByText("Fecha").nextElementSibling?.textContent).toContain("5 nov");
    expect(screen.getByText("Vence").nextElementSibling?.textContent).toContain("12 nov");

    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));

    expect(screen.getByTestId("invoice").getAttribute("data-status")).toBe("closed");
    expect(screen.queryByTestId("invoice-estimate")).toBeNull();
  });

  it("a aberta já vem com as compras; a fechada mostra as dela ao escolher o chip", () => {
    montar(
      world({
        methods: [nu],
        transactions: [
          purchase("a", "nu", "2026-09-20", 10_000, { description: "Mercado" }),
          purchase("b", "nu", "2026-10-06", 4_000, { description: "Farmácia" }),
        ],
      }),
    );

    expect(screen.getByText("Farmácia")).toBeDefined();
    expect(screen.queryByText("Mercado")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));

    expect(screen.getByText("Mercado")).toBeDefined();
    expect(screen.queryByText("Farmácia")).toBeNull();
  });

  it("sem cartão completo, explica e leva ao cadastro", () => {
    const onOpenPayments = vi.fn();
    montar(world({ methods: [] }), { onOpenPayments });

    expect(screen.getByText("Nenhum cartão cadastrado")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar cartão" }));
    expect(onOpenPayments).toHaveBeenCalledOnce();
  });

  it("cartão por completar fica fora das faturas e é nomeado à parte", () => {
    montar(world({ methods: [nu, legacyCard("velho", { name: "Antigo" })] }));

    expect(screen.getAllByTestId("card-invoices")).toHaveLength(1);
    expect(screen.getByText(/Sem fatura por falta de dados: Antigo/)).toBeDefined();
  });

  it("avisa dos lançamentos em cartão por completar e abre o ajuste", () => {
    const onFixCards = vi.fn();
    montar(
      world({
        methods: [nu, legacyCard("velho")],
        transactions: [purchase("a", "velho", "2026-10-02"), purchase("b", "velho", "2026-10-03")],
      }),
      { onFixCards },
    );

    expect(screen.getByTestId("cards-pending").textContent).toContain(
      "2 lançamentos em cartões por completar",
    );
    fireEvent.click(screen.getByRole("button", { name: "Migrar cartões" }));
    expect(onFixCards).toHaveBeenCalledOnce();
  });

  it("sem pendência, não há aviso", () => {
    montar();
    expect(screen.queryByTestId("cards-pending")).toBeNull();
  });

  it("uma aba por cartão: dois cartões, um bloco por vez", () => {
    montar(world({ methods: [nu, card("itau", { name: "Itaú" })] }));

    expect(screen.getAllByTestId("card-invoices")).toHaveLength(1);
    expect(screen.getByTestId("card-invoices").textContent).toContain("Itaú");

    fireEvent.click(screen.getByRole("radio", { name: "Nubank" }));

    expect(screen.getAllByTestId("card-invoices")).toHaveLength(1);
    expect(screen.getByTestId("card-invoices").textContent).toContain("Nubank");
  });
});

describe("InvoicesPage: identidade do cartão", () => {
  it("o cabeçalho do cartão usa só a cor, sem tile de ícone", () => {
    montar();

    const secao = screen.getByTestId("card-invoices");
    expect(within(secao).getByTestId("card-mark")).toBeDefined();
    expect(within(secao).queryByTestId("icon-credit-card")).toBeNull();
  });
});

describe("InvoicesPage: pagamento", () => {
  const compras = [
    purchase("a", "nu", "2026-09-20", 10_000),
    purchase("b", "nu", "2026-10-06", 4_000),
  ];

  function comStore(state = world({ methods: [nu], transactions: compras })) {
    const store = {
      payInvoice: vi.fn().mockResolvedValue(undefined),
      unpayInvoice: vi.fn().mockResolvedValue(undefined),
    };
    render(<InvoicesPage state={state} today="2026-10-10" onBack={vi.fn()} store={store} />);
    return store;
  }

  it("os chips dizem aberta, fechada, paga e vencida pelo status", () => {
    montar(
      world({
        methods: [nu],
        transactions: [
          purchase("x", "nu", "2026-07-20", 5_000),
          purchase("y", "nu", "2026-08-20", 5_000),
          purchase("z", "nu", "2026-09-20", 5_000),
          purchase("w", "nu", "2026-10-06", 5_000),
        ],
        payments: [payment("p", "nu", "2026-09")],
      }),
    );

    expect(screen.getByRole("radio", { name: "Nov · aberta" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Out · fechada" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Set · paga" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Ago · vencida" })).toBeDefined();
  });

  it("Marcar como paga é o botão primário e a nota da estimativa não é laranja (FAT-2)", () => {
    comStore();
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    const pagar = screen.getByRole("button", { name: "Marcar como paga" });
    expect(pagar.className).toContain("bg-highlight");
    expect(pagar.className).not.toMatch(/(^| )bg-surface-2/);
    fireEvent.click(screen.getByRole("radio", { name: "Nov · aberta" }));
    const nota = screen.getByTestId("invoice-estimate");
    expect(nota.className).toContain("text-muted");
    expect(nota.className).not.toContain("warning");
  });

  it("a compra mostra a data antes da categoria, que é o que a linha corta primeiro (FAT-2)", () => {
    comStore();
    const linha = screen.getByText(/Sem categoria/);
    expect(linha.textContent).toMatch(/^.+, \d{1,2} \S+ · Sem categoria$/);
  });

  const marcar = () => screen.getByRole("button", { name: "Marcar como paga" });

  it("um toque grava o total com a data de hoje, sem abrir nada", () => {
    const store = comStore();
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    fireEvent.click(marcar());

    expect(store.payInvoice).toHaveBeenCalledWith("nu", "2026-10", {
      amountMinor: 10_000,
      paidOn: "2026-10-10",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(/O saldo não muda/)).toBeDefined();
  });

  it("o segundo toque durante a gravação é ignorado, e o botão não desabilita", async () => {
    const store = comStore();
    let done = () => {};
    store.payInvoice.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    fireEvent.click(marcar());
    fireEvent.click(marcar());
    expect(store.payInvoice).toHaveBeenCalledOnce();
    expect(marcar()).toHaveProperty("disabled", false);
    done();
    await waitFor(() => {
      fireEvent.click(marcar());
      expect(store.payInvoice).toHaveBeenCalledTimes(2);
    });
  });

  it("a compra com data futura fica fora do valor, e só com ela não há botão", () => {
    const futura = purchase("f", "nu", "2026-10-20", 7_000);
    const store = comStore(world({ methods: [nu], transactions: [...compras, futura] }));
    fireEvent.click(marcar());
    expect(store.payInvoice).toHaveBeenCalledWith("nu", "2026-11", {
      amountMinor: 4_000,
      paidOn: "2026-10-10",
    });

    cleanup();
    comStore(world({ methods: [nu], transactions: [futura] }));
    expect(screen.queryByRole("button", { name: "Marcar como paga" })).toBeNull();
  });

  it("paga com compra futura na fatura diz o que ainda vem, sem acusar diferença", () => {
    comStore(
      world({
        methods: [nu],
        transactions: [...compras, purchase("f", "nu", "2026-10-20", 7_000)],
        payments: [payment("p", "nu", "2026-11", { amountMinor: 4_000 })],
      }),
    );
    const linha = screen.getByTestId("invoice-paid").textContent ?? "";
    expect(linha).toMatch(/70,00 ainda vem/);
    expect(linha).not.toContain("total calculado");
  });

  it("falha ao gravar deixa a fatura como estava e aceita outro toque", async () => {
    const store = comStore();
    store.payInvoice.mockRejectedValue(new Error("disco cheio"));
    fireEvent.click(marcar());
    await waitFor(() => {
      fireEvent.click(marcar());
      expect(store.payInvoice).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByTestId("invoice-paid")).toBeNull();
  });

  it("a fatura paga mostra 'Paga em', com o valor antigo, e desfaz em um toque", () => {
    const store = comStore(
      world({
        methods: [nu],
        transactions: compras,
        payments: [payment("p", "nu", "2026-10", { paidOn: "2026-10-08", amountMinor: 9_500 })],
      }),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Out · paga" }));

    const linha = screen.getByTestId("invoice-paid").textContent ?? "";
    expect(linha).toContain("Paga em 8 out");
    // Já estava paga: trocar de fatura não é mudança, e nada entra com movimento.
    expect(screen.getByTestId("invoice-paid").className).not.toContain("hf-disclose");
    expect(linha).toContain("95,00");
    expect(linha).toContain("5,00 a menos que o total calculado");
    expect(screen.queryByRole("button", { name: "Marcar como paga" })).toBeNull();

    const desfazer = screen.getByRole("button", { name: "Desfazer pagamento" });
    expect(desfazer.className).toContain("min-h-11");
    fireEvent.click(desfazer);
    expect(store.unpayInvoice).toHaveBeenCalledWith("nu", "2026-10");
  });

  it("marcar e desfazer levam o foco ao botão que tomou o lugar do outro", async () => {
    const base = { methods: [nu], transactions: compras };
    const pagas = [payment("p", "nu", "2026-11", { amountMinor: 4_000 })];
    const store = {
      payInvoice: vi.fn().mockResolvedValue(undefined),
      unpayInvoice: vi.fn().mockResolvedValue(undefined),
    };
    const tela = (payments: typeof pagas) => (
      <InvoicesPage
        state={world({ ...base, payments })}
        today="2026-10-10"
        onBack={vi.fn()}
        store={store}
      />
    );
    const { rerender } = render(tela([]));
    fireEvent.click(marcar());
    rerender(tela(pagas));
    expect(screen.getByTestId("invoice-paid").className).toContain("hf-disclose");
    const desfazer = screen.getByRole("button", { name: "Desfazer pagamento" });
    await waitFor(() => expect(document.activeElement).toBe(desfazer));
    // O segundo toque de um toque duplo não desfaz.
    fireEvent.click(desfazer);
    expect(store.unpayInvoice).not.toHaveBeenCalled();
    await waitFor(() => {
      fireEvent.click(desfazer);
      expect(store.unpayInvoice).toHaveBeenCalledOnce();
    });
    rerender(tela([]));
    await waitFor(() => expect(document.activeElement).toBe(marcar()));
  });

  it("fatura sem total não oferece pagamento", () => {
    comStore(world({ methods: [nu] }));
    expect(screen.queryByRole("button", { name: "Marcar como paga" })).toBeNull();
  });
});
