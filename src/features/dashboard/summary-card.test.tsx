import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { CardHeader } from "./summary-card";

afterEach(cleanup);

describe("CardHeader", () => {
  it("o título encolhe com reticências em vez de passar por cima do aside", () => {
    render(
      <CardHeader icon="chart-pie-slice" title="Resumo do mês">
        <span>Parcial · até 7 dez</span>
      </CardHeader>,
    );

    const title = screen.getByRole("heading", { level: 3, name: "Resumo do mês" });
    expect(title.className).toContain("truncate");
    expect(title.className).toContain("min-w-0");
    // `whitespace-nowrap` sem `truncate` era o defeito: o texto vazava sobre o chip.
    expect(title.className).not.toContain("whitespace-nowrap");
  });

  it("o aside não encolhe nem quebra, e o cabeçalho deixa o aside descer de linha", () => {
    render(
      <CardHeader icon="calendar-blank" title="Próximas saídas">
        <span>próximos 30 dias</span>
      </CardHeader>,
    );

    const aside = screen.getByTestId("card-aside");
    expect(aside.className).toContain("shrink-0");
    expect(aside.className).toContain("whitespace-nowrap");
    expect(aside.parentElement?.className).toContain("flex-wrap");
  });

  it("sem aside não desenha o contêiner vazio", () => {
    render(<CardHeader icon="trend-up" title="Ritmo de gastos" />);

    expect(screen.queryByTestId("card-aside")).toBeNull();
  });
});
