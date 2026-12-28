import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contraste do que o Início pinta sobre tons com transparência: a etiqueta "Estimado" (11px sobre
 * `surface-3`) e os ladrilhos de "Precisa de atenção" (sobre o próprio tom de 15%, no cartão).
 * Com `text-muted` e `text-expense-fg` o tema claro dava 4,19:1 e 4,34:1 (#147); os valores saem
 * do `app.css` de verdade, como em `muted.contrast.test.ts`.
 */
const CSS = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

type Rgb = [number, number, number];

function tokensOf(opener: string): Record<string, string> {
  const start = CSS.indexOf(opener);
  if (start === -1) throw new Error(`bloco não encontrado: ${opener}`);
  const out: Record<string, string> = {};
  for (const match of CSS.slice(start, CSS.indexOf("}", start)).matchAll(
    /--color-([a-z0-9-]+):\s*(#[0-9a-f]{6});/g,
  )) {
    out[match[1] as string] = match[2] as string;
  }
  return out;
}

const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** `top` com opacidade `alpha` sobre `under`. */
function over(top: Rgb, alpha: number, under: Rgb): Rgb {
  return top.map((v, i) => v * alpha + (under[i] as number) * (1 - alpha)) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const THEMES = {
  claro: tokensOf("@theme static"),
  escuro: tokensOf(':root[data-theme="hf-dark"]'),
};

describe("Início: texto pequeno sobre tom com transparência", () => {
  for (const [theme, t] of Object.entries(THEMES)) {
    const get = (name: string) => rgb(t[name] as string);

    it(`etiqueta Estimado (fg a 70% sobre surface-3) passa de 4,5:1 no ${theme}`, () => {
      const surface3 = get("surface-3");
      expect(contrast(over(get("fg"), 0.7, surface3), surface3)).toBeGreaterThanOrEqual(4.5);
    });

    it(`ladrilho de limite passado (danger-fg sobre expense a 15%) passa de 4,5:1 no ${theme}`, () => {
      const fundo = over(get("expense"), 0.15, get("surface"));
      expect(contrast(get("danger-fg"), fundo)).toBeGreaterThanOrEqual(4.5);
    });

    it(`ladrilho de aviso (warning-fg sobre warning a 15%) passa de 4,5:1 no ${theme}`, () => {
      const fundo = over(get("warning"), 0.15, get("surface"));
      expect(contrast(get("warning-fg"), fundo)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("o código usa esses pares, e não o muted/expense-fg/warning de antes", () => {
    const home = read("src/features/home/attention-list.tsx");
    expect(home).toContain("bg-expense/15 text-danger-fg");
    expect(home).toContain("bg-warning/15 text-warning-fg");
    const list = read("src/features/transactions/transaction-list.tsx");
    expect(list).toContain('TAG_NEUTRAL = "bg-surface-3 text-fg/70"');
    expect(list).not.toContain("bg-surface-3 text-muted");
  });
});
