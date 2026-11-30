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
});
