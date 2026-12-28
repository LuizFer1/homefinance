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

    // Abre na que vence primeiro; a aberta está a um toque.
    expect(screen.getByRole("radio", { name: "Out · fechada" })).toHaveProperty("checked", true);
    fireEvent.click(screen.getByRole("radio", { name: "Nov · aberta" }));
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

  it("a que abre já vem com as compras; a outra mostra as dela ao escolher o chip", () => {
    montar(
      world({
        methods: [nu],
        transactions: [
          purchase("a", "nu", "2026-09-20", 10_000, { description: "Mercado" }),
          purchase("b", "nu", "2026-10-06", 4_000, { description: "Farmácia" }),
        ],
      }),
    );

    expect(screen.getByText("Mercado")).toBeDefined();
    expect(screen.queryByText("Farmácia")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Nov · aberta" }));

    expect(screen.getByText("Farmácia")).toBeDefined();
    expect(screen.queryByText("Mercado")).toBeNull();
  });

  it("abre no cartão pedido; id desconhecido cai no primeiro", () => {
    const state = world({ methods: [nu, card("roxo", { name: "Roxo" })] });
    render(<InvoicesPage state={state} today="2026-10-10" onBack={vi.fn()} initialCardId="roxo" />);
    expect(screen.getByRole("radio", { name: "Roxo" })).toHaveProperty("checked", true);
    cleanup();
    render(<InvoicesPage state={state} today="2026-10-10" onBack={vi.fn()} initialCardId="x" />);
    expect(screen.getByRole("radio", { name: "Nubank" })).toHaveProperty("checked", true);
  });

  it("abre no mês pedido, só naquele cartão; mês sem fatura cai na regra de sempre", () => {
    const state = world({
      methods: [nu, card("roxo", { name: "Roxo" })],
      transactions: [
        purchase("a", "nu", "2026-08-20", 10_000),
        purchase("b", "nu", "2026-09-20", 4_000),
        purchase("c", "roxo", "2026-08-20", 10_000),
        purchase("d", "roxo", "2026-09-20", 4_000),
      ],
    });
    const abrir = (initialMonth: string) =>
      render(
        <InvoicesPage
          state={state}
          today="2026-10-10"
          onBack={vi.fn()}
          initialCardId="nu"
          initialMonth={initialMonth}
        />,
      );
    abrir("2026-09");
    expect(screen.getByRole("radio", { name: "Set · vencida" })).toHaveProperty("checked", true);
    fireEvent.click(screen.getByRole("radio", { name: "Roxo" }));
    expect(screen.getByRole("radio", { name: "Out · fechada" })).toHaveProperty("checked", true);
    cleanup();
    abrir("2025-01");
    expect(screen.getByRole("radio", { name: "Out · fechada" })).toHaveProperty("checked", true);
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
        payments: [payment("p", "nu", "2026-09", { amountMinor: 5_000 })],
      }),
    );

    expect(screen.getByRole("radio", { name: "Nov · aberta" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Out · fechada" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Set · paga" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Ago · vencida" })).toBeDefined();
  });

  it("Marcar outubro como paga é o botão primário e a nota da estimativa não é laranja (FAT-2)", () => {
    comStore();
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    const pagar = screen.getByRole("button", { name: "Marcar outubro como paga" });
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

  const marcar = () => screen.getByRole("button", { name: /^Marcar .+ como paga$/ });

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
    fireEvent.click(screen.getByRole("radio", { name: "Nov · aberta" }));
    fireEvent.click(marcar());
    expect(store.payInvoice).toHaveBeenCalledWith("nu", "2026-11", {
      amountMinor: 4_000,
      paidOn: "2026-10-10",
    });

    cleanup();
    comStore(world({ methods: [nu], transactions: [futura] }));
    expect(screen.queryByRole("button", { name: /^Marcar .+ como paga$/ })).toBeNull();
  });

  /** Fatura aberta de novembro: 40 até hoje, 70 com data futura. */
  const comFutura = (amountMinor: number, extra: typeof compras = []) => {
    const store = comStore(
      world({
        methods: [nu],
        transactions: [...compras, purchase("f", "nu", "2026-10-20", 7_000), ...extra],
        payments: [payment("p", "nu", "2026-11", { amountMinor, paidOn: "2026-10-09" })],
      }),
    );
    fireEvent.click(screen.getByRole("radio", { name: /^Nov/ }));
    return store;
  };
  const texto = (id: string) => screen.queryByTestId(id)?.textContent?.replace(/\s/g, " ");

  it("paga até hoje, com compra futura: diz o que ainda vem, sem acusar diferença", () => {
    comFutura(4_000);
    expect(texto("invoice-ahead")).toBe("R$ 70,00 ainda vem");
    expect(texto("invoice-rest")).toBeUndefined();
    expect(texto("invoice-over")).toBeUndefined();
    expect(screen.getByText("Paga")).toBeDefined();
  });

  it("compra depois de pagar: os números fecham com o total, e um toque atualiza", () => {
    const store = comFutura(4_000, [purchase("n", "nu", "2026-10-10", 3_000)]);
    // 140 no total = 40 pagos + 30 que faltam + 70 que ainda vem.
    expect(texto("invoice-rest")).toBe("Faltam R$ 30,00");
    expect(texto("invoice-ahead")).toBe("R$ 70,00 ainda vem");
    expect(screen.queryByText("Paga")).toBeNull();
    expect(screen.getByRole("radio", { name: "Nov · falta pagar" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Desfazer pagamento" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Atualizar pagamento" }));
    expect(store.payInvoice).toHaveBeenCalledWith("nu", "2026-11", {
      amountMinor: 7_000,
      paidOn: "2026-10-10",
    });
  });

  it("pagamento antigo pelo total cheio não é 'a mais': a sobra é da compra futura", () => {
    comFutura(11_000);
    expect(texto("invoice-over")).toBeUndefined();
    expect(texto("invoice-ahead")).toBeUndefined();
    cleanup();
    // Só o que passa do total na tela é "a mais".
    comFutura(11_500);
    expect(texto("invoice-over")).toBe("Pagou R$ 5,00 a mais que o total calculado");
  });

  it("depois de marcar fica na mesma fatura, e o segundo toque não marca a seguinte", async () => {
    const store = {
      payInvoice: vi.fn().mockResolvedValue(undefined),
      unpayInvoice: vi.fn().mockResolvedValue(undefined),
    };
    const tela = (payments: ReturnType<typeof payment>[]) => (
      <InvoicesPage
        state={world({ methods: [nu], transactions: compras, payments })}
        today="2026-10-10"
        onBack={vi.fn()}
        store={store}
      />
    );
    const { rerender } = render(tela([]));
    fireEvent.click(marcar());
    expect(store.payInvoice.mock.calls[0]?.[1]).toBe("2026-10");
    rerender(tela([payment("p", "nu", "2026-10", { amountMinor: 10_000 })]));
    expect(screen.getByRole("radio", { name: "Out · paga" })).toHaveProperty("checked", true);
    expect(screen.queryByRole("button", { name: /^Marcar/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Desfazer pagamento" })).toBeDefined();
  });

  it("falha ao desfazer aparece junto do botão, e trocar de fatura a tira", async () => {
    const store = comFutura(4_000);
    store.unpayInvoice.mockRejectedValue(new Error("disco cheio"));
    fireEvent.click(screen.getByRole("button", { name: "Desfazer pagamento" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toBe("O pagamento não foi desfeito. Tente de novo.");
    fireEvent.click(screen.getByRole("radio", { name: /^Out/ }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("falha ao gravar diz o motivo junto do botão, limpa a faixa global e aceita outro toque", async () => {
    const store = {
      payInvoice: vi.fn().mockRejectedValue(new Error("QuotaExceededError")),
      unpayInvoice: vi.fn(),
    };
    const onDismissGlobalError = vi.fn();
    render(
      <InvoicesPage
        state={world({ methods: [nu], transactions: compras })}
        today="2026-10-10"
        onBack={vi.fn()}
        store={store}
        onDismissGlobalError={onDismissGlobalError}
      />,
    );
    fireEvent.click(marcar());
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain("O pagamento não foi gravado. Não há espaço livre");
    expect(marcar().parentElement?.contains(alerta)).toBe(true);
    expect(onDismissGlobalError).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("invoice-paid")).toBeNull();
    fireEvent.click(marcar());
    expect(store.payInvoice).toHaveBeenCalledTimes(2);
  });

  it("a fatura paga mostra 'Paga em', com o valor antigo, e desfaz em um toque", () => {
    const store = comStore(
      world({
        methods: [nu],
        transactions: compras,
        payments: [payment("p", "nu", "2026-10", { paidOn: "2026-10-08", amountMinor: 9_500 })],
      }),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Out · falta pagar" }));

    const linha = screen.getByTestId("invoice-paid").textContent ?? "";
    expect(linha).toContain("Paga em 8 out");
    // Já estava paga: trocar de fatura não é mudança, e nada entra com movimento.
    expect(screen.getByTestId("invoice-paid").className).not.toContain("hf-disclose");
    expect(linha).toContain("95,00");
    expect(texto("invoice-rest")).toBe("Faltam R$ 5,00");

    const desfazer = screen.getByRole("button", { name: "Desfazer pagamento" });
    expect(desfazer.className).toContain("min-h-11");
    fireEvent.click(desfazer);
    expect(store.unpayInvoice).toHaveBeenCalledWith("nu", "2026-10");
  });

  it("vencida com pagamento menor é paga: a diferença só informa, sem botão", () => {
    comStore(
      world({
        methods: [nu],
        transactions: [purchase("v", "nu", "2026-09-01", 10_000)],
        payments: [payment("p", "nu", "2026-09", { paidOn: "2026-09-08", amountMinor: 8_485 })],
      }),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Set · paga" }));
    expect(screen.getByText("Paga")).toBeDefined();
    // Com o selo do estado, o do mês sai: o chip marcado já diz qual é.
    expect(screen.queryByText("Setembro")).toBeNull();
    expect(texto("invoice-rest")).toBeUndefined();
    expect(texto("invoice-under")).toBe("R$ 15,15 a menos que o total calculado");
    expect(screen.queryByRole("button", { name: /como paga$|^Atualizar/ })).toBeNull();
  });

  it("marcar e desfazer levam o foco ao botão que tomou o lugar do outro", async () => {
    const base = { methods: [nu], transactions: compras };
    const pagas = [payment("p", "nu", "2026-10", { amountMinor: 10_000 })];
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
    expect(screen.queryByRole("button", { name: /^Marcar .+ como paga$/ })).toBeNull();
  });
});
