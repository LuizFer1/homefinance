import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import { ALIVE } from "../../domain/model/row.fake";
import {
  GRAFITE_TODAY,
  grafiteState,
  ONE_OFF_TODAY,
  oneOffState,
} from "../../domain/projections/grafite.fake";
import { listTransactions } from "../../domain/projections/selectors";
import { movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { DashboardPage } from "../dashboard/dashboard-page";
import { HistorySheet } from "../dashboard/history-sheet";
import { HomePage } from "../home/home-page";
import { BillsView } from "../planning/bills-view";
import { ReservesPage } from "../reserves/reserves-page";
import { FilterSummary } from "../transactions/transaction-filters";
import { TransactionList } from "../transactions/transaction-list";
import { Money, shortBRL, signedBRL } from "../ui/money";
import { hideValues, initPrivacy, MASK, MASK_DOTS, PRIVACY_KEY, setHideValues } from "./privacy";
import { PrivacyToggle } from "./privacy-toggle";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    data,
  };
}

beforeEach(() => initPrivacy(memoryStorage()));
afterEach(() => {
  cleanup();
  initPrivacy(memoryStorage());
});

describe("preferência", () => {
  it("nasce desligada e lê a escolha gravada", () => {
    expect(hideValues.value).toBe(false);
    initPrivacy(memoryStorage({ [PRIVACY_KEY]: "1" }));
    expect(hideValues.value).toBe(true);
  });

  it("grava ao alternar", () => {
    const storage = memoryStorage();
    initPrivacy(storage);
    setHideValues(true);
    expect(storage.data.get(PRIVACY_KEY)).toBe("1");
    setHideValues(false);
    expect(storage.data.get(PRIVACY_KEY)).toBe("0");
  });

  it("storage que lança não derruba: vale na sessão", () => {
    const quebrado = {
      getItem: () => {
        throw new Error("negado");
      },
      setItem: () => {
        throw new Error("negado");
      },
    };
    expect(() => initPrivacy(quebrado)).not.toThrow();
    expect(hideValues.value).toBe(false);
    expect(() => setHideValues(true)).not.toThrow();
    expect(hideValues.value).toBe(true);
  });
});

describe("botão", () => {
  it("alterna aria-pressed e a máscara", () => {
    render(<PrivacyToggle />);
    const botao = screen.getByRole("button", { name: "Ocultar valores" });
    expect(botao.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(botao);
    expect(botao.getAttribute("aria-pressed")).toBe("true");
    expect(hideValues.value).toBe(true);

    fireEvent.click(botao);
    expect(botao.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("formatadores", () => {
  it("mascaram Money e texto corrido, inclusive para leitor de tela", () => {
    setHideValues(true);
    const { container } = render(<Money minor={123_456} size={44} />);
    expect(container.textContent).not.toMatch(/\d/);
    expect(container.textContent).toContain("valor oculto");
    expect(signedBRL(-5_000, "always")).toBe(MASK);
  });
});

describe("uma máscara só, sem sinal (INI-8)", () => {
  it("Money, texto corrido e número curto usam os mesmos pontos", () => {
    setHideValues(true);
    const { container } = render(<Money minor={-123_456} size={44} />);
    // Parte visível: "R$" e os pontos, sem espaçamento entre letras nem sinal.
    const visivel = container.querySelector("[aria-hidden='true']");
    expect(visivel?.textContent).toBe("R$••••");
    expect(container.innerHTML).not.toContain("tracking-[0.1em]");
    expect(signedBRL(-5_000, "always")).toBe(`R$ ${MASK_DOTS}`);
    expect(signedBRL(5_000, "always")).toBe(signedBRL(-5_000, "always"));
    expect(shortBRL(5_000_000)).toBe(MASK_DOTS);
  });

  it("o Início não deixa sinal ao lado dos pontos: receita e despesa ficam indistintas", () => {
    setHideValues(true);
    const { container } = render(
      <HomePage
        items={Object.values(
          stateOf({
            transactions: [
              tx("a", "income", 10_000, "2026-09-02"),
              tx("b", "expense", 5_000, "2026-09-03"),
            ],
          }).transactions,
        )}
        state={stateOf({
          transactions: [
            tx("a", "income", 10_000, "2026-09-02"),
            tx("b", "expense", 5_000, "2026-09-03"),
          ],
        })}
        profile={null}
        today="2026-09-20"
        onCompose={vi.fn()}
        onImport={vi.fn()}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenStatement={vi.fn()}
        onOpenBills={vi.fn()}
        onOpenSummary={vi.fn()}
      />,
    );
    const texto = container.textContent ?? "";
    expect(texto).toContain(MASK_DOTS);
    expect(texto).not.toMatch(/[+−-]\s?(R\$\s?)?•/u);
    expect(texto).not.toMatch(/•\s+•/u);
  });

  it("o saldo do filtro negativo sai so com os pontos, sem o menos (INI-8)", () => {
    setHideValues(true);
    const items = Object.values(
      stateOf({ transactions: [tx("d", "expense", 5_000, "2026-09-03")] }).transactions,
    );
    render(<FilterSummary items={items} />);

    expect(screen.getByTestId("filter-balance").textContent).toBe(MASK);

    cleanup();
    setHideValues(false);
    render(<FilterSummary items={items} />);
    // Com os valores à mostra o sinal continua: a máscara é que não pode revelá-lo.
    expect(screen.getByTestId("filter-balance").textContent).toMatch(/^−R\$\s?50,00$/u);
  });

  it("a sobra media negativa do Resumo sai so com os pontos, sem o menos (INI-8)", () => {
    setHideValues(true);
    const { container } = render(
      <HistorySheet
        open
        bars={[{ month: "2026-08", incomeMinor: 100_000, expenseMinor: 300_000 }]}
        average={{ averageMinor: -200_000, months: 1 }}
        onClose={vi.fn()}
      />,
    );

    expect(container.textContent).toContain(MASK);
    expect(container.textContent).not.toMatch(/[−-]\s?R\$/u);
    expect(leaks(container)).toEqual([]);
  });
});

/** Valor em reais com centavos ou "R$ <dígito>": o que não pode aparecer. */
const LEAK = /\d{1,3}(\.\d{3})*,\d{2}|R\$\s?\d/;

function leaks(container: Element): string[] {
  const found: string[] = [];
  const nodes = [container, ...container.querySelectorAll("*")];
  for (const node of nodes) {
    const own = Array.from(node.childNodes)
      .filter((child) => child.nodeType === 3)
      .map((child) => child.textContent ?? "")
      .join("");
    const texts = [own, node.getAttribute("title"), node.getAttribute("aria-label")];
    for (const text of texts) if (text && LEAK.test(text)) found.push(text);
  }
  return found;
}

describe("com a máscara ligada nenhuma tela mostra valor", () => {
  const MOR = "01J9F3K2M7QX8YB4TVWZ0DCEH3";
  const EMERGENCY = "01J9F3K2M7QX8YB4TVWZ0DCEH1";
  const GOAL = "01J9F3K2M7QX8YB4TVWZ0DCEH2";
  const state = {
    ...stateOf({
      transactions: [
        tx("sal", "income", 650_000, "2026-09-05"),
        tx("mer", "expense", 80_050, "2026-09-08", MOR, { cashbackMinor: 801 }),
        tx("est", "expense", 12_300, "2026-09-09", MOR, { estimated: true }),
        tx("ago", "expense", 395_000, "2026-08-05", MOR),
        tx("jul", "expense", 395_000, "2026-07-05", MOR),
      ],
      reserves: [
        reserve(EMERGENCY, {
          kind: "emergency",
          name: "Reserva",
          multiple: 6,
          essentialCategoryIds: [MOR],
        }),
        reserve(GOAL, { name: "Viagem", targetMinor: 600_000, deadline: "2027-07" }),
      ],
      movements: [
        movement("m1", EMERGENCY, 1_000_000, "2026-08-10"),
        movement("m2", GOAL, 420_000, "2026-09-12"),
      ],
    }),
    categories: {
      [MOR]: {
        ...ALIVE,
        id: MOR,
        name: "Moradia",
        icon: "house",
        color: "sky" as const,
        kind: "expense" as const,
      },
    },
  };
  const items = Object.values(state.transactions).sort((a, b) =>
    a.occurredOn < b.occurredOn ? 1 : -1,
  );

  it("sanidade: desligada, as telas mostram valores", () => {
    const { container } = render(
      <TransactionList
        items={items}
        state={state}
        today="2026-09-20"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );
    expect(leaks(container).length).toBeGreaterThan(0);
  });

  it.each([
    [
      "Home",
      () => (
        <HomePage
          items={items}
          state={state}
          profile={null}
          today="2026-09-20"
          onCompose={vi.fn()}
          onImport={vi.fn()}
          onEdit={vi.fn()}
          onConfirm={vi.fn()}
          onOpenSettings={vi.fn()}
          onOpenStatement={vi.fn()}
          onOpenBills={vi.fn()}
          onOpenSummary={vi.fn()}
        />
      ),
    ],
    ["Dashboard", () => <DashboardPage items={items} state={state} today="2026-09-20" />],
    [
      "Lançamentos",
      () => (
        <TransactionList
          items={items}
          state={state}
          today="2026-09-20"
          currentUserId={null}
          onEdit={vi.fn()}
        />
      ),
    ],
    [
      "Reservas",
      () => (
        <ReservesPage
          state={state}
          today="2026-09-20"
          onOpen={vi.fn()}
          onNew={vi.fn()}
          onDeposit={vi.fn()}
          onWithdraw={vi.fn()}
          onEdit={vi.fn()}
          onCreateEmergency={vi.fn()}
        />
      ),
    ],
  ])("%s", (_name, view) => {
    setHideValues(true);
    const { container } = render(view());
    expect(leaks(container)).toEqual([]);
  });

  describe("sheets do Resumo", () => {
    // Os sheets só montam o corpo quando abrem: o teste da página fechada não os cobre.
    const MONTHLY = "01J9F3K2M7QX8YB4TVWZ0DCEH4";
    const series = ["Aluguel", "Luz", "Internet", "Academia"].map((description, index) => ({
      ...ALIVE,
      id: `${MONTHLY.slice(0, 25)}${index + 5}`,
      kind: "expense" as const,
      description,
      amountMinor: 23_000 + index,
      currency: "BRL" as const,
      categoryId: MOR,
      paymentMethodId: null,
      cashbackMinor: null,
      frequency: "monthly" as const,
      scheduleType: "dayOfMonth" as const,
      scheduleN: 21 + index,
      startOn: "2026-06-21",
      endOn: null,
      active: true,
      variable: index === 1,
    }));
    const others = ["A", "B", "C", "D", "E"].map((id, index) =>
      tx(`x${id}`, "expense", 1_000 + index, `2026-09-1${index}`, null, { description: id }),
    );
    const categories = Object.fromEntries(
      ["A", "B", "C", "D", "E"].map((id) => [
        id,
        { ...state.categories[MOR], id, name: `Cat ${id}` },
      ]),
    );
    const full = {
      ...state,
      categories: { ...state.categories, ...categories },
      recurrences: Object.fromEntries(series.map((row) => [row.id, row])),
      budgets: { b: { ...ALIVE, id: "b", categoryId: MOR, limitMinor: 100_000 } },
    };
    const all = [
      ...items,
      ...others.map((row, index) => ({ ...row, categoryId: ["A", "B", "C", "D", "E"][index] })),
    ] as typeof items;

    it.each([
      ["Saídas por dia", "Saídas por dia"],
      ["Últimos 6 meses", "Últimos 6 meses"],
      ["Ver as 6 categorias", "Todas as categorias"],
    ])("%s", (button, title) => {
      setHideValues(true);
      const { container } = render(<DashboardPage items={all} state={full} today="2026-09-20" />);

      expect(leaks(container)).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: button }));

      const sheet = Array.from(container.querySelectorAll("dialog")).find((item) => item.open);
      expect(sheet?.getAttribute("aria-label")).toBe(title);
      expect(
        sheet?.querySelectorAll("li, [data-testid^='heat-day-'], [data-testid^='bar-']").length,
      ).toBeGreaterThan(0);
      expect(leaks(container)).toEqual([]);
    });

    it("as próximas saídas, agora em Planejar, também saem mascaradas", () => {
      setHideValues(true);
      const { container } = render(
        <BillsView
          state={full}
          items={all}
          today="2026-09-20"
          onOpenInvoices={vi.fn()}
          onAddCard={vi.fn()}
          onRegisterIncome={vi.fn()}
          onEdit={vi.fn()}
        />,
      );

      const list = screen.getByRole("region", { name: "Próximos 30 dias" });
      expect(list.querySelectorAll("li").length).toBeGreaterThanOrEqual(4);
      expect(list.textContent).toContain(MASK_DOTS);
      expect(leaks(container)).toEqual([]);
    });

    it("o valor mostrado ao tocar na barra do histórico também sai mascarado", () => {
      setHideValues(true);
      const { container } = render(<DashboardPage items={all} state={full} today="2026-09-20" />);

      fireEvent.click(screen.getByRole("button", { name: "Últimos 6 meses" }));
      fireEvent.click(screen.getByTestId("bar-pick-2026-08"));

      expect(screen.getByTestId("bar-detail-2026-08").textContent).toContain(MASK);
      expect(leaks(container)).toEqual([]);
    });

    it("o dia aberto pelo calendário também não mostra valor", () => {
      setHideValues(true);
      const { container } = render(<DashboardPage items={all} state={full} today="2026-09-20" />);

      fireEvent.click(screen.getByRole("button", { name: "Saídas por dia" }));
      fireEvent.click(screen.getByTestId("heat-day-8"));

      expect(screen.getByText(/1 saída/)).toBeDefined();
      expect(leaks(container)).toEqual([]);
    });
  });

  it("Resumo da fixture grafite: previsão, fechar no zero e reservas sem R$, porcentagens ficam", () => {
    setHideValues(true);
    const grafite = grafiteState();
    const { container } = render(
      <DashboardPage items={listTransactions(grafite)} state={grafite} today={GRAFITE_TODAY} />,
    );
    expect(leaks(container)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /^Previsão do mês/ }));
    expect(leaks(container)).toEqual([]);
    expect(screen.getByTestId("forecast-line").textContent).toContain(MASK);
    expect(screen.getByTestId("savings-rate").textContent).toContain("11%");
    expect(screen.getByTestId("savings-pace").textContent).toContain("27%");
  });

  it("Resumo com gasto único e lançamento futuro: o complemento da frase e o chip ficam mascarados", () => {
    setHideValues(true);
    const state = oneOffState();
    state.transactions["1220-1-FUTURO"] = tx("1220-1-FUTURO", "expense", 65_060, "2026-12-20");
    const { container } = render(
      <DashboardPage items={listTransactions(state)} state={state} today={ONE_OFF_TODAY} />,
    );
    expect(leaks(container)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /^Previsão do mês/ }));
    expect(leaks(container)).toEqual([]);
    const line = screen.getByTestId("forecast-line").textContent ?? "";
    expect(line).toContain("gastos únicos");
    expect(line.split(MASK)).toHaveLength(3);
    expect(screen.getByTestId("partial-chip").textContent).toBe(`Inclui ${MASK} com data futura`);
  });

  it("estado vazio não quebra", () => {
    setHideValues(true);
    const { container } = render(
      <DashboardPage items={[]} state={EMPTY_APP_STATE} today="2026-09-20" />,
    );
    expect(leaks(container)).toEqual([]);
  });
});
