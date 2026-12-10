import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fab } from "./fab";

afterEach(cleanup);

describe("Fab", () => {
  it("mostra o texto com o ícone de mais e dispara o clique", () => {
    const onClick = vi.fn();
    render(<Fab onClick={onClick}>Lançamento</Fab>);
    const botao = screen.getByRole("button", { name: "Lançamento" });
    expect(screen.getByTestId("icon-plus")).toBeTruthy();
    fireEvent.click(botao);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("recolhido, mostra so o mais: o texto segue como nome do botao, sem ocupar largura", () => {
    render(
      <Fab onClick={vi.fn()} compact>
        Lançamento
      </Fab>,
    );

    const botao = screen.getByRole("button", { name: "Lançamento" });
    expect(botao.getAttribute("data-compact")).toBe("true");
    expect(screen.getByTestId("icon-plus")).toBeTruthy();
    expect(screen.getByText("Lançamento").className).toContain("max-w-0");
  });

  it("por padrao e a pilula com texto", () => {
    render(<Fab onClick={vi.fn()}>Lançamento</Fab>);

    expect(screen.getByRole("button").getAttribute("data-compact")).toBe("false");
    expect(screen.getByText("Lançamento").className).not.toContain("max-w-0");
  });

  it("recolhido ainda dispara o clique", () => {
    const onClick = vi.fn();
    render(
      <Fab onClick={onClick} compact>
        Lançamento
      </Fab>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Lançamento" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
