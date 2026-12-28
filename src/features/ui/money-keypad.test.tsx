import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MoneyKeypad } from "./money-keypad";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(digits: string) {
  const onDigits = vi.fn();
  render(<MoneyKeypad digits={digits} onDigits={onDigits} />);
  return onDigits;
}

describe("MoneyKeypad", () => {
  it("acrescenta o dígito tocado", () => {
    const onDigits = setup("12");
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(onDigits).toHaveBeenCalledWith("125");
  });

  it("'00' acrescenta dois zeros e zeros à esquerda somem", () => {
    const onDigits = setup("12");
    fireEvent.click(screen.getByRole("button", { name: "Dois zeros" }));
    expect(onDigits).toHaveBeenCalledWith("1200");
    cleanup();
    const vazio = setup("");
    fireEvent.click(screen.getByRole("button", { name: "Dois zeros" }));
    expect(vazio).toHaveBeenCalledWith("");
  });

  it("Apagar remove o último dígito", () => {
    const onDigits = setup("125");
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(onDigits).toHaveBeenCalledWith("12");
  });

  it("Apagar com o valor vazio não faz nada", () => {
    const onDigits = setup("");
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(onDigits).not.toHaveBeenCalled();
  });

  it("recusa a tecla que passaria do teto", () => {
    const onDigits = setup("99999999999");
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    expect(onDigits).not.toHaveBeenCalled();
    cleanup();
    const quase = setup("9999999999");
    fireEvent.click(screen.getByRole("button", { name: "Dois zeros" }));
    expect(quase).not.toHaveBeenCalled();
  });

  it("a tecla acende ao encostar e apaga ao soltar, ao sair ou se o toque virar rolagem", () => {
    setup("12");
    for (const name of ["5", "Dois zeros", "Apagar"]) {
      const key = screen.getByRole("button", { name });
      for (const end of [fireEvent.pointerUp, fireEvent.pointerLeave, fireEvent.pointerCancel]) {
        fireEvent.pointerDown(key);
        expect(key.dataset.pressed).toBe("");
        end(key);
        expect(key.dataset.pressed).toBeUndefined();
      }
    }
  });

  it("vibra só quando o valor muda", () => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    const tap = (digits: string, name: string) => {
      setup(digits);
      fireEvent.click(screen.getByRole("button", { name }));
      cleanup();
      const { length } = vibrate.mock.calls;
      vibrate.mockClear();
      return length;
    };
    expect(tap("12", "5")).toBe(1);
    expect(tap("12", "Apagar")).toBe(1);
    // Recusadas: teto, apagar no vazio e zero à esquerda.
    expect(tap("99999999999", "1")).toBe(0);
    expect(tap("", "Apagar")).toBe(0);
    expect(tap("", "0")).toBe(0);
  });

  it("sem vibração no aparelho, a tecla continua funcionando", () => {
    vi.stubGlobal("navigator", {});
    const onDigits = setup("12");
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(onDigits).toHaveBeenCalledWith("125");
  });
});
