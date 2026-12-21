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

  it("não anima ao abrir; mudou com a tela aberta, parte do tamanho anterior", () => {
    const { rerender } = render(<BudgetBar ratio={0.5} level="ok" label="Limite" />);
    const fill = () => screen.getByRole("progressbar").firstElementChild as HTMLElement;
    expect(fill().dataset.grow).toBeUndefined();
    expect(fill().style.transform).toBe("translateX(-50%)");

    rerender(<BudgetBar ratio={1.4} level="over" label="Limite" />);
    expect(fill().dataset.grow).toBe("true");
    expect(fill().style.getPropertyValue("--hf-from")).toBe("translateX(-50%)");
    // Passou de 100%: a barra enche, sem sair do trilho.
    expect(fill().style.transform).toBe("translateX(0%)");

    // Entrar em atenção acrescenta o ícone sem remontar a barra.
    rerender(<BudgetBar ratio={0.9} level="warning" label="Limite" />);
    expect(fill().style.getPropertyValue("--hf-from")).toBe("translateX(0%)");
  });

  it("no nível ok não tem o ícone", () => {
    render(<BudgetBar ratio={0.3} level="ok" label="Limite de Mercado" />);
    expect(screen.queryByTestId("icon-warning-circle")).toBeNull();
  });
});
