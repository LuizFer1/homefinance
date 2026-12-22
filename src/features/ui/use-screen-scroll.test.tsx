import { cleanup, render } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenScroll } from "./use-screen-scroll";

/** Quanto cada tela deixa rolar. A sub-tela é mais curta: é o que prende a posição ao trocar. */
const SCROLL_RANGE: Record<string, number> = { config: 900, "config/invoices": 368, inicio: 700 };

let y = 0;
const originalScrollY = Object.getOwnPropertyDescriptor(window, "scrollY");
const originalScrollTo = Object.getOwnPropertyDescriptor(window, "scrollTo");

/** Como o navegador: a posição nunca passa do que a tela **que está no DOM** deixa rolar. */
function position(): number {
  const screen = document.querySelector("[data-screen]")?.getAttribute("data-screen") ?? "";
  y = Math.min(y, SCROLL_RANGE[screen] ?? 900);
  return y;
}

beforeEach(() => {
  y = 0;
  Object.defineProperty(window, "scrollY", { get: position, configurable: true });
  Object.defineProperty(window, "scrollTo", {
    value: vi.fn((options: ScrollToOptions) => {
      y = options.top ?? 0;
    }),
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  if (originalScrollY) Object.defineProperty(window, "scrollY", originalScrollY);
  else Reflect.deleteProperty(window, "scrollY");
  if (originalScrollTo) Object.defineProperty(window, "scrollTo", originalScrollTo);
  else Reflect.deleteProperty(window, "scrollTo");
});

function Shell({ tab, sub = null }: { tab: string; sub?: string | null }) {
  useScreenScroll(tab, sub);
  return <p data-screen={sub === null ? tab : `${tab}/${sub}`} />;
}

describe("useScreenScroll", () => {
  it("abre a sub-tela no topo e devolve a raiz onde ela estava", () => {
    const { rerender } = render(<Shell tab="config" />);
    y = 485;

    rerender(<Shell tab="config" sub="invoices" />);
    expect(position()).toBe(0);

    // 485, e não 368: lida depois da troca, a posição já viria presa pela sub-tela curta.
    rerender(<Shell tab="config" />);
    expect(position()).toBe(485);
  });

  it("de uma sub-tela para outra abre no topo, e a volta ainda acha a raiz", () => {
    const { rerender } = render(<Shell tab="config" />);
    y = 485;
    rerender(<Shell tab="config" sub="invoices" />);
    y = 200;
    rerender(<Shell tab="config" sub="paymentMethod" />);
    expect(position()).toBe(0);

    rerender(<Shell tab="config" />);
    expect(position()).toBe(485);
  });

  it("trocar de aba abre no topo, na ida e na volta", () => {
    const { rerender } = render(<Shell tab="config" />);
    y = 485;
    rerender(<Shell tab="inicio" />);
    expect(position()).toBe(0);

    y = 300;
    rerender(<Shell tab="config" />);
    expect(position()).toBe(0);
  });

  it("sub-tela aberta de outra aba volta para a raiz no topo, sem posição antiga", () => {
    const { rerender } = render(<Shell tab="config" />);
    y = 485;
    rerender(<Shell tab="config" sub="invoices" />);
    rerender(<Shell tab="inicio" />);
    y = 300;
    rerender(<Shell tab="config" sub="invoices" />);
    expect(position()).toBe(0);

    rerender(<Shell tab="config" />);
    expect(position()).toBe(0);
  });

  it("sub-tela aberta de outra aba devolve a aba de origem onde ela estava", () => {
    const { rerender } = render(<Shell tab="inicio" />);
    y = 600;
    rerender(<Shell tab="config" sub="invoices" />);
    expect(position()).toBe(0);

    rerender(<Shell tab="inicio" />);
    expect(position()).toBe(600);
  });

  it("não mexe na rolagem enquanto a tela é a mesma, nem ao montar", () => {
    const { rerender } = render(<Shell tab="inicio" />);
    y = 300;
    rerender(<Shell tab="inicio" />);
    expect(position()).toBe(300);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
