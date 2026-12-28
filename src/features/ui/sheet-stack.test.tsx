import { act, cleanup, render } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "./modal";
import { closeTopSheet, openSheets } from "./sheet-stack";

afterEach(cleanup);

describe("pilha de sheets", () => {
  it("conta os abertos, e some ao fechar por prop ou ao desmontar", () => {
    const sheet = (open: boolean) => (
      <Modal open={open} title="Um" onClose={vi.fn()}>
        <p>um</p>
      </Modal>
    );
    const { rerender, unmount } = render(sheet(false));
    expect(openSheets()).toBe(0);
    rerender(sheet(true));
    expect(openSheets()).toBe(1);
    rerender(sheet(false));
    expect(openSheets()).toBe(0);
    rerender(sheet(true));
    unmount();
    expect(openSheets()).toBe(0);
  });

  it("fecha o de cima com o `onClose` do último render, uma vez só", () => {
    const old = vi.fn();
    const latest = vi.fn();
    const below = vi.fn();
    const both = (onClose: () => void) => (
      <>
        <Modal open title="Baixo" onClose={below}>
          <p>baixo</p>
        </Modal>
        <Modal open title="Cima" onClose={onClose}>
          <p>cima</p>
        </Modal>
      </>
    );
    const { rerender } = render(both(old));
    rerender(both(latest));

    act(() => {
      closeTopSheet();
      closeTopSheet();
    });
    expect(old).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
    expect(below).toHaveBeenCalledOnce();
    expect(closeTopSheet()).toBe(false);
  });
});
