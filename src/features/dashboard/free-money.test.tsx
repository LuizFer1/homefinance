import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Recurrence } from "../../domain/model/recurrence";
import { ALIVE } from "../../domain/model/row.fake";
import { nextMonthFreeMoney } from "../../domain/projections/free-money";
import { GRAFITE_TODAY, grafiteState } from "../../domain/projections/grafite.fake";
import { FreeMoneyCard } from "./free-money";

afterEach(cleanup);

const TODAY = "2026-08-10";

function recurrence(overrides: Partial<Recurrence> & { id: string }): Recurrence {
  return {
    ...ALIVE,
    kind: "expense",
    description: "Aluguel",
    amountMinor: 23_000,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    frequency: "monthly",
    scheduleType: "dayOfMonth",
    scheduleN: 10,
    startOn: "2026-06-10",
    endOn: null,
    active: true,
    ...overrides,
  };
}

describe("FreeMoneyCard", () => {
  const series = [
    recurrence({
      id: "01J9F3K2M7QX8YB4TVWZ0DCEH1",
      kind: "income",
      description: "Salário",
      amountMinor: 100_000,
    }),
    recurrence({ id: "01J9F3K2M7QX8YB4TVWZ0DCEH2" }),
  ];
  const state: AppState = {
    ...EMPTY_APP_STATE,
    recurrences: Object.fromEntries(series.map((row) => [row.id, row])),
  };

  it("mostra o que sobra das entradas recorrentes depois das saídas", () => {
    render(<FreeMoneyCard free={nextMonthFreeMoney(state, TODAY)} />);

    const card = screen.getByRole("region", { name: "Dinheiro livre mês que vem" });
    expect(within(card).getByText("Livre em setembro")).toBeDefined();
    expect(screen.getByTestId("free-money").textContent).toContain("770");
    expect(screen.getByTestId("free-money-of").textContent).toMatch(/de R\$\s1\.000,00/u);
    expect(screen.getByTestId("free-money-expense").textContent).toMatch(
      /^R\$\s230,00 já comprometido · 23% da renda fixa$/u,
    );
  });

  const onlyExpense: AppState = {
    ...EMPTY_APP_STATE,
    recurrences: { [series[1]?.id ?? ""]: series[1] as Recurrence },
  };

  it("sem entrada recorrente: 'Já comprometido' em positivo, sem barra, com o convite", () => {
    const onRegisterIncome = vi.fn();
    render(
      <FreeMoneyCard
        free={nextMonthFreeMoney(onlyExpense, TODAY)}
        onRegisterIncome={onRegisterIncome}
      />,
    );

    const card = within(screen.getByRole("region", { name: "Comprometido no mês que vem" }));
    expect(card.getByRole("heading", { name: "Já comprometido em setembro" })).toBeDefined();
    // Positivo e sem "~": nenhuma série é variável.
    expect(card.getByTestId("committed-money").textContent).toMatch(/230,00/u);
    expect(card.getByTestId("committed-money").textContent).not.toContain("-");
    expect(card.getByTestId("committed-money").textContent).not.toContain("−");
    // Sem o número negativo que lia como sentença, sem barra nem marcas.
    expect(screen.queryByTestId("free-money")).toBeNull();
    expect(screen.queryByText(/Livre em/)).toBeNull();
    expect(card.queryByRole("img")).toBeNull();
    expect(screen.queryByTestId("committed-mark-50")).toBeNull();
    expect(card.getByText(/Cadastre o salário como recorrente/)).toBeDefined();

    fireEvent.click(card.getByRole("button", { name: "Cadastrar salário" }));
    expect(onRegisterIncome).toHaveBeenCalledTimes(1);
  });

  it("sem a ação de cadastrar, o convite fica só no texto", () => {
    render(<FreeMoneyCard free={nextMonthFreeMoney(onlyExpense, TODAY)} />);

    expect(screen.queryByRole("button", { name: "Cadastrar salário" })).toBeNull();
    expect(screen.getByText(/Cadastre o salário como recorrente/)).toBeDefined();
  });

  it("com salário recorrente nada muda: Livre em, barra e sem botão de cadastrar", () => {
    render(<FreeMoneyCard free={nextMonthFreeMoney(state, TODAY)} onRegisterIncome={() => {}} />);

    expect(screen.getByText("Livre em setembro")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Cadastrar salário" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Comprometido no mês que vem" })).toBeNull();
    expect(screen.getByTestId("committed-mark-50")).toBeDefined();
  });

  it("o '~' da estimativa fica do tamanho do número, junto dele", () => {
    const variable: AppState = {
      ...EMPTY_APP_STATE,
      recurrences: {
        X: recurrence({ id: "X", description: "Luz", amountMinor: 12_000, variable: true }),
      },
    };
    render(<FreeMoneyCard free={nextMonthFreeMoney(variable, TODAY)} />);

    const card = screen.getByRole("region", { name: "Comprometido no mês que vem" });
    expect(within(card).getByText("~").style.fontSize).toBe("36px");
    expect(within(card).getByTestId("committed-money").style.fontSize).toBe("36px");
  });

  it("a barra do comprometido é neutra e fala só em porcentagem", () => {
    render(<FreeMoneyCard free={nextMonthFreeMoney(state, TODAY)} />);

    const bar = within(
      screen.getByRole("region", { name: "Dinheiro livre mês que vem" }),
    ).getByRole("img");
    expect(bar.getAttribute("aria-label")).toBe("23% das entradas recorrentes já comprometidos");
    expect(bar.outerHTML).not.toMatch(/bg-(income|expense)/);
  });

  it("avisa da estimativa, sem ponto final, quando há série de valor variável", () => {
    const variable: AppState = {
      ...state,
      recurrences: {
        ...state.recurrences,
        "01J9F3K2M7QX8YB4TVWZ0DCEH3": recurrence({
          id: "01J9F3K2M7QX8YB4TVWZ0DCEH3",
          description: "Luz",
          amountMinor: 12_000,
          variable: true,
        }),
      },
    };
    render(<FreeMoneyCard free={nextMonthFreeMoney(variable, TODAY)} />);

    expect(screen.getByText("Inclui a estimativa de contas com valor variável")).toBeDefined();
  });

  it("fixture grafite: 25% da renda fixa já comprometido, com as marcas de 50% e 70%", () => {
    render(<FreeMoneyCard free={nextMonthFreeMoney(grafiteState(), GRAFITE_TODAY)} />);
    expect(screen.getByTestId("free-money-expense").textContent).toMatch(
      /^R\$\s876,00 já comprometido · 25% da renda fixa$/u,
    );
    expect(screen.getByTestId("committed-mark-50")).toBeDefined();
    expect(screen.getByTestId("committed-mark-70")).toBeDefined();
  });
});
