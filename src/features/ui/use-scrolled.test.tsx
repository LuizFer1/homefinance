import { act, cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { useScrolled } from "./use-scrolled";

afterEach(() => {
  cleanup();
  window.scrollY = 0;
});

function Probe() {
  return <p data-testid="probe">{useScrolled(24) ? "rolou" : "no topo"}</p>;
}

function rolarPara(y: number) {
  act(() => {
    window.scrollY = y;
    window.dispatchEvent(new Event("scroll"));
  });
}

describe("useScrolled", () => {
  it("começa no topo e vira verdadeiro só além do limite", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe("no topo");

    rolarPara(24);
    expect(screen.getByTestId("probe").textContent).toBe("no topo");

    rolarPara(25);
    expect(screen.getByTestId("probe").textContent).toBe("rolou");
  });

  it("volta ao topo quando a página sobe de novo", () => {
    render(<Probe />);
    rolarPara(300);
    rolarPara(0);

    expect(screen.getByTestId("probe").textContent).toBe("no topo");
  });

  it("já nasce rolado se a página abre no meio (recarga com rolagem restaurada)", () => {
    window.scrollY = 400;
    render(<Probe />);

    expect(screen.getByTestId("probe").textContent).toBe("rolou");
  });
});
