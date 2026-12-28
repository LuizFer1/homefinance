import { act, cleanup, render } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type SwipeNavBind, useSwipeNav } from "./use-swipe-nav";

afterEach(cleanup);

const SCREENS = ["a", "b"] as const;

const RETURN = { transition: "transform 200ms var(--ease-out-soft)" };

/** `accept` falso é o assistente que recusa a etapa (nome vazio, valor zero): `screen` não muda. */
function setup(accept = true) {
  const onChange = vi.fn();
  const out = { bind: {} as SwipeNavBind };
  function Probe() {
    const [screen, setScreen] = useState<(typeof SCREENS)[number]>("a");
    out.bind = useSwipeNav({
      screens: SCREENS,
      screen,
      enabled: true,
      onChange: (id) => {
        onChange(id);
        if (accept) setScreen(id);
      },
    });
    return null;
  }
  render(<Probe />);
  // Chama o bind direto: o happy-dom não leva `isPrimary` nem `pointerId` pelo evento.
  const fire = (name: "onPointerDown" | "onPointerMove" | "onPointerUp", clientX: number) =>
    act(() =>
      out.bind[name]({
        pointerId: 1,
        isPrimary: true,
        pointerType: "touch",
        button: 0,
        clientX,
        clientY: 0,
        currentTarget: null,
      } as unknown as PointerEvent),
    );
  const drag = (to: number) => {
    fire("onPointerDown", 200);
    fire("onPointerMove", to);
    fire("onPointerUp", to);
  };
  return { out, onChange, fire, drag };
}

describe("useSwipeNav", () => {
  it("ao trocar de aba o deslocamento zera sem transição", () => {
    const { out, onChange, drag } = setup();
    drag(100);

    expect(onChange).toHaveBeenCalledWith("b");
    expect(out.bind["data-swiping"]).toBeUndefined();
    expect(out.bind["data-committed"]).toBe("true");
    expect(out.bind.style).toEqual({ transition: "none" });
  });

  it("onChange recusou a troca: o conteúdo volta com a transição", () => {
    const { out, onChange, drag } = setup(false);
    drag(100);

    expect(onChange).toHaveBeenCalledWith("b");
    expect(out.bind["data-committed"]).toBeUndefined();
    expect(out.bind.style).toEqual(RETURN);
  });

  it("soltar sem trocar volta com a transição, também onde a superfície não tem classe", () => {
    const { out, onChange, drag } = setup();
    // Para a direita na primeira aba: não há para onde ir, por mais longe que vá.
    drag(300);

    expect(onChange).not.toHaveBeenCalled();
    expect(out.bind["data-committed"]).toBeUndefined();
    expect(out.bind.style).toEqual(RETURN);
  });

  it("o arraste seguinte a uma troca volta a ter a volta animada", () => {
    const { out, fire, drag } = setup();
    drag(100);
    fire("onPointerDown", 200);
    // Na última aba, para a esquerda: não há para onde ir.
    fire("onPointerMove", 160);
    expect(out.bind["data-committed"]).toBeUndefined();
    fire("onPointerUp", 160);
    expect(out.bind.style).toEqual(RETURN);
  });
});
