/**
 * O mes que a landing conta, dia por dia. Os valores vivem aqui, e nao soltos no HTML, porque a
 * pagina vende um app de contas: month.test.ts confere que todo numero desenhado fecha com estes
 * lancamentos. E a mesma casa da demo do hero (mesmo salario, aluguel e limite), em outro mes.
 *
 * Marco de 2027: comeca numa segunda, entao o 5o dia util cai no dia 5, junto do aluguel.
 */
export const DAYS = 31;
/** Coluna do dia 1 numa semana que comeca no domingo. */
export const FIRST_COLUMN = 2;

/** O que sobrou de fevereiro, em centavos. */
export const OPENING = 118_000;

export type Category =
  | "housing"
  | "education"
  | "transport"
  | "food"
  | "groceries"
  | "shopping"
  | "bills"
  | "health";

export interface Entry {
  day: number;
  minor: number;
  kind: "income" | "expense" | "reserve";
  category?: Category;
  /** Compra no cartao: sai do saldo no dia da compra, e a fatura so junta as duas. */
  card?: true;
  /** Dia em que entrou no app, quando nao e o do gasto: as linhas do PDF chegam todas no dia 12. */
  seen?: number;
}

const pdf = (day: number, minor: number, category: Category): Entry => ({
  day,
  minor,
  kind: "expense",
  category,
  seen: 12,
});

export const ENTRIES: readonly Entry[] = [
  { day: 5, minor: 520_000, kind: "income" },
  { day: 5, minor: 140_000, kind: "expense", category: "housing" },
  { day: 5, minor: 16_327, kind: "expense", category: "bills" },
  { day: 8, minor: 39_640, kind: "expense", category: "groceries" },
  pdf(1, 3_200, "food"),
  pdf(1, 3_200, "food"),
  pdf(2, 3_890, "food"),
  pdf(3, 12_000, "transport"),
  pdf(4, 2_750, "food"),
  pdf(6, 41_800, "transport"),
  pdf(7, 5_490, "food"),
  pdf(7, 3_500, "food"),
  pdf(9, 5_200, "food"),
  pdf(10, 86_000, "education"),
  pdf(11, 2_880, "food"),
  pdf(11, 1_650, "food"),
  pdf(12, 1_860, "food"),
  pdf(12, 1_300, "food"),
  { day: 17, minor: 23_900, kind: "expense", category: "shopping", card: true },
  { day: 19, minor: 13_200, kind: "expense", category: "food", card: true },
  { day: 21, minor: 5_780, kind: "expense", category: "health" },
  { day: 25, minor: 50_000, kind: "reserve" },
];

/** Dia em que a fatura e marcada como paga. */
export const INVOICE_DAY = 29;

export interface MonthView {
  /** O "Podemos gastar": tudo que entrou, menos o que saiu, menos o guardado. */
  available: number;
  /** "Ja descontados do cartao a pagar". */
  cardDebt: number;
  spent: number;
  /** Saida de cada dia, na posicao `dia - 1`. */
  byDay: number[];
}

/** O mes como o app o mostraria no dia `today`. So depende do dia: rolar para tras desfaz tudo. */
export function monthAt(today: number): MonthView {
  const view: MonthView = {
    available: OPENING,
    cardDebt: 0,
    spent: 0,
    byDay: new Array<number>(DAYS).fill(0),
  };
  for (const { day, minor, kind, card, seen = day } of ENTRIES) {
    if (seen > today) continue;
    view.available += kind === "income" ? minor : -minor;
    if (kind !== "expense") continue;
    view.spent += minor;
    view.byDay[day - 1] = (view.byDay[day - 1] ?? 0) + minor;
    if (card && today < INVOICE_DAY) view.cardDebt += minor;
  }
  return view;
}

/**
 * Degrau de cor do dia: o mesmo de `heatLevel` do app (4 degraus relativos ao maior dia), com 5
 * para o pico, que la tambem e o unico na cor cheia. Copia, e nao import: o modulo do app traz os
 * filtros de lancamento junto. O teste compara os dois.
 */
export function heatOf(minor: number, max: number): number {
  if (minor <= 0) return 0;
  return minor === max ? 5 : Math.max(1, Math.ceil((minor / max) * 4));
}
