import { act, cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { useKeyboardOpen } from "./use-keyboard-open";

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true });
});

function Probe() {
  return <p>{useKeyboardOpen() ? "aberto" : "fechado"}</p>;
}

function fakeViewport(height: number, scale = 1) {
  const target = new EventTarget() as EventTarget & { height: number; scale: number };
  target.height = height;
  target.scale = scale;
  Object.defineProperty(window, "visualViewport", { value: target, configurable: true });
  return target;
}

describe("useKeyboardOpen", () => {
  it("encolher 200px conta como teclado; 100px não", () => {
    const viewport = fakeViewport(window.innerHeight);
    render(<Probe />);
    expect(screen.getByText("fechado")).toBeDefined();

    act(() => {
      viewport.height = window.innerHeight - 200;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByText("aberto")).toBeDefined();

    act(() => {
      viewport.height = window.innerHeight - 100;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByText("fechado")).toBeDefined();
  });

  it("pinch-zoom (scale > 1) encolhe o viewport sem ser teclado", () => {
    const viewport = fakeViewport(window.innerHeight);
    render(<Probe />);
    act(() => {
      viewport.height = window.innerHeight - 300;
      viewport.scale = 2;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByText("fechado")).toBeDefined();
  });
});
