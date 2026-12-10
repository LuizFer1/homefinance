import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { AmountField } from "./amount-field";

afterEach(cleanup);

/** Corpo em px do bloco "R$ valor" (o pai do campo). */
function fontSizeOf(digits: string): number {
  render(<AmountField id="valor" digits={digits} onDigits={() => {}} />);
  const box = screen.getByLabelText("Valor").parentElement as HTMLElement;
  return Number.parseInt(box.style.fontSize, 10);
}

describe("AmountField", () => {
  it("valor curto fica no corpo cheio de 44 px", () => {
    expect(fontSizeOf("123456")).toBe(44);
  });

  it("até R$ 1.234.567,89 (12 caracteres) já encolhe, e R$ 10 milhões encolhe mais", () => {
    const sete = fontSizeOf("123456789");
    cleanup();
    const dez = fontSizeOf("1000000000");
    cleanup();
    const cem = fontSizeOf("10000000000");

    expect(sete).toBeLessThan(44);
    expect(dez).toBeLessThan(sete);
    expect(cem).toBeLessThan(dez);
  });

  it("o campo não perde dígito: mostra o valor inteiro mascarado", () => {
    render(<AmountField id="valor" digits="1000000000" onDigits={() => {}} />);

    expect((screen.getByLabelText("Valor") as HTMLInputElement).value).toBe("10.000.000,00");
  });

  it("a largura em ch conta ponto e vírgula pela metade", () => {
    render(<AmountField id="valor" digits="1000000000" onDigits={() => {}} />);

    // 13 caracteres, 3 deles pontuação: 13 − 1,5 colunas + 0,5 de folga.
    expect((screen.getByLabelText("Valor") as HTMLInputElement).style.width).toBe("12ch");
  });

  it("com menos de três dígitos mostra a legenda dos centavos, ligada ao campo", () => {
    render(<AmountField id="valor" digits="50" onDigits={() => {}} />);

    expect(screen.getByText(/Digite com os centavos/)).toBeDefined();
    expect(screen.getByLabelText("Valor").getAttribute("aria-describedby")).toContain(
      "valor-legend",
    );
  });

  it("vazio também mostra; com três dígitos ou mais a legenda some", () => {
    const { rerender } = render(<AmountField id="valor" digits="" onDigits={() => {}} />);
    expect(screen.getByText(/Digite com os centavos/)).toBeDefined();

    rerender(<AmountField id="valor" digits="500" onDigits={() => {}} />);
    expect(screen.queryByText(/Digite com os centavos/)).toBeNull();
    expect(screen.getByLabelText("Valor").getAttribute("aria-describedby")).toBeNull();
  });

  it("o erro cede o lugar à legenda", () => {
    render(<AmountField id="valor" digits="" onDigits={() => {}} error="Informe o valor." />);

    expect(screen.queryByText(/Digite com os centavos/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("Informe o valor.");
  });

  it("o nome acessível pode ser trocado, sem perder o campo", () => {
    render(<AmountField id="valor" label="Valor de novembro" digits="" onDigits={() => {}} />);

    expect(screen.getByLabelText("Valor de novembro")).toBeDefined();
  });
});
