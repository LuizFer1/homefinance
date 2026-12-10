import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Segmented } from "./segmented";

afterEach(cleanup);

const OPTIONS = [
  { value: "a", label: "Positivo" },
  { value: "b", label: "Negativo" },
] as const;

describe("Segmented", () => {
  it("a opção marcada ganha anel de acento, que a separa do trilho no tema claro", () => {
    render(
      <Segmented name="sinal" legend="Sinal" options={OPTIONS} value="a" onChange={vi.fn()} />,
    );

    const on = screen.getByRole("radio", { name: "Positivo" }).closest("label") as HTMLElement;
    const off = screen.getByRole("radio", { name: "Negativo" }).closest("label") as HTMLElement;
    expect(on.className).toContain("var(--color-accent)");
    expect(off.className).not.toContain("var(--color-accent)");
  });

  it("escolher outra opção avisa quem chamou", () => {
    const onChange = vi.fn();
    render(
      <Segmented name="sinal" legend="Sinal" options={OPTIONS} value="a" onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Negativo" }));

    expect(onChange).toHaveBeenCalledWith("b");
  });
});
