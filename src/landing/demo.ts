import type { Lang } from "./i18n";

/**
 * Demonstracao do celular no hero: 15s em loop. Toca no "+", digita R$ 38,90, escolhe
 * Alimentacao, salva, e o Inicio mostra o gasto novo com o aviso de "Desfazer".
 *
 * Todo valor da tela e derivado so do relogio `t` (ms desde o inicio do ciclo),
 * como no handoff. Sem estado acumulado, nao ha como a demo "dessincronizar":
 * pausar, pular quadros ou voltar da aba em segundo plano da sempre a mesma
 * tela para o mesmo `t`.
 */
export const LOOP_MS = 15_000;

/** Tela parada para quem pede menos movimento: o Inicio, sem o lancamento aberto. */
export const STILL_T = 1000;

/** Instantes (ms) de cada toque. Entre `food` e `save` ha tempo de ler as linhas ja respondidas. */
const TAP = {
  plus: 2300,
  k3: 3700,
  k8: 4150,
  k9: 4600,
  k0: 5050,
  food: 6200,
  save: 9300,
} as const;

export type TapName = keyof typeof TAP;

const KEY_TAPS: ReadonlyArray<[key: string, tap: TapName]> = [
  ["3", "k3"],
  ["8", "k8"],
  ["9", "k9"],
  ["0", "k0"],
];

/** Depois do toque em salvar, o lancamento desce e o Inicio ja mostra o gasto. */
const CLOSE_T = 9600;
const SAVED_T = 9750;

/**
 * O mes desenhado, em reais. As contas fecham entre si (entrou 5.200, gastou 2.212, sobram
 * 2.988): a pagina vende um app de contas, e quem confere a soma nao pode achar erro.
 */
const ENTRY = 38.9;
const MONTH = { balance: 2988, spent: 2212, housing: 1400, groceries: 412, food: 210 };

export interface Tap {
  /** Opacidade do circulo do toque. */
  o: number;
  /** Escala do circulo do toque. */
  s: number;
}

export interface DemoFrame {
  screenVisible: boolean;
  /** O lancamento aberto por cima do Inicio. */
  entryOpen: boolean;
  /** Categoria escolhida: o teclado recolhe e as linhas ja respondidas aparecem. */
  categoryPicked: boolean;
  savePressed: boolean;
  /** Valor digitado no teclado, em centavos. */
  cents: number;
  /** Tecla afundada neste quadro, se houver. */
  pressedKey: string | null;
  taps: Record<TapName, Tap>;
  /** O gasto ja entrou no Inicio. */
  saved: boolean;
  toast: boolean;
  balance: number;
  spent: number;
  food: number;
  /** Ate onde vai cada camada da barra do mes, em %: moradia, mercado, alimentacao. */
  reach: [housing: number, groceries: number, food: number];
}

/** Circulo do toque: cresce de .7 a 1.2 e some em 600ms. */
function tap(t: number, at: number): Tap {
  const p = (t - at + 150) / 600;
  if (p < 0 || p > 1) return { o: 0, s: 0.6 };
  return { o: p < 0.3 ? p / 0.3 : 1 - (p - 0.3) / 0.7, s: 0.7 + 0.5 * p };
}

export function demoFrame(rawT: number): DemoFrame {
  const t = ((rawT % LOOP_MS) + LOOP_MS) % LOOP_MS;
  const typed = KEY_TAPS.filter(([, name]) => t >= TAP[name] + 100).length;
  const pressed = KEY_TAPS.find(([, name]) => t >= TAP[name] - 60 && t < TAP[name] + 220);

  const taps = Object.fromEntries(
    (Object.keys(TAP) as TapName[]).map((name) => [name, tap(t, TAP[name])]),
  ) as Record<TapName, Tap>;

  // O saldo troca de uma vez, como no app: contar de um ao outro mostraria saldos que nunca
  // existiram.
  const saved = t >= SAVED_T;
  const added = saved ? ENTRY : 0;
  const spent = MONTH.spent + added;
  const food = MONTH.food + added;
  const share = (value: number) => (value / spent) * 100;

  return {
    screenVisible: t >= 400 && t <= 14_500,
    entryOpen: t >= TAP.plus + 200 && t < CLOSE_T,
    categoryPicked: t >= TAP.food + 100,
    savePressed: t >= TAP.save && t < CLOSE_T,
    cents: Number.parseInt("3890".slice(0, typed) || "0", 10),
    pressedKey: pressed ? pressed[0] : null,
    taps,
    saved,
    toast: t >= 9950 && t < 14_000,
    balance: MONTH.balance - added,
    spent,
    food,
    reach: [
      share(MONTH.housing),
      share(MONTH.housing + MONTH.groceries),
      share(MONTH.housing + MONTH.groceries + food),
    ],
  };
}

/** Valor sem a moeda, no formato do idioma: `pt` = 2.988,00, `en` = 2,988.00. */
export function formatAmount(value: number, lang: Lang): string {
  const [int = "0", dec = "00"] = value.toFixed(2).split(".");
  const [group, point] = lang === "pt" ? [".", ","] : [",", "."];
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, group)}${point}${dec}`;
}

/** Com a moeda na frente: "R$ 2.988,00" e "$2,988.00". */
export const formatMoney = (value: number, lang: Lang) =>
  `${lang === "pt" ? "R$ " : "$"}${formatAmount(value, lang)}`;
