import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { DATA_THEME, initTheme, type MediaQueryLike, THEME_KEY } from "./theme";
import { ThemeButton } from "./theme-button";
import { ThemeToggle } from "./theme-toggle";

let stop: (() => void) | null = null;
afterEach(() => {
  cleanup();
  stop?.();
  stop = null;
});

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

/** Sistema falso: `flip` troca o tema e avisa quem assinou o `change`. */
function fakeSystem(dark: boolean) {
  const listeners = new Set<() => void>();
  const query: MediaQueryLike = {
    matches: dark,
    addEventListener: (_t, l) => listeners.add(l),
    removeEventListener: (_t, l) => listeners.delete(l),
  };
  return {
    matchMedia: () => query,
    flip(next: boolean) {
      query.matches = next;
      for (const l of listeners) l();
    },
  };
}

function setup(initial: Record<string, string>, dark = false) {
  const storage = fakeStorage(initial);
  const doc = document.implementation.createHTMLDocument("teste");
  const system = fakeSystem(dark);
  stop = initTheme({ storage, doc, matchMedia: system.matchMedia });
  return { storage, doc, system };
}

describe("ThemeButton", () => {
  it("no claro oferece o escuro e grava 'dark'", () => {
    const { storage, doc } = setup({ [THEME_KEY]: "light" });
    render(<ThemeButton />);
    fireEvent.click(screen.getByRole("button", { name: "Mudar para o tema escuro" }));
    expect(storage.map.get(THEME_KEY)).toBe("dark");
    expect(doc.documentElement.getAttribute(DATA_THEME)).toBe("hf-dark");
    expect(screen.getByRole("button", { name: "Mudar para o tema claro" })).toBeTruthy();
  });

  it("'system' é resolvido pelo sistema antes de inverter", () => {
    const { storage } = setup({}, true);
    render(<ThemeButton />);
    fireEvent.click(screen.getByRole("button", { name: "Mudar para o tema claro" }));
    expect(storage.map.get(THEME_KEY)).toBe("light");
  });

  it("em 'system' acompanha a troca de tema do sistema", async () => {
    const { system } = setup({}, false);
    render(<ThemeButton />);
    expect(screen.getByRole("button", { name: "Mudar para o tema escuro" })).toBeTruthy();
    system.flip(true);
    expect(await screen.findByRole("button", { name: "Mudar para o tema claro" })).toBeTruthy();
  });

  it("com tema fixo, ignora a troca do sistema", async () => {
    const { system } = setup({ [THEME_KEY]: "light" }, false);
    render(<ThemeButton />);
    system.flip(true);
    await Promise.resolve();
    expect(screen.getByRole("button", { name: "Mudar para o tema escuro" })).toBeTruthy();
  });

  it("botão e segmentado montados juntos ficam em sincronia", async () => {
    setup({ [THEME_KEY]: "light" });
    render(
      <>
        <ThemeButton />
        <ThemeToggle />
      </>,
    );
    expect((screen.getByRole("radio", { name: "Claro" }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Mudar para o tema escuro" }));
    expect(
      ((await screen.findByRole("radio", { name: "Escuro" })) as HTMLInputElement).checked,
    ).toBe(true);

    // O "Claro" precisa continuar respondendo depois do toque no cabeçalho.
    fireEvent.click(screen.getByRole("radio", { name: "Claro" }));
    expect(
      (await screen.findByRole("button", { name: "Mudar para o tema escuro" })) as HTMLElement,
    ).toBeTruthy();
    expect((screen.getByRole("radio", { name: "Claro" }) as HTMLInputElement).checked).toBe(true);
  });
});
