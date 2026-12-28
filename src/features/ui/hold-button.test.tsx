import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HINT_MS, HOLD_MS, HoldToDelete } from "./hold-button";
import { SheetHeader } from "./modal";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const button = () => screen.getByRole("button", { name: /Excluir Mercado/ });

describe("HoldToDelete", () => {
  it("toque curto não exclui e mostra 'Segure para excluir', que some sozinho", () => {
    const onConfirm = vi.fn();
    render(<HoldToDelete label="Excluir Mercado" onConfirm={onConfirm} />);
    expect(screen.queryByRole("status")).toBeNull();

    fireEvent.pointerDown(button());
    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.pointerUp(button());

    expect(screen.getByRole("status").textContent).toBe("Segure para excluir");
    act(() => {
      vi.advanceTimersByTime(HOLD_MS * 2);
    });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("segurar até o fim exclui e não mostra o aviso", () => {
    const onConfirm = vi.fn();
    render(<HoldToDelete label="Excluir Mercado" onConfirm={onConfirm} />);

    fireEvent.pointerDown(button());
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    fireEvent.pointerUp(button());

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("soltar o dedo depois de excluir não aciona o que estava embaixo; o toque seguinte, sim", () => {
    const below = vi.fn();
    const { rerender } = render(<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />);
    fireEvent.pointerDown(button());
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    rerender(
      <button type="button" onClick={below}>
        Embaixo
      </button>,
    );
    const target = screen.getByRole("button", { name: "Embaixo" });
    fireEvent.pointerUp(target);
    // `fireEvent` devolve falso quando alguém cancelou: o foco não vai para o que estava embaixo.
    expect(fireEvent.mouseDown(target)).toBe(false);
    fireEvent.click(target);
    expect(below).not.toHaveBeenCalled();
    expect(fireEvent.mouseDown(target)).toBe(true);
    fireEvent.click(target);
    expect(below).toHaveBeenCalledOnce();
  });

  it("sem o pointerup, ou sem clique depois dele, nenhum toque seguinte se perde", () => {
    const below = vi.fn();
    const confirmar = () => {
      const { unmount } = render(<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />);
      fireEvent.pointerDown(button());
      act(() => {
        vi.advanceTimersByTime(HOLD_MS);
      });
      unmount();
    };
    render(
      <button type="button" onClick={below}>
        Embaixo
      </button>,
    );
    const target = screen.getByRole("button", { name: "Embaixo" });

    confirmar();
    fireEvent.click(target);
    expect(below).toHaveBeenCalledTimes(1);

    confirmar();
    fireEvent.pointerUp(target);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.click(target);
    expect(below).toHaveBeenCalledTimes(2);
  });

  it("arrastar o dedo para fora é desistir de propósito: sem aviso", () => {
    render(<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />);

    fireEvent.pointerDown(button());
    fireEvent.pointerLeave(button());

    expect(screen.queryByRole("status")).toBeNull();
  });

  it("o aviso dura HINT_MS e recomeça a contar a cada toque curto", () => {
    render(<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />);

    fireEvent.pointerDown(button());
    fireEvent.pointerUp(button());
    act(() => {
      vi.advanceTimersByTime(HINT_MS - 100);
    });
    expect(screen.getByRole("status")).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("a lixeira tem alvo de 44 px", () => {
    render(<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />);

    expect(button().className).toContain("size-11");
  });

  it("no cabeçalho do sheet ela fica afastada do Fechar; em linha de lista não leva margem", () => {
    render(
      <SheetHeader
        title="Editar"
        onClose={vi.fn()}
        actions={<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />}
      />,
    );
    expect(button().closest("div.mr-2")).not.toBeNull();
    cleanup();

    render(<HoldToDelete label="Excluir Mercado" onConfirm={vi.fn()} />);
    expect(button().closest("div.mr-2")).toBeNull();
  });
});
