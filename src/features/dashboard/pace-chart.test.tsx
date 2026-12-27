import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import type { SpendingPace } from "../../domain/projections/insights";
import { setHideValues } from "../privacy/privacy";
import { PaceChart } from "./pace-chart";

afterEach(() => {
  cleanup();
  setHideValues(false);
});

/** Mês de 30 dias com R$ 10 por dia até `cutoff` (acumulado) e repetindo o último depois. */
function pace(cutoff: number): SpendingPace {
  const current = Array.from({ length: 30 }, (_, index) => Math.min(index + 1, cutoff) * 1000);
  return {
    current,
    normal: [],
    referenceMonths: [],
    cutoff,
    spentMinor: cutoff * 1000,
    normalAtCutoffMinor: null,
    change: null,
    changePercent: null,
  };
}

describe("PaceChart: rótulos dos pontos", () => {
  it("rotula o fim da linha de previsão e o valor de hoje no ponto", () => {
    render(<PaceChart pace={pace(10)} showToday monthShort="nov" forecastMinor={1_300_000} />);

    expect(screen.getByTestId("pace-forecast-label").textContent).toBe("~R$ 13 mil");
    // 10 dias × R$ 10 = R$ 100 acumulados hoje.
    expect(screen.getByTestId("pace-today-label").textContent).toBe("R$ 100");
  });

  it("sem previsão (mês fechado ou até o dia 5) não há rótulo de previsão", () => {
    render(<PaceChart pace={pace(30)} showToday={false} monthShort="out" forecastMinor={null} />);

    expect(screen.queryByTestId("pace-forecast-label")).toBeNull();
    expect(screen.getByTestId("pace-today-label").textContent).toBe("R$ 300");
  });

  it("perto do fim do mês só o rótulo da previsão fica, para não sobrepor o de hoje", () => {
    render(<PaceChart pace={pace(28)} showToday monthShort="nov" forecastMinor={400_000} />);

    expect(screen.getByTestId("pace-forecast-label")).toBeDefined();
    expect(screen.queryByTestId("pace-today-label")).toBeNull();
  });

  it("com 'Ocultar valores' os rótulos saem mascarados", () => {
    setHideValues(true);
    render(<PaceChart pace={pace(10)} showToday monthShort="nov" forecastMinor={1_300_000} />);

    for (const id of ["pace-forecast-label", "pace-today-label"]) {
      expect(screen.getByTestId(id).textContent).not.toMatch(/\d/u);
    }
  });
});

describe("PaceChart: revelação das curvas", () => {
  it("revela só as curvas e recomeça a cada mês, não a cada render", () => {
    const tree = (monthShort: string, forecastMinor: number) => (
      <PaceChart
        pace={pace(10)}
        previous={[1000, 2000]}
        showToday
        monthShort={monthShort}
        forecastMinor={forecastMinor}
      />
    );
    const { container, rerender } = render(tree("nov", 40_000));
    const curves = container.querySelector(".hf-reveal") as Element;
    expect(curves.querySelectorAll("path")).toHaveLength(4);
    expect(curves.querySelector("line, circle")).toBeNull();
    expect(curves.contains(screen.getByTestId("pace-today-label"))).toBe(false);

    rerender(tree("nov", 50_000));
    expect(container.querySelector(".hf-reveal")).toBe(curves);
    rerender(tree("out", 50_000));
    expect(container.querySelector(".hf-reveal")).not.toBe(curves);
  });
});
