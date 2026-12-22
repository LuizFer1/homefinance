import { cleanup, render } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenScroll } from "./use-screen-scroll";

/** Quanto cada tela deixa rolar. A sub-tela é mais curta: é o que prende a posição ao trocar. */
const ALCANCE: Record<string, number> = { config: 900, "config/invoices": 368, inicio: 700 };

let y = 0;
const scrollYOriginal = Object.getOwnPropertyDescriptor(window, "scrollY");
const scrollToOriginal = Object.getOwnPropertyDescriptor(window, "scrollTo");

/** Como o navegador: a posição nunca passa do que a tela **que está no DOM** deixa rolar. */
function posicao(): number {
  const tela = document.querySelector("[data-tela]")?.getAttribute("data-tela") ?? "";
  y = Math.min(y, ALCANCE[tela] ?? 900);
  return y;
}

beforeEach(() => {
  y = 0;
  Object.defineProperty(window, "scrollY", { get: posicao, configurable: true });
  Object.defineProperty(window, "scrollTo", {
    value: vi.fn((options: ScrollToOptions) => {
      y = options.top ?? 0;
    }),
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  if (scrollYOriginal) Object.defineProperty(window, "scrollY", scrollYOriginal);
  else Reflect.deleteProperty(window, "scrollY");
  if (scrollToOriginal) Object.defineProperty(window, "scrollTo", scrollToOriginal);
  else Reflect.deleteProperty(window, "scrollTo");
});

function Casca({ tab, sub = null }: { tab: string; sub?: string | null }) {
  useScreenScroll(tab, sub);
  return <p data-tela={sub === null ? tab : `${tab}/${sub}`} />;
}

describe("useScreenScroll", () => {
  it("abre a sub-tela no topo e devolve a raiz onde ela estava", () => {
    const { rerender } = render(<Casca tab="config" />);
    y = 485;

    rerender(<Casca tab="config" sub="invoices" />);
    expect(posicao()).toBe(0);

    // 485, e não 368: lida depois da troca, a posição já viria presa pela sub-tela curta.
    rerender(<Casca tab="config" />);
    expect(posicao()).toBe(485);
  });

  it("de uma sub-tela para outra abre no topo, e a volta ainda acha a raiz", () => {
    const { rerender } = render(<Casca tab="config" />);
    y = 485;
    rerender(<Casca tab="config" sub="invoices" />);
    y = 200;
    rerender(<Casca tab="config" sub="paymentMethod" />);
    expect(posicao()).toBe(0);

    rerender(<Casca tab="config" />);
    expect(posicao()).toBe(485);
  });

  it("trocar de aba abre no topo, na ida e na volta", () => {
    const { rerender } = render(<Casca tab="config" />);
    y = 485;
    rerender(<Casca tab="inicio" />);
    expect(posicao()).toBe(0);

    y = 300;
    rerender(<Casca tab="config" />);
    expect(posicao()).toBe(0);
  });

  it("sub-tela aberta de outra aba volta para a raiz no topo, sem posição antiga", () => {
    const { rerender } = render(<Casca tab="config" />);
    y = 485;
    rerender(<Casca tab="config" sub="invoices" />);
    rerender(<Casca tab="inicio" />);
    y = 300;
    rerender(<Casca tab="config" sub="invoices" />);
    expect(posicao()).toBe(0);

    rerender(<Casca tab="config" />);
    expect(posicao()).toBe(0);
  });

  it("não mexe na rolagem enquanto a tela é a mesma, nem ao montar", () => {
    const { rerender } = render(<Casca tab="inicio" />);
    y = 300;
    rerender(<Casca tab="inicio" />);
    expect(posicao()).toBe(300);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
