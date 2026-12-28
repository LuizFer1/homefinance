import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  card,
  legacyCard,
  payment,
  purchase,
  series,
  world,
} from "../../domain/cards/fixtures.fake";
import { listTransactions } from "../../domain/projections/selectors";
import { occurrenceKey } from "../../domain/recurrence/schedule";
import { DashboardPage } from "../dashboard/dashboard-page";
import { hideValues } from "../privacy/privacy";
import { BillsView } from "./bills-view";

const TODAY = "2026-12-27";
/** Fecha dia 5 e vence dia 12. */
const nu = card("nu", { name: "Nubank" });

afterEach(() => {
  cleanup();
  hideValues.value = false;
});

function open(parts: Parameters<typeof world>[0] = {}) {
  const state = world(parts);
  const calls = {
    onOpenInvoices: vi.fn(),
    onAddCard: vi.fn(),
    onRegisterIncome: vi.fn(),
    onEdit: vi.fn(),
  };
  const items = listTransactions(state);
  render(<BillsView state={state} items={items} today={TODAY} {...calls} />);
  return { ...calls, state, items };
}

const group = (name: string) => within(screen.getByRole("region", { name }));
const text = (element: HTMLElement) => element.textContent?.replace(/\s+/gu, " ").trim();

const salary = series("Salário", null, {
  kind: "income",
  amountMinor: 520_000,
  scheduleN: 5,
  startOn: "2026-12-05",
});
const rent = series("Aluguel", null, { amountMinor: 185_000, scheduleN: 6, startOn: "2026-12-06" });

describe("Livre em", () => {
  it("mostra os mesmos números do Resumo", () => {
    const parts = {
      recurrences: [salary, rent],
      transactions: [purchase("Padaria", null, "2026-12-20")],
    };
    const { state, items } = open(parts);
    expect(screen.getByText("Livre em janeiro")).toBeDefined();
    const mine = ["free-money", "free-money-expense"].map((id) => text(screen.getByTestId(id)));
    cleanup();
    render(<DashboardPage state={state} items={items} today={TODAY} />);
    expect(["free-money", "free-money-expense"].map((id) => text(screen.getByTestId(id)))).toEqual(
      mine,
    );
  });

  it("sem renda fixa convida a cadastrar o salário; sem repetição alguma some", () => {
    const { onRegisterIncome } = open({ recurrences: [rent] });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar salário" }));
    expect(onRegisterIncome).toHaveBeenCalledOnce();
    cleanup();
    open();
    expect(screen.queryByText(/em janeiro/)).toBeNull();
  });
});

describe("Cartões", () => {
  it("cada linha abre Faturas naquele cartão", () => {
    const { onOpenInvoices } = open({
      methods: [nu, card("inter", { name: "Inter" })],
      transactions: [purchase("a", "nu", "2026-12-20", 7_000)],
    });
    const row = group("Cartões").getByRole("button", { name: /Nubank/ });
    expect(text(row)).toContain("Vence 12 jan · aberta");
    expect(text(row)).toContain("R$ 70,00");
    fireEvent.click(row);
    expect(onOpenInvoices).toHaveBeenLastCalledWith("nu");
    fireEvent.click(group("Cartões").getByRole("button", { name: /Inter/ }));
    expect(onOpenInvoices).toHaveBeenLastCalledWith("inter");
    expect(screen.queryByText("Cadastrar cartão")).toBeNull();
  });

  it("a fatura vencida e não marcada diz Vencida, e a próxima segue na lista", () => {
    open({
      methods: [nu],
      transactions: [
        purchase("a", "nu", "2026-11-20", 30_000),
        purchase("b", "nu", "2026-12-20", 7_000),
      ],
    });
    const row = text(group("Cartões").getByRole("button", { name: /Nubank/ }));
    expect(row).toContain("Vencida");
    expect(row).toContain("Venceu 12 dez");
    expect(row).toContain("R$ 300,00");
    expect(text(group("Próximos 30 dias").getByTestId("bill-amount"))).toContain("−R$ 70,00");
  });

  it("paga por inteiro diz Paga; com compra depois, só o que falta", () => {
    const a = purchase("a", "nu", "2026-12-10", 20_000);
    const paid = payment("p", "nu", "2027-01", { amountMinor: 20_000, paidOn: "2026-12-15" });
    open({ methods: [nu], transactions: [a], payments: [paid] });
    expect(text(group("Cartões").getByRole("button"))).toContain("Paga em 15 dez");
    cleanup();
    open({
      methods: [nu],
      transactions: [a, purchase("b", "nu", "2026-12-20", 7_000)],
      payments: [paid],
    });
    const row = text(group("Cartões").getByRole("button"));
    expect(row).toContain("falta pagar");
    expect(row).toContain("R$ 70,00");
  });

  it("sem cartão completo oferece o cadastro; o por completar abre Faturas", () => {
    const { onAddCard, onOpenInvoices } = open({
      methods: [legacyCard("velho", { name: "Antigo" })],
    });
    fireEvent.click(screen.getByRole("button", { name: /Cadastrar cartão/ }));
    expect(onAddCard).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: /Antigo/ }));
    expect(onOpenInvoices).toHaveBeenCalledWith(null);
  });
});

describe("Próximos 30 dias", () => {
  it("o que passa de 30 dias fica em Mais adiante, com o ano", () => {
    const ipva = purchase("IPVA", null, "2027-02-10");
    const { onEdit } = open({
      transactions: [ipva, purchase("Seguro", null, "2026-12-30")],
    });
    expect(group("Próximos 30 dias").getByText("Seguro")).toBeDefined();
    expect(group("Próximos 30 dias").queryByText("IPVA")).toBeNull();
    const later = group("Mais adiante").getByRole("button", { name: /IPVA/ });
    expect(text(later)).toContain("2027");
    fireEvent.click(later);
    expect(onEdit).toHaveBeenCalledWith(ipva);
  });

  it("a linha de apoio traz parcela, fatura em que entra e o que falta confirmar", () => {
    open({
      methods: [nu],
      recurrences: [
        series("Geladeira", "nu", {
          installments: 4,
          startOn: "2026-11-20",
          endOn: "2027-02-20",
          scheduleN: 20,
        }),
        series("Luz", null, { variable: true, startOn: "2027-01-10" }),
        salary,
      ],
      transactions: [
        purchase("Geladeira 2", "nu", "2026-12-28", 5_000, {
          recurrenceId: "Geladeira",
          occurrenceKey: occurrenceKey("Geladeira", "2026-12"),
        }),
      ],
    });
    const row = (name: string) => {
      const item = screen.getByText(name).closest("li") as HTMLElement;
      return text(within(item).getByTestId("bill-support"));
    };
    expect(row("Geladeira 2")).toBe("parcela 2 de 4 · na fatura Nubank de jan");
    expect(row("Geladeira")).toBe("parcela 3 de 4 · na fatura Nubank de fev");
    expect(row("Luz")).toBe("↻ mensal · a confirmar");
    expect(row("Salário")).toBe("↻ mensal");
    // Só o que já foi gravado abre alguma coisa.
    expect(screen.queryByRole("button", { name: /Luz/ })).toBeNull();
  });

  it("a fatura diz que já está nas despesas e quanto da renda leva", () => {
    const { onOpenInvoices } = open({
      methods: [nu],
      recurrences: [salary],
      transactions: [purchase("a", "nu", "2026-12-20", 260_000)],
    });
    const row = group("Próximos 30 dias").getByRole("button", { name: /Fatura Nubank/ });
    expect(text(within(row).getByTestId("bill-support"))).toBe(
      "aberta · 50% da renda · já nas despesas",
    );
    fireEvent.click(row);
    expect(onOpenInvoices).toHaveBeenCalledWith("nu");
  });

  it("vazio diz o que vai aparecer ali; só com o distante, que não há nada perto", () => {
    open();
    expect(screen.getByTestId("bills-empty").textContent).toMatch(/lançamentos com data futura/);
    cleanup();
    open({ transactions: [purchase("IPVA", null, "2027-02-10")] });
    expect(screen.getByTestId("bills-empty").textContent).toBe("Nada nos próximos 30 dias.");
  });

  it("ocultar valores esconde tudo", () => {
    hideValues.value = true;
    open({
      methods: [nu],
      recurrences: [salary, rent],
      transactions: [purchase("a", "nu", "2026-12-20", 7_000), purchase("b", null, "2026-12-30")],
    });
    expect(document.body.textContent).not.toMatch(/R\$\s*\d/u);
  });
});
