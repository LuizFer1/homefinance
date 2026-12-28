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

    // Na marca, e não no rótulo: o anel viaja com o fundo e encolhe junto com ele, ou nenhum.
    expect(screen.getByTestId("segment-thumb").className).toContain("var(--color-accent)");
    for (const name of ["Positivo", "Negativo"]) {
      const label = screen.getByRole("radio", { name }).closest("label") as HTMLElement;
      expect(label.className).not.toContain("shadow-");
    }
  });

  it("escolher outra opção avisa quem chamou", () => {
    const onChange = vi.fn();
    render(
      <Segmented name="sinal" legend="Sinal" options={OPTIONS} value="a" onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Negativo" }));

    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("um fundo só, que anda até a opção marcada e troca de tom", () => {
    const tones = [
      { value: "a", label: "Despesa", tone: "expense" },
      { value: "b", label: "Receita", tone: "income" },
    ] as const;
    const tree = (value: "a" | "b") => (
      <Segmented name="tipo" legend="Tipo" options={tones} value={value} onChange={vi.fn()} />
    );
    const { rerender } = render(tree("a"));
    const thumb = screen.getByTestId("segment-thumb");
    expect(thumb.style.transform).toBe("translateX(calc(0 * (100% + 0.25rem)))");
    expect(thumb.className).toContain("bg-expense/");
    expect(thumb.className).toContain("var(--color-expense)");

    rerender(tree("b"));
    expect(screen.getByTestId("segment-thumb")).toBe(thumb);
    expect(thumb.style.transform).toBe("translateX(calc(1 * (100% + 0.25rem)))");
    expect(thumb.className).toContain("bg-income/");
    expect(thumb.className).toContain("var(--color-income)");
  });

  it("sem opção marcada não há fundo; em `fit` o fundo segue na própria opção", () => {
    const { rerender } = render(
      <Segmented<string> name="s" legend="S" options={OPTIONS} value="" onChange={vi.fn()} />,
    );
    expect(screen.queryByTestId("segment-thumb")).toBeNull();

    rerender(<Segmented name="s" legend="S" options={OPTIONS} value="a" onChange={vi.fn()} fit />);
    expect(screen.queryByTestId("segment-thumb")).toBeNull();
    const on = screen.getByRole("radio", { name: "Positivo" }).closest("label") as HTMLElement;
    expect(on.className).toContain("bg-accent-900");
    expect(on.className).toContain("var(--color-accent)");
  });
});
