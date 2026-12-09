import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import type { MonthTotals } from "../../domain/projections/breakdown";
import { BarChart } from "./bar-chart";

afterEach(cleanup);

function month(month: string, incomeMinor: number, expenseMinor: number): MonthTotals {
  return { month, incomeMinor, expenseMinor };
}

function widthOf(testId: string): string {
  return screen.getByTestId(testId).style.width;
}

describe("BarChart", () => {
  it("escala as duas séries pelo mesmo pico", () => {
    // Escalas independentes fariam uma despesa de R$ 100 desenhar do tamanho
    // de uma receita de R$ 10.000.
    render(<BarChart data={[month("2026-07", 10_000, 5000), month("2026-08", 2500, 0)]} />);

    expect(widthOf("bar-income-2026-07")).toBe("100%");
    expect(widthOf("bar-expense-2026-07")).toBe("50%");
    expect(widthOf("bar-income-2026-08")).toBe("25%");
    expect(widthOf("bar-expense-2026-08")).toBe("0%");
  });

  it("mostra o rótulo abreviado de cada mês", () => {
    render(<BarChart data={[month("2026-07", 100, 0), month("2026-08", 200, 0)]} />);

    expect(screen.getByText("jul")).toBeDefined();
    expect(screen.getByText("ago")).toBeDefined();
  });

  it("não renderiza nada quando a série inteira é zero", () => {
    // Verifica que o componente devolve null, e não que as barras sumiram:
    // um placeholder qualquer passaria na consulta por data-testid.
    const { container } = render(<BarChart data={[month("2026-07", 0, 0)]} />);

    expect(container.firstChild).toBeNull();
  });

  it("não renderiza nada com a série vazia", () => {
    const { container } = render(<BarChart data={[]} />);

    expect(container.firstChild).toBeNull();
  });

  it("mês sem lançamento vira '—' e 'sem lançamentos', sem barra para tocar", () => {
    render(<BarChart data={[month("2026-07", 0, 0), month("2026-08", 2500, 1000)]} />);

    expect(screen.getByText("—")).toBeDefined();
    expect(screen.getByText("sem lançamentos")).toBeDefined();
    expect(screen.queryByTestId("bar-pick-2026-07")).toBeNull();
    expect(screen.getByText("sobrou")).toBeDefined();
  });

  it("o valor aparece ao tocar na barra, um mês por vez", () => {
    render(<BarChart data={[month("2026-07", 10_000, 5000), month("2026-08", 2500, 0)]} />);

    fireEvent.click(screen.getByTestId("bar-pick-2026-07"));
    expect(screen.getByTestId("bar-detail-2026-07").textContent).toMatch(/Receita R\$\s100,00/u);

    fireEvent.click(screen.getByTestId("bar-pick-2026-08"));
    expect(screen.queryByTestId("bar-detail-2026-07")).toBeNull();
    expect(screen.getByTestId("bar-detail-2026-08").textContent).toMatch(/Despesa R\$\s0,00/u);
  });

  it("o botão da barra diz receita e despesa para o leitor de tela", () => {
    render(<BarChart data={[month("2026-07", 10_000, 5000)]} />);

    expect(screen.getByTestId("bar-pick-2026-07").getAttribute("aria-label")).toMatch(
      /^julho de 2026: receita R\$\s100,00, despesa R\$\s50,00$/u,
    );
  });
});
