import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LEAVE_MS, UNDO_MS, UndoToast } from "./undo-toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open() {
  const calls = { onUndo: vi.fn(), onLeave: vi.fn(), onGone: vi.fn() };
  const view = render(<UndoToast text="R$ 85,00 em Mercado" {...calls} />);
  return { ...calls, ...view };
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const toast = () => document.querySelector<HTMLElement>(".hf-toast") as HTMLElement;

it("sai no prazo, e só desmonta depois da saída, mesmo sem transitionend", () => {
  const { onLeave, onGone, onUndo } = open();
  wait(UNDO_MS - 1);
  expect(onLeave).not.toHaveBeenCalled();
  wait(1);
  expect(onLeave).toHaveBeenCalledOnce();
  expect(toast().dataset.leaving).toBe("true");
  expect(onGone).not.toHaveBeenCalled();
  wait(LEAVE_MS);
  expect(onGone).toHaveBeenCalledOnce();
  expect(onUndo).not.toHaveBeenCalled();
});

it("desfaz uma vez só, mesmo com dois toques, e já começa a sair", () => {
  const { onUndo, onLeave } = open();
  const button = screen.getByRole("button", { name: "Desfazer" });
  act(() => {
    button.click();
    button.click();
  });
  fireEvent.click(button);
  expect(onUndo).toHaveBeenCalledOnce();
  wait(UNDO_MS);
  expect(onLeave).toHaveBeenCalledOnce();
});

it("desmontado, antes ou no meio da saída, avisa que acabou", () => {
  const first = open();
  first.unmount();
  expect(first.onGone).toHaveBeenCalled();
  const second = open();
  fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
  second.unmount();
  expect(second.onGone).toHaveBeenCalled();
});

it("sem onUndo só informa", () => {
  render(<UndoToast text="R$ 300,00 em 3x" onLeave={vi.fn()} onGone={vi.fn()} />);
  expect(screen.queryByRole("button")).toBeNull();
});
