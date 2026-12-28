import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DRAG_CLOSE_PX, Modal } from "./modal";

afterEach(cleanup);

describe("Modal", () => {
  it("abre e fecha conforme a prop", () => {
    const { rerender } = render(
      <Modal open={false} title="Novo" onClose={vi.fn()}>
        <p>conteudo</p>
      </Modal>,
    );
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(false);

    rerender(
      <Modal open title="Novo" onClose={vi.fn()}>
        <p>conteudo</p>
      </Modal>,
    );
    expect(dialog.open).toBe(true);
  });

  it("avisa quem fecha pelo caminho nativo", () => {
    // Esc fecha o dialog sem passar por nenhum handler nosso. Sem escutar
    // `close`, o estado externo continuaria "aberto" e o modal nao reabriria.
    const onClose = vi.fn();
    render(
      <Modal open title="Novo" onClose={onClose}>
        <p>conteudo</p>
      </Modal>,
    );

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    // `close` e o evento que o Esc dispara. Emiti-lo direto e mais fiel que
    // simular a tecla, que o happy-dom nao encaminha para o dialog.
    fireEvent(dialog, new Event("close"));

    expect(onClose).toHaveBeenCalled();
  });

  it("fecha ao clicar no backdrop, mas nao no conteudo", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Novo" onClose={onClose}>
        <p>conteudo</p>
      </Modal>,
    );

    fireEvent.click(screen.getByText("conteudo"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(document.querySelector("dialog") as HTMLDialogElement);
    expect(onClose).toHaveBeenCalled();
  });

  it("deslizar sobre o sheet nao chega ao arraste da tela de tras", () => {
    const swipe = vi.fn();
    const inside = vi.fn();
    render(
      <div onPointerDown={swipe}>
        <Modal open title="Novo" onClose={vi.fn()}>
          <p onPointerDown={inside}>conteudo</p>
        </Modal>
      </div>,
    );
    fireEvent.pointerDown(screen.getByText("conteudo"));
    expect(inside).toHaveBeenCalledOnce();
    expect(swipe).not.toHaveBeenCalled();
  });

  it("carrega rotulo acessivel", () => {
    render(
      <Modal open title="Novo lancamento" onClose={vi.fn()}>
        <p>conteudo</p>
      </Modal>,
    );

    expect(screen.getByLabelText("Novo lancamento")).toBeDefined();
  });

  it("fecha ao arrastar o grabber para baixo, e volta se o arraste for curto", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Novo" onClose={onClose}>
        <p>conteudo</p>
      </Modal>,
    );
    const grabber = document.querySelector(".cursor-grab") as HTMLElement;

    fireEvent.pointerDown(grabber, { clientY: 100 });
    fireEvent.pointerMove(grabber, { clientY: 100 + DRAG_CLOSE_PX / 2 });
    fireEvent.pointerUp(grabber);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerDown(grabber, { clientY: 100 });
    fireEvent.pointerMove(grabber, { clientY: 100 + DRAG_CLOSE_PX + 10 });
    fireEvent.pointerUp(grabber);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
