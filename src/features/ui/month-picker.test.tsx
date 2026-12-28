import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MonthPicker } from "./month-picker";

afterEach(cleanup);

const next = () => screen.getByRole("button", { name: "Próximo mês" }) as HTMLButtonElement;

describe("MonthPicker", () => {
  it("o mês vai por extenso, com o ano", () => {
    render(<MonthPicker month="2026-12" current="2026-12" onChange={vi.fn()} />);
    expect(screen.getByText("Dezembro de 2026")).toBeDefined();
  });

  it("sem max para no mês corrente", () => {
    render(<MonthPicker month="2026-12" current="2026-12" onChange={vi.fn()} />);
    expect(next().getAttribute("aria-disabled")).toBe("true");
  });

  it("com max passa do mês corrente, virando o ano, e para nele", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MonthPicker month="2026-12" current="2026-12" max="2027-01" onChange={onChange} />,
    );
    fireEvent.click(next());
    expect(onChange).toHaveBeenCalledWith("2027-01");

    rerender(<MonthPicker month="2027-01" current="2026-12" max="2027-01" onChange={onChange} />);
    expect(next().getAttribute("aria-disabled")).toBe("true");
  });

  it("no último mês a seta guarda o foco e o toque não faz nada", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MonthPicker month="2026-11" current="2026-12" onChange={onChange} />,
    );
    next().focus();
    rerender(<MonthPicker month="2026-12" current="2026-12" onChange={onChange} />);
    // `disabled` tiraria o foco do botão no navegador; o happy-dom não reproduz isso.
    expect(next().disabled).toBe(false);
    expect(document.activeElement).toBe(next());
    fireEvent.click(next());
    expect(onChange).not.toHaveBeenCalled();
  });
});
