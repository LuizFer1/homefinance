import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MoneyKeypad } from "./money-keypad";

afterEach(cleanup);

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
});
