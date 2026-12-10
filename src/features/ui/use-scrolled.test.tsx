import { act, cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { useScrolled, useScrolledPast } from "./use-scrolled";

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

describe("useScrolledPast", () => {
  function Ancora({ bottom }: { bottom: number }) {
    return (
      <div
        data-testid="ancora"
        data-alvo=""
        ref={(el) => {
          if (el) el.getBoundingClientRect = () => ({ bottom }) as DOMRect;
        }}
      />
    );
  }
  function Sonda({ ligado = true }: { ligado?: boolean }) {
    return (
      <p data-testid="passou">{useScrolledPast("[data-alvo]", ligado) ? "passou" : "a vista"}</p>
    );
  }
  const texto = () => screen.getByTestId("passou").textContent;

  it("só vale depois de rolar E de o elemento sair por cima (os dois, nunca um só)", () => {
    render(
      <>
        <Ancora bottom={300} />
        <Sonda />
      </>,
    );
    // Rolou, mas o elemento ainda está na tela: o FAB ainda não entra (#161).
    rolarPara(100);
    expect(texto()).toBe("a vista");
    cleanup();

    render(
      <>
        <Ancora bottom={-4} />
        <Sonda />
      </>,
    );
    rolarPara(100);
    expect(texto()).toBe("passou");
    // No topo, mesmo com o elemento fora dos eixos (todos os retângulos zerados), não vale.
    rolarPara(0);
    expect(texto()).toBe("a vista");
  });

  it("sem o elemento, ou desligado, vale falso", () => {
    render(<Sonda />);
    rolarPara(300);
    expect(texto()).toBe("a vista");
    cleanup();

    render(
      <>
        <Ancora bottom={-4} />
        <Sonda ligado={false} />
      </>,
    );
    rolarPara(300);
    expect(texto()).toBe("a vista");
  });
});
