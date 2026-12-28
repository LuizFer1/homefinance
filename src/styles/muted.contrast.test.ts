import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contraste do texto secundário (`muted`, que também é a cor do `hf-label`) sobre os
 * fundos em que ele aparece, nos dois temas. Texto pequeno pede 4,5:1 (WCAG 1.4.3).
 * Os valores saem do `app.css` de verdade, como em `card-colors.contrast.test.ts`.
 */
const CSS = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

function tokensOf(opener: string): Record<string, string> {
  const start = CSS.indexOf(opener);
  if (start === -1) throw new Error(`bloco não encontrado: ${opener}`);
  const end = CSS.indexOf("}", start);
  const out: Record<string, string> = {};
  for (const match of CSS.slice(start, end).matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6});/g)) {
    out[match[1] as string] = match[2] as string;
  }
  return out;
}

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const THEMES = {
  claro: tokensOf("@theme static"),
  escuro: tokensOf(':root[data-theme="hf-dark"]'),
};

describe("muted nos dois temas", () => {
  for (const [theme, tokens] of Object.entries(THEMES)) {
    for (const background of ["bg", "surface", "surface-2"]) {
      it(`passa de 4,5:1 sobre ${background} no ${theme}`, () => {
        const muted = tokens.muted as string;
        const surface = tokens[background] as string;
        expect(contrast(muted, surface)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("número do dia no calendário de saídas", () => {
  // Os dois degraus mais fortes do mapa (`MIX` em heat-map.tsx): 78% e o dia de pico.
  const mix = (over: string, under: string, share: number) =>
    `#${[1, 3, 5]
      .map((at) => {
        const [a, b] = [over, under].map((hex) => Number.parseInt(hex.slice(at, at + 2), 16));
        const value = Math.round((a as number) * share + (b as number) * (1 - share));
        return value.toString(16).padStart(2, "0");
      })
      .join("")}`;

  for (const [theme, tokens] of Object.entries(THEMES)) {
    for (const share of [0.78, 1]) {
      it(`on-expense passa de 4,5:1 com ${share * 100}% de expense no ${theme}`, () => {
        const fill = mix(tokens.expense as string, tokens["surface-2"] as string, share);
        expect(contrast(tokens["on-expense"] as string, fill)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("texto secundário", () => {
  it("hf-label usa muted, e não um fg com transparência", () => {
    const start = CSS.indexOf("@utility hf-label");
    const body = CSS.slice(start, CSS.indexOf("}", start));
    expect(body).toContain("var(--color-muted)");
    expect(body).not.toContain("color-mix");
  });

  it("nenhum text-fg/55 sobra em src (3,2 a 3,7:1 no claro): é text-muted", () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (
          /\.tsx?$/.test(name) &&
          !name.endsWith(".test.ts") &&
          !name.endsWith(".test.tsx")
        ) {
          if (readFileSync(path, "utf8").includes("fg/55")) found.push(path);
        }
      }
    };
    walk(resolve(process.cwd(), "src"));
    expect(found).toEqual([]);
  });
});
