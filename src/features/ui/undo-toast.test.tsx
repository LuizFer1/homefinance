import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { UNDO_MS, UndoToast } from "./undo-toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("some sozinho no prazo e desfaz no toque", () => {
  const onExpire = vi.fn();
  const onUndo = vi.fn();
  render(<UndoToast text="R$ 85,00 em Mercado" onUndo={onUndo} onExpire={onExpire} />);
  fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
  expect(onUndo).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(UNDO_MS - 1);
  expect(onExpire).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(onExpire).toHaveBeenCalledOnce();
});

it("sem onUndo só informa", () => {
  render(<UndoToast text="R$ 300,00 em 3x" onExpire={vi.fn()} />);
  expect(screen.queryByRole("button")).toBeNull();
});
