import { cleanup, render } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { goalAriaLabel, MeterGoal, MonthsMeter } from "./months-meter";

afterEach(cleanup);

describe("MonthsMeter", () => {
  it("oito segmentos; o quarto 90% cheio em 3,9 meses", () => {
    const { container } = render(<MonthsMeter months={3.9} height={8} />);
    const fills = container.querySelectorAll<HTMLElement>("[data-fill]");
    expect(fills).toHaveLength(8);
    expect(fills[3]?.style.width).toBe("90%");
    expect(fills[4]?.style.width).toBe("0%");
  });

  it("parte removida desenhada na cor de despesa", () => {
    const { container } = render(<MonthsMeter months={3.8} removedMonths={0.1} height={8} />);
    expect(container.querySelectorAll("[data-removed]").length).toBeGreaterThan(0);
  });

  it("sem retirada não desenha parte removida", () => {
    const { container } = render(<MonthsMeter months={3.8} height={8} />);
    expect(container.querySelectorAll("[data-removed]")).toHaveLength(0);
  });

  it("tracejado (estado vazio): oito segmentos de 14px sem preenchimento", () => {
    const { container } = render(<MonthsMeter months={0} height={14} dashed />);
    expect(container.querySelectorAll("[data-fill]")).toHaveLength(0);
    const segments = container.querySelectorAll<HTMLElement>("[data-segment]");
    expect(segments).toHaveLength(8);
    expect(segments[0]?.style.height).toBe("14px");
    // 2f: espaço de 6px e raio 3 (o medidor cheio fica em 4px e raio 2).
    expect(container.firstElementChild?.className).toContain("gap-1.5");
    expect(segments[0]?.className).toContain("rounded-[4px]");
  });

  it("grade de 8 colunas", () => {
    const { container } = render(<MonthsMeter months={12} height={8} />);
    expect(container.firstElementChild?.className).toContain("grid-cols-8");
    expect(container.querySelectorAll("[data-segment]")).toHaveLength(8);
  });

  it("segmentos ficam fora da árvore de acessibilidade", () => {
    const { container } = render(<MonthsMeter months={2} height={10} />);
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("meta 12 fica presa na ponta e o rótulo acessível diz 12 meses", () => {
    const { container } = render(<MeterGoal multiple={12} />);
    expect(container.querySelector<HTMLElement>("[data-goal-line]")?.style.left).toBe("100%");
    const label = container.querySelector<HTMLElement>("[data-goal-label]");
    expect(label?.textContent).toBe("meta 12");
    // Preso na ponta: o rótulo termina na borda, sem transform inline somando ao da classe.
    expect(label?.className).toContain("-translate-x-full");
    expect(label?.className).not.toContain("-translate-x-1/2");
    expect(label?.style.transform).toBe("");
    expect(goalAriaLabel("6,2", 12)).toContain("meta: 12 meses");
  });

  it("meta 6 fica a 75%", () => {
    const { container } = render(<MeterGoal multiple={6} />);
    expect(container.querySelector<HTMLElement>("[data-goal-line]")?.style.left).toBe("75%");
  });
});
