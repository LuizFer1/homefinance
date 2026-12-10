import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { BudgetBar } from "./budget-bar";

afterEach(cleanup);

describe("BudgetBar", () => {
  it("no nível warning mostra o ícone de atenção e o texto 'Perto do limite'", () => {
    render(<BudgetBar ratio={0.85} level="warning" label="Limite de Mercado" />);
    expect(screen.getByTestId("icon-warning-circle")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe(
      "Perto do limite: 85% usado",
    );
  });

  it("no nível ok não tem o ícone", () => {
    render(<BudgetBar ratio={0.3} level="ok" label="Limite de Mercado" />);
    expect(screen.queryByTestId("icon-warning-circle")).toBeNull();
  });
});
