import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { BrandMark } from "./brand-mark";

afterEach(cleanup);

describe("BrandMark", () => {
  it("desenha o telhado e o ponto dourado em vetor, no tamanho pedido", () => {
    const { container } = render(<BrandMark size={44} />);

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("circle")?.getAttribute("fill")).toBe("#E2C15A");
    expect(screen.getByTestId("brand-mark").style.width).toBe("44px");
  });

  it("e decorativa: fora da árvore de acessibilidade", () => {
    render(<BrandMark />);

    expect(screen.getByTestId("brand-mark").getAttribute("aria-hidden")).toBe("true");
  });
});
