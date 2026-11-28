import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { card, legacyCard, purchase, world } from "../../domain/cards/fixtures.fake";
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
    expect(screen.getByTestId("card-invoices").textContent).toContain(
      "Nubank · fatura de novembro",
    );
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
    fireEvent.click(screen.getByRole("button", { name: "Ajustar cartões" }));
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
