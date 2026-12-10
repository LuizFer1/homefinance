import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { hideValues } from "../privacy/privacy";
import {
  compactBRL,
  FitAmount,
  fittedSize,
  MINUS,
  Money,
  moneyParts,
  shortBRL,
  signedBRL,
  sizeToFit,
} from "./money";

afterEach(cleanup);

describe("moneyParts", () => {
  it("separa inteiro com milhar e centavos com vírgula", () => {
    expect(moneyParts(430530)).toEqual({ sign: "", whole: "4.305", cents: ",30" });
  });

  it("usa o menos tipográfico, não o hífen", () => {
    expect(moneyParts(-25430).sign).toBe(MINUS);
    expect(MINUS).toBe("−");
  });

  it("põe + só quando pedido e só em positivo", () => {
    expect(moneyParts(100, "always").sign).toBe("+");
    expect(moneyParts(0, "always").sign).toBe("");
    expect(moneyParts(100).sign).toBe("");
  });
});

describe("signedBRL", () => {
  it("monta o texto corrido com sinal", () => {
    expect(signedBRL(-25430)).toBe(`${MINUS}R$ 254,30`);
    expect(signedBRL(650000, "always")).toBe("+R$ 6.500,00");
  });
});

describe("compactBRL", () => {
  const plain = (text: string) => text.replace(/ /g, " ");

  it("valor redondo sai sem centavos; quebrado, com eles", () => {
    expect(plain(compactBRL(50_000))).toBe("R$ 500");
    expect(plain(compactBRL(33_333))).toBe("R$ 333,33");
    expect(plain(compactBRL(123_456_700))).toBe("R$ 1.234.567");
  });
});

describe("Money", () => {
  it("expõe o valor inteiro de uma vez para o leitor de tela", () => {
    render(<Money minor={-100} size={44} testId="saldo" />);

    expect(screen.getByTestId("saldo").textContent).toContain(`${MINUS}R$ 1,00`);
  });
});

describe("Money com fit", () => {
  const sizeOf = (testId: string) => (screen.getByTestId(testId) as HTMLElement).style.fontSize;

  it("valor curto fica no tamanho cheio", () => {
    render(<Money minor={430_530} size={44} fit testId="saldo" />);
    expect(sizeOf("saldo")).toBe("44px");
  });

  it("−R$ 1.234.567,89 e R$ 12.345.678,90 encolhem para caber em 360 px", () => {
    render(
      <>
        <Money minor={-123_456_789} size={44} fit testId="negativo" />
        <Money minor={1_234_567_890} size={44} fit testId="grande" />
      </>,
    );
    // Cada degrau é determinístico pelo comprimento do texto, e nunca há truncate.
    expect(sizeOf("negativo")).toBe("40px");
    expect(sizeOf("grande")).toBe("40px");
    expect(screen.getByTestId("negativo").className).not.toContain("truncate");
  });

  it("sem fit o tamanho não muda, por maior que seja o valor", () => {
    render(<Money minor={-123_456_789} size={44} testId="fixo" />);
    expect(sizeOf("fixo")).toBe("44px");
  });

  it("o degrau só desce: mais caracteres nunca dão fonte maior", () => {
    const sizes = [8, 11, 12, 13, 14, 15, 18].map((chars) => fittedSize(44, chars));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(sizes[0]).toBe(44);
    expect(sizes.at(-1)).toBeLessThan(40);
  });

  it("com valores ocultos a máscara curta fica no tamanho cheio", () => {
    hideValues.value = true;
    render(<Money minor={-123_456_789} size={44} fit testId="oculto" />);
    expect(sizeOf("oculto")).toBe("44px");
    hideValues.value = false;
  });
});

describe("FitAmount (quadros de meia largura)", () => {
  const sizeOf = (testId: string) =>
    Number.parseInt((screen.getByTestId(testId) as HTMLElement).style.fontSize, 10);

  it("R$ 12.000,00 e R$ 21.000,00 encolhem um pouco, e valores maiores encolhem mais, sem truncate", () => {
    render(
      <>
        <FitAmount minor={1_200_000} size={18} testId="doze-mil" />
        <FitAmount minor={2_100_000} size={18} testId="vinte-e-um-mil" />
        <FitAmount minor={12_345_678_90} size={18} testId="grande" />
      </>,
    );

    // Medido em 360 px: 9 caracteres a 16 px ocupam ~105 px dos 111 do quadro.
    expect(sizeOf("doze-mil")).toBe(16);
    expect(sizeOf("vinte-e-um-mil")).toBe(16);
    expect(sizeOf("grande")).toBeLessThan(sizeOf("doze-mil"));
    // O texto é inteiro: nada de reticências, e a classe não corta.
    expect((screen.getByTestId("doze-mil").textContent ?? "").replace(/ /gu, " ")).toBe(
      "R$ 12.000,00",
    );
    expect(screen.getByTestId("grande").className).not.toContain("truncate");
    expect(screen.getByTestId("grande").className).toContain("whitespace-nowrap");
  });

  it("valor curto fica no corpo cheio", () => {
    render(<FitAmount minor={85_000} size={18} testId="curto" />);
    expect(sizeOf("curto")).toBe(18);
  });

  it("o corpo só desce: mais caracteres nunca dão fonte maior, e há um piso legível", () => {
    const sizes = [4, 6, 8, 9, 10, 12, 13, 16, 30].map((chars) => sizeToFit(18, chars, 108));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(sizes[0]).toBe(18);
    expect(sizes.at(-1)).toBe(11);
  });
});

describe("shortBRL", () => {
  it("abrevia por escala e arredonda", () => {
    expect(shortBRL(85_000)).toBe("850");
    expect(shortBRL(130_000)).toBe("1,3 mil");
    expect(shortBRL(200_000)).toBe("2 mil");
    expect(shortBRL(250_000_000)).toBe("2,5 mi");
  });

  it("oculta o valor com a privacidade ligada", () => {
    hideValues.value = true;
    expect(shortBRL(130_000)).toBe("••••");
    hideValues.value = false;
  });
});
