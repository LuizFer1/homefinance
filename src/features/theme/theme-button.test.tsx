import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { DATA_THEME, THEME_KEY } from "./theme";
import { ThemeButton } from "./theme-button";

afterEach(cleanup);

function fakeStorage(initial?: Record<string, string>) {
  const map = new Map(Object.entries(initial ?? {}));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const doc = () => document.implementation.createHTMLDocument("teste");
const system = (dark: boolean) => () => ({ matches: dark });

describe("ThemeButton", () => {
  it("no claro oferece o escuro e grava 'dark'", () => {
    const storage = fakeStorage({ [THEME_KEY]: "light" });
    const d = doc();
    render(<ThemeButton storage={storage} doc={d} matchMedia={system(false)} />);
    fireEvent.click(screen.getByRole("button", { name: "Mudar para o tema escuro" }));
    expect(storage.map.get(THEME_KEY)).toBe("dark");
    expect(d.documentElement.getAttribute(DATA_THEME)).toBe("hf-dark");
    expect(screen.getByRole("button", { name: "Mudar para o tema claro" })).toBeTruthy();
  });

  it("'system' é resolvido pelo sistema antes de inverter", () => {
    const storage = fakeStorage();
    render(<ThemeButton storage={storage} doc={doc()} matchMedia={system(true)} />);
    fireEvent.click(screen.getByRole("button", { name: "Mudar para o tema claro" }));
    expect(storage.map.get(THEME_KEY)).toBe("light");
  });
});
