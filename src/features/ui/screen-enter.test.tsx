import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { ScreenEnter } from "./screen-enter";

afterEach(cleanup);

const shell = () => screen.getByText("conteúdo").parentElement as HTMLElement;

function tree(id: string, dir: "next" | "back") {
  return (
    <ScreenEnter id={id} dir={dir} class="mt-2">
      <p>conteúdo</p>
    </ScreenEnter>
  );
}

describe("ScreenEnter", () => {
  it("a primeira tela não anima; a troca entra pelo lado pedido, num nó novo", () => {
    const { rerender } = render(tree("inicio", "next"));
    const first = shell();
    expect(first.hasAttribute("data-dir")).toBe(false);
    expect(first.className).toContain("mt-2");

    rerender(tree("extrato", "back"));
    expect(shell()).not.toBe(first);
    expect(shell().getAttribute("data-dir")).toBe("back");
  });

  it("mudar só a direção, na mesma tela, não repete a entrada", () => {
    const { rerender } = render(tree("inicio", "next"));
    rerender(tree("inicio", "back"));
    expect(shell().hasAttribute("data-dir")).toBe(false);

    rerender(tree("extrato", "next"));
    const entered = shell();
    rerender(tree("extrato", "back"));
    expect(shell()).toBe(entered);
    expect(entered.getAttribute("data-dir")).toBe("next");
  });
});
