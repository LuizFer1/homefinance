import { cleanup, render } from "@testing-library/preact";
import { afterEach, expect, it, vi } from "vitest";
import { FieldRow } from "./field-row";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("ao abrir, traz as opções à vista acima do rodapé; fechada, não rola", () => {
  const scroll = vi.fn();
  HTMLElement.prototype.scrollIntoView = scroll;
  const view = (open: boolean) => (
    <FieldRow label="Data" value="Hoje" open={open} onToggle={vi.fn()}>
      <p>opções</p>
    </FieldRow>
  );
  const { rerender } = render(view(false));
  expect(scroll).not.toHaveBeenCalled();
  rerender(view(true));
  expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
});
