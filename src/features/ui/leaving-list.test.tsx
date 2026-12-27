import { act, cleanup, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAVE_ROW_MS, LeavingList } from "./leaving-list";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const tree = (items: string[]) => (
  <LeavingList items={items} keyOf={(item) => item} label="A confirmar">
    {(item) => <button type="button">{item}</button>}
  </LeavingList>
);
const texts = () => [...document.querySelectorAll("li")].map((row) => row.textContent);
const row = (text: string) => screen.getByText(text).closest("li") as HTMLElement;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("LeavingList", () => {
  it("a linha que saiu recolhe no próprio nó, inerte e fora da leitura, e some no prazo", () => {
    const { rerender } = render(tree(["a", "b", "c"]));
    const b = row("b");
    expect(b.hasAttribute("inert")).toBe(false);

    rerender(tree(["a", "c"]));
    // O mesmo nó: remontada já fechada, a linha não teria de onde recolher.
    expect(row("b")).toBe(b);
    expect(texts()).toEqual(["a", "b", "c"]);
    expect(b.getAttribute("data-open")).toBe("false");
    expect(b.hasAttribute("inert")).toBe(true);
    expect(b.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getAllByRole("button")).toHaveLength(2);

    wait(LEAVE_ROW_MS - 1);
    expect(texts()).toEqual(["a", "b", "c"]);
    wait(1);
    expect(texts()).toEqual(["a", "c"]);
  });

  it("item que volta antes do prazo aparece uma vez só e fica", () => {
    const { rerender } = render(tree(["a", "b"]));
    rerender(tree(["b"]));
    wait(100);
    rerender(tree(["a", "b"]));

    expect(texts()).toEqual(["a", "b"]);
    expect(row("a").hasAttribute("inert")).toBe(false);
    wait(LEAVE_ROW_MS);
    expect(texts()).toEqual(["a", "b"]);
  });

  it("duas saídas seguidas: cada uma cumpre o próprio prazo e nenhuma volta", () => {
    const { rerender } = render(tree(["a", "b", "c"]));
    rerender(tree(["b", "c"]));
    wait(100);
    rerender(tree(["c"]));
    expect(texts()).toEqual(["a", "b", "c"]);

    wait(LEAVE_ROW_MS - 100);
    expect(texts()).toEqual(["b", "c"]);
    wait(100);
    expect(texts()).toEqual(["c"]);
  });

  it("a linha nova que ocupa a vaga entra na ordem dos itens", () => {
    const { rerender } = render(tree(["a", "b", "c"]));
    rerender(tree(["b", "c", "d"]));
    expect(texts()).toEqual(["a", "b", "c", "d"]);
    rerender(tree(["d", "c"]));
    wait(LEAVE_ROW_MS);
    expect(texts()).toEqual(["d", "c"]);
  });

  it("desmontar no meio da saída não deixa prazo pendente", () => {
    const { rerender, unmount } = render(tree(["a"]));
    rerender(tree([]));
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
