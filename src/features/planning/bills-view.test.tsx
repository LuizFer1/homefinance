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
import { ALIVE } from "../../domain/model/row.fake";
import { listTransactions } from "../../domain/projections/selectors";
import { occurrenceKey } from "../../domain/recurrence/schedule";
import { hideValues } from "../privacy/privacy";
import { BillsView } from "./bills-view";

const TODAY = "2026-12-27";
/** Fecha dia 5 e vence dia 12. */
const nu = card("nu", { name: "Nubank" });

afterEach(() => {
  cleanup();
  hideValues.value = false;
});

function open(parts: Parameters<typeof world>[0] = {}, today = TODAY, business = false) {
  const state = world(parts);
  const calls = {
    onOpenInvoices: vi.fn(),
    onAddCard: vi.fn(),
    onRegisterIncome: vi.fn(),
    onEdit: vi.fn(),
  };
  const items = listTransactions(state);
  render(<BillsView state={state} items={items} today={today} business={business} {...calls} />);
  return calls;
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
  it("mostra o que sobra das repetições do mês que vem", () => {
    open({
      recurrences: [salary, rent],
      transactions: [purchase("Padaria", null, "2026-12-20")],
    });
    expect(screen.getByText("Livre em janeiro")).toBeDefined();
    expect(text(screen.getByTestId("free-money"))).toContain("R$ 3.350,00");
    expect(text(screen.getByTestId("free-money-expense"))).toContain("R$ 1.850,00");
  });

  it("sem renda fixa convida a cadastrar o salário; sem repetição alguma some", () => {
    const { onRegisterIncome } = open({ recurrences: [rent] });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar salário" }));
    expect(onRegisterIncome).toHaveBeenCalledOnce();
    cleanup();
    open();
    expect(screen.queryByText(/em janeiro/)).toBeNull();
  });

  it("na conta comercial o convite fala em receita, e não em salário", () => {
    const { onRegisterIncome } = open({ recurrences: [rent] }, TODAY, true);
    expect(screen.queryByText(/salário/i)).toBeNull();
    expect(screen.getByText(/Cadastre uma receita recorrente/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar receita" }));
    expect(onRegisterIncome).toHaveBeenCalledOnce();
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
    expect(onOpenInvoices).toHaveBeenLastCalledWith("nu", "2027-01");
    fireEvent.click(group("Cartões").getByRole("button", { name: /Inter/ }));
    expect(onOpenInvoices).toHaveBeenLastCalledWith("inter", "2027-01");
    expect(screen.queryByText("Cadastrar cartão")).toBeNull();
  });

  it("com próxima, a vencida é só contada; o toque abre o mês mostrado", () => {
    const { onOpenInvoices } = open({
      methods: [nu],
      transactions: [
        purchase("o", "nu", "2026-10-20", 10_000),
        purchase("a", "nu", "2026-11-20", 30_000),
        purchase("b", "nu", "2026-12-20", 7_000),
      ],
      payments: [payment("p", "nu", "2026-11")],
    });
    const row = group("Cartões").getByRole("button", { name: /Nubank/ });
    expect(text(row)).toContain("Vence 12 jan · aberta · 1 vencida não marcada");
    expect(text(row)).toContain("R$ 70,00");
    fireEvent.click(row);
    expect(onOpenInvoices).toHaveBeenLastCalledWith("nu", "2027-01");
  });

  it("sem próxima, a vencida aparece como Vencida e abre o mês dela", () => {
    const { onOpenInvoices } = open({
      methods: [nu],
      transactions: [
        purchase("s", "nu", "2026-08-20", 5_000),
        purchase("o", "nu", "2026-09-20", 10_000),
        purchase("n", "nu", "2026-10-20", 20_000),
        purchase("a", "nu", "2026-11-20", 30_000),
      ],
      payments: [payment("p", "nu", "2026-09")],
    });
    const row = group("Cartões").getByRole("button", { name: /Nubank/ });
    expect(text(row)).toContain("Venceu 12 dez · mais 2 vencidas não marcadas");
    expect(text(row)).toContain("R$ 300,00");
    expect(within(row).getByText("Vencida")).toBeDefined();
    fireEvent.click(row);
    expect(onOpenInvoices).toHaveBeenLastCalledWith("nu", "2026-12");
  });

  it("a vencida do ano passado diz o ano", () => {
    open(
      {
        methods: [nu],
        transactions: [
          purchase("o", "nu", "2026-10-20", 10_000),
          purchase("a", "nu", "2026-11-20", 30_000),
        ],
        payments: [payment("p", "nu", "2026-11")],
      },
      "2027-01-20",
    );
    expect(text(group("Cartões").getByRole("button"))).toContain("Venceu 12 dez 2026");
  });

  it("fatura aberta com mais estorno que compra é crédito, sem o til", () => {
    open({
      methods: [nu],
      transactions: [purchase("a", "nu", "2026-12-20", 5_000, { kind: "income" })],
    });
    const row = group("Cartões").getByRole("button");
    expect(text(row)).toContain("Vence 12 jan · aberta · crédito");
    expect(text(within(row).getByTestId("card-amount"))).toBe("−R$ 50,00");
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
    expect(row("Geladeira 2")).toBe("parcela 2 de 4 · na fatura de jan");
    expect(row("Geladeira")).toBe("parcela 3 de 4 · na fatura de fev");
    expect(row("Luz")).toBe("↻ mensal · a confirmar");
    expect(row("Salário")).toBe("↻ mensal");
    // Só o que já foi gravado abre alguma coisa.
    expect(screen.queryByRole("button", { name: /Luz/ })).toBeNull();
  });

  it("com dois cartões completos a linha diz o nome da fatura", () => {
    open({
      methods: [nu, card("inter")],
      transactions: [purchase("Livro", "nu", "2026-12-28")],
    });
    const row = screen.getByText("Livro").closest("li") as HTMLElement;
    expect(text(within(row).getByTestId("bill-support"))).toBe(
      "Sem categoria · na fatura Nubank de jan",
    );
  });

  it("receita vai com + e verde, despesa com menos, e a estimada se anuncia aproximada", () => {
    open({
      transactions: [
        purchase("Freela", null, "2026-12-28", 100_000, { kind: "income" }),
        purchase("Livro", null, "2026-12-29", 23_000),
        purchase("Luz", null, "2026-12-30", 17_991, { estimated: true }),
      ],
    });
    const row = (name: string) => within(screen.getByText(name).closest("li") as HTMLElement);
    const amount = (name: string) => row(name).getByTestId("bill-amount");
    expect(text(amount("Freela"))).toBe("+R$ 1.000,00");
    expect(amount("Freela").className).toContain("text-income-fg");
    expect(text(amount("Livro"))).toBe("−R$ 230,00");
    expect(amount("Livro").className).not.toContain("text-income-fg");
    expect(text(amount("Luz"))).toBe("aproximadamente −R$ 179,91");
    expect(text(row("Luz").getByTestId("bill-support"))).toContain("a confirmar");
  });

  it("transferência e oculto dizem o que são, com o sinal certo e sem citar a fatura", () => {
    open({
      methods: [nu],
      transactions: [
        purchase("Para a poupança", "nu", "2026-12-28", 5_000, { reportState: "transfer" }),
        purchase("Presente", "nu", "2026-12-29", 5_000, { reportState: "hidden" }),
      ],
    });
    const row = (name: string) => within(screen.getByText(name).closest("li") as HTMLElement);
    expect(text(row("Para a poupança").getByTestId("bill-support"))).toBe("Transferência · Nubank");
    expect(text(row("Presente").getByTestId("bill-support"))).toBe("Oculto · Nubank");
    const amount = row("Para a poupança").getByTestId("bill-amount");
    expect(text(amount)).toBe("−R$ 50,00");
    expect(amount.className).not.toContain("text-income-fg");
  });

  it("categoria apagada não empresta o nome; cashback aparece na linha", () => {
    const state = world({});
    const gone = {
      ...ALIVE,
      id: "GONE",
      name: "Assinaturas",
      icon: "tag",
      color: "sky",
      kind: "expense",
      deletedAt: ALIVE.updatedAt,
    } as const;
    const item = purchase("Livro", null, "2026-12-28", 5_000, {
      categoryId: "GONE",
      cashbackMinor: 1_000,
    });
    render(
      <BillsView
        state={{ ...state, categories: { GONE: gone }, transactions: { Livro: item } }}
        items={[item]}
        today={TODAY}
        onOpenInvoices={vi.fn()}
        onAddCard={vi.fn()}
        onRegisterIncome={vi.fn()}
        onEdit={vi.fn()}
      />,
    );
    expect(text(screen.getByTestId("bill-support"))).toBe("Categoria removida · R$ 10,00 de volta");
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
    expect(onOpenInvoices).toHaveBeenCalledWith("nu", "2027-01");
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
