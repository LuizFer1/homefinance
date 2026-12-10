import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { card, legacyCard, payment, purchase, world } from "../../domain/cards/fixtures.fake";
import { HOLD_MS } from "../ui/hold-button";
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

  it("Pagar fatura é o botão primário e a nota da estimativa não é laranja (FAT-2)", () => {
    comStore();
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    const pagar = screen.getByRole("button", { name: "Pagar fatura" });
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

  it("registra o pagamento em três etapas, com o total preenchido e a prévia", async () => {
    const store = comStore();
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    fireEvent.click(screen.getByRole("button", { name: "Pagar fatura" }));

    const valor = screen.getByRole("textbox") as HTMLInputElement;
    expect(valor.value).toBe("100,00");
    fireEvent.input(valor, { target: { value: "3000" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Ontem" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const previa = screen.getByTestId("pay-preview").textContent ?? "";
    expect(previa).toContain("Fatura de outubro do Nubank · paga em");
    expect(previa).toContain("30,00");
    expect(screen.getByText(/a menos que o total calculado/).textContent).toContain("70,00");

    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() =>
      expect(store.payInvoice).toHaveBeenCalledWith("nu", "2026-10", {
        amountMinor: 3_000,
        paidOn: "2026-10-09",
      }),
    );
  });

  it("falha ao gravar mantém o sheet aberto, com o erro", async () => {
    const store = comStore();
    store.payInvoice.mockRejectedValue(new Error("disco cheio"));
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    fireEvent.click(screen.getByRole("button", { name: "Pagar fatura" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));

    expect((await screen.findByRole("alert")).textContent).toContain("disco cheio");
  });

  it("valor zerado não passa da etapa de valor e o toque explica o motivo", () => {
    comStore();
    fireEvent.click(screen.getByRole("radio", { name: "Out · fechada" }));
    fireEvent.click(screen.getByRole("button", { name: "Pagar fatura" }));
    fireEvent.input(screen.getByRole("textbox"), { target: { value: "" } });

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.getByRole("alert").textContent).toBe("Informe o valor pago");
    expect(screen.queryByRole("button", { name: "Outra data" })).toBeNull();
  });

  it("a fatura paga mostra 'Paga em' e desfaz segurando, sem botão de registrar", () => {
    vi.useFakeTimers();
    try {
      const store = comStore(
        world({
          methods: [nu],
          transactions: compras,
          payments: [payment("p", "nu", "2026-10", { paidOn: "2026-10-08", amountMinor: 9_500 })],
        }),
      );
      fireEvent.click(screen.getByRole("radio", { name: "Out · paga" }));

      expect(screen.getByTestId("invoice-paid").textContent).toContain("Paga em");
      expect(screen.getByTestId("invoice-paid").textContent).toContain("95,00");
      expect(screen.getByTestId("invoice-paid").textContent).toContain(
        "a menos que o total calculado",
      );
      expect(screen.getByTestId("invoice-paid").textContent).toContain("Paga em 8 out");
      expect(screen.queryByRole("button", { name: "Pagar fatura" })).toBeNull();

      const desfazer = screen.getByRole("button", { name: /Desfazer pagamento/ });
      fireEvent.pointerDown(desfazer);
      expect(store.unpayInvoice).not.toHaveBeenCalled();
      vi.advanceTimersByTime(HOLD_MS);
      expect(store.unpayInvoice).toHaveBeenCalledWith("nu", "2026-10");
    } finally {
      vi.useRealTimers();
    }
  });

  it("fatura sem total não oferece pagamento", () => {
    comStore(world({ methods: [nu] }));
    expect(screen.queryByRole("button", { name: "Pagar fatura" })).toBeNull();
  });
});
