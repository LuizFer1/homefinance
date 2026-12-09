import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { AmountField } from "./sheet-parts";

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
});
