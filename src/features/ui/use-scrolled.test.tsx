import { act, cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { useAnchorOutOfSight, useScrolled } from "./use-scrolled";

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

describe("useAnchorOutOfSight", () => {
  const NAV_TOP = 659;

  /** Âncora e barra de abas com retângulos fixos: o happy-dom não faz layout. */
  function Ancora({ top, bottom }: { top: number; bottom: number }) {
    return (
      <>
        <div
          data-testid="ancora"
          data-alvo=""
          ref={(el) => {
            if (el) el.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
          }}
        />
        <nav
          aria-label="Seções"
          ref={(el) => {
            if (el) el.getBoundingClientRect = () => ({ top: NAV_TOP, bottom: 740 }) as DOMRect;
          }}
        />
      </>
    );
  }
  function Sonda({ ligado = true }: { ligado?: boolean }) {
    return (
      <p data-testid="fora">{useAnchorOutOfSight("[data-alvo]", ligado) ? "fora" : "a vista"}</p>
    );
  }
  const texto = () => screen.getByTestId("fora").textContent;

  function montar(top: number, bottom: number, ligado = true) {
    render(
      <>
        <Ancora top={top} bottom={bottom} />
        <Sonda ligado={ligado} />
      </>,
    );
  }

  it("com o '+' inteiro acima da barra de abas, o FAB não entra", () => {
    montar(600, 644);
    expect(texto()).toBe("a vista");
  });

  it("encostado na barra (bottom == topo da barra) ainda conta como à vista", () => {
    montar(615, NAV_TOP);
    expect(texto()).toBe("a vista");
  });

  it("no topo da página com o '+' atrás da barra (pendências empurram a linha), o FAB entra sem rolar", () => {
    // 360x740 com "A confirmar (2)" antes do aperto: "+" em 657-701, barra em 659 (#161).
    montar(657, 701);
    expect(window.scrollY).toBe(0);
    expect(texto()).toBe("fora");
  });

  it("parcialmente sob a barra (26 dos 44px à vista) também conta como fora", () => {
    montar(669, 713);
    expect(texto()).toBe("fora");
  });

  it("rolado, o '+' só conta como fora depois de sair de vez por cima", () => {
    window.scrollY = 700;
    // Ainda parcialmente à vista no topo: sem FAB, para ele não entrar sobre o próprio "+".
    montar(-30, 14);
    expect(texto()).toBe("a vista");
    cleanup();

    montar(-60, -16);
    expect(texto()).toBe("fora");
  });

  it("no topo da página, sem layout (retângulos zerados), o elemento não conta como saído", () => {
    montar(0, 0);
    expect(window.scrollY).toBe(0);
    expect(texto()).toBe("a vista");
  });

  it("reavalia ao rolar e ao redimensionar", () => {
    const rect = { top: 600, bottom: 644 };
    render(
      <>
        <div
          data-alvo=""
          ref={(el) => {
            if (el) el.getBoundingClientRect = () => rect as DOMRect;
          }}
        />
        <nav
          aria-label="Seções"
          ref={(el) => {
            if (el) el.getBoundingClientRect = () => ({ top: NAV_TOP }) as DOMRect;
          }}
        />
        <Sonda />
      </>,
    );
    expect(texto()).toBe("a vista");

    act(() => {
      window.scrollY = 700;
      rect.top = -80;
      rect.bottom = -36;
      window.dispatchEvent(new Event("scroll"));
    });
    expect(texto()).toBe("fora");

    act(() => {
      rect.top = 700;
      rect.bottom = 744;
      window.dispatchEvent(new Event("resize"));
    });
    expect(texto()).toBe("fora");

    act(() => {
      rect.top = 560;
      rect.bottom = 604;
      window.dispatchEvent(new Event("resize"));
    });
    expect(texto()).toBe("a vista");
  });

  it("sem a barra de abas, mede contra a altura da janela", () => {
    render(
      <>
        <div
          data-alvo=""
          ref={(el) => {
            if (el) el.getBoundingClientRect = () => ({ top: 900, bottom: 944 }) as DOMRect;
          }}
        />
        <Sonda />
      </>,
    );
    expect(texto()).toBe("fora");
  });

  it("sem o elemento, ou desligado, vale falso", () => {
    render(<Sonda />);
    rolarPara(300);
    expect(texto()).toBe("a vista");
    cleanup();

    montar(657, 701, false);
    rolarPara(300);
    expect(texto()).toBe("a vista");
  });
});
