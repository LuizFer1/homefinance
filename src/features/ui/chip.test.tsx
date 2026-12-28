import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RadioChip } from "./chip";

describe("RadioChip", () => {
  afterEach(cleanup);

  it("nome longo corta dentro do chip, sem alargar o sheet, e o alvo de toque chega a 44px", () => {
    const longo = "Supermercado, hortifrúti e produtos de limpeza";
    render(
      <RadioChip name="c" value="a" checked={false} onSelect={vi.fn()}>
        {longo}
      </RadioChip>,
    );
    const chip = screen.getByText(longo).closest("label") as HTMLElement;
    expect(chip.className).toContain("max-w-full");
    // 40px do desenho mais 2px de cada lado.
    expect(chip.className).toContain("h-10");
    expect(chip.className).toContain("after:-inset-y-0.5");
  });
});
