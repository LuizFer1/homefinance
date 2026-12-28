import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { heatLevel } from "../domain/projections/daily-expenses";
import { formatMoney } from "./demo";
import { type Category, ENTRIES, heatOf, INVOICE_DAY, monthAt, OPENING } from "./month";

const doc = document.implementation.createHTMLDocument("");
doc.documentElement.innerHTML = readFileSync(path.join(process.cwd(), "index.html"), "utf8");

const sum = (test: (e: (typeof ENTRIES)[number]) => boolean) =>
  ENTRIES.filter(test).reduce((total, e) => total + e.minor, 0);
const category = (name: Category) => sum((e) => e.category === name);

describe("monthAt", () => {
  it("antes do primeiro lancamento, o saldo e o que sobrou do mes anterior", () => {
    expect(monthAt(1)).toMatchObject({ available: OPENING, spent: 0, cardDebt: 0 });
  });

  it("no fim do mes, saldo = sobra + entrou - saiu - guardado", () => {
    const { available, spent } = monthAt(31);
    expect(spent).toBe(sum((e) => e.kind === "expense"));
    expect(available).toBe(OPENING + 520_000 - spent - 50_000);
  });

  it("o PDF importado no dia 12 pinta os dias passados so a partir do 12", () => {
    expect(monthAt(11).byDay[9]).toBe(0);
    expect(monthAt(12).byDay[9]).toBe(86_000);
  });

  it("guardar tira do saldo e nao conta como gasto", () => {
    expect(monthAt(25).available).toBe(monthAt(24).available - 50_000);
    expect(monthAt(25).spent).toBe(monthAt(24).spent);
    expect(monthAt(25).byDay[24]).toBe(0);
  });

  it("pagar a fatura zera o cartao e nao mexe no saldo", () => {
    expect(monthAt(INVOICE_DAY - 1).cardDebt).toBe(37_100);
    expect(monthAt(INVOICE_DAY).cardDebt).toBe(0);
    expect(monthAt(INVOICE_DAY).available).toBe(monthAt(INVOICE_DAY - 1).available);
  });
});

it("heatOf usa os mesmos degraus do calendario do app", () => {
  const max = 156_327;
  for (const minor of [0, 1, 5_780, 39_640, 41_800, 86_000, 120_000]) {
    expect(heatOf(minor, max), String(minor)).toBe(heatLevel(minor, max));
  }
  expect(heatOf(max, max)).toBe(5);
});

describe("numeros escritos no index.html", () => {
  it("o texto em ingles de cada valor e o do seu data-m", () => {
    const amounts = [...doc.querySelectorAll<HTMLElement>("[data-m]")];
    expect(amounts.length).toBeGreaterThan(20);
    for (const el of amounts) {
      const text = (el.dataset.sign ?? "") + formatMoney(Number(el.dataset.m) / 100, "en");
      expect(el.textContent?.trim(), el.outerHTML).toBe(text);
    }
  });

  /*
   * `data-of` diz de que conta o numero sai. Sem isto, mudar um lancamento em month.ts deixaria a
   * pagina com um cartao que nao soma com o saldo ao lado.
   */
  it("cada valor do mes fecha com os lancamentos", () => {
    const imported = ENTRIES.filter((e) => e.seen === 12);
    const food = category("food");
    const facts: Record<string, number> = {
      opening: OPENING,
      salary: sum((e) => e.kind === "income"),
      rent: category("housing"),
      power: category("bills"),
      market: category("groceries"),
      import: imported.reduce((total, e) => total + e.minor, 0),
      parcel: category("shopping"),
      fridge: category("shopping") * 10,
      dinner: sum((e) => e.day === 19),
      food,
      foodLeft: 60_000 - food,
      pharmacy: category("health"),
      saved: sum((e) => e.kind === "reserve"),
      invoice: sum((e) => e.card === true),
      after: monthAt(INVOICE_DAY).available,
      spent: monthAt(31).spent,
      education: category("education"),
      transport: category("transport"),
      others: category("shopping") + category("bills") + category("health"),
    };
    const seen = new Set<string>();
    for (const el of doc.querySelectorAll<HTMLElement>("[data-of]")) {
      const name = el.dataset.of ?? "";
      seen.add(name);
      expect(Number(el.dataset.m), name).toBe(facts[name]);
    }
    expect([...seen].sort()).toEqual(Object.keys(facts).sort());

    expect(doc.querySelector("[data-count=import]")?.textContent).toBe(String(imported.length));
    const quiet = monthAt(31).byDay.filter((minor) => minor === 0).length;
    expect(doc.querySelector("[data-count=quiet]")?.textContent).toBe(String(quiet));
    // O aviso do dia 19 diz "80%, perto do limite": o app avisa a partir de 80%.
    expect(Math.floor((food / 60_000) * 100)).toBe(80);
  });
});
