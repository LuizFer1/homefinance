import "./landing.css";
import { hubDeepLinkTarget } from "./deep-link";
import { type DemoFrame, demoFrame, formatAmount, formatMoney, LOOP_MS, STILL_T } from "./demo";
import { applyLang, LANG_KEY, type Lang, pickLang } from "./i18n";
import { createInstallFlow, type InstallPromptEvent } from "./install";
import { DAYS, FIRST_COLUMN, heatOf, monthAt } from "./month";
import { detectPlatform, type Platform } from "./platform";

// Deep link do hub: a pessoa quer o app, nao a vitrine. Antes de qualquer
// coisa, para a pagina nem precisar pintar.
const hubTarget = hubDeepLinkTarget(location.hash, location.href);
if (hubTarget !== null) location.replace(hubTarget);

const root = document.documentElement;
root.classList.add("js");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * Storage so para lembrar o idioma. Referenciar `localStorage` ja lanca em aba
 * privada ou com cookies bloqueados; a pagina tem que funcionar igual sem ele.
 */
function readLang(): string | null {
  try {
    return window.localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {}
}

// --- Plataforma ---------------------------------------------------------------

const platform: Platform = detectPlatform({
  userAgent: navigator.userAgent,
  maxTouchPoints: navigator.maxTouchPoints,
  coarse: window.matchMedia("(pointer: coarse)").matches,
});
root.dataset.platform = platform;

function markInstalled(): void {
  root.dataset.installed = "";
}

if (window.matchMedia("(display-mode: standalone)").matches) markInstalled();

// --- Demo do celular ---------------------------------------------------------------

const stage = document.querySelector<HTMLElement>("[data-demo]");
const q = <T extends Element = HTMLElement>(sel: string) => stage?.querySelector<T>(sel) ?? null;
const qa = <T extends Element = HTMLElement>(sel: string) => [
  ...(stage?.querySelectorAll<T>(sel) ?? []),
];

const demo = {
  screen: q("[data-d=screen]"),
  entry: q("[data-d=entry]"),
  amount: q("[data-d=amount]"),
  keys: qa("[data-key]"),
  taps: qa("[data-tap]"),
  save: q("[data-d=save]"),
  toast: q("[data-d=toast]"),
  newRow: q("[data-d=newrow]"),
  balance: q("[data-d=balance]"),
  bal: q("[data-d=bal]"),
  spent: q("[data-d=spent]"),
  food: q("[data-d=food]"),
  layers: qa("[data-d=layer]"),
};

let lang: Lang = "en";
let lastT = STILL_T;

/** Valores escondidos pelo olho. Mascara sem sinal, como no app: "−••••" contaria se foi gasto. */
let hidden = false;
const masked = (text: string) => (hidden ? "••••" : text);

/** Aplica um quadro. So escreve no DOM; toda decisao ja veio pronta de demoFrame. */
function renderDemo(f: DemoFrame): void {
  demo.screen?.classList.toggle("on", f.screenVisible);
  demo.entry?.classList.toggle("open", f.entryOpen);
  demo.entry?.classList.toggle("picked", f.categoryPicked);
  if (demo.amount) {
    demo.amount.textContent = masked(formatAmount(f.cents / 100, lang));
    demo.amount.classList.toggle("muted", f.cents === 0);
  }
  for (const key of demo.keys) key.classList.toggle("pressed", key.dataset.key === f.pressedKey);
  for (const el of demo.taps) {
    const tap = f.taps[el.dataset.tap as keyof DemoFrame["taps"]];
    if (!tap) continue;
    el.style.opacity = tap.o.toFixed(2);
    el.style.transform = `scale(${tap.s.toFixed(3)})`;
  }
  demo.save?.classList.toggle("pressed", f.savePressed);
  demo.toast?.classList.toggle("on", f.toast);
  demo.newRow?.classList.toggle("on", f.saved);
  demo.balance?.classList.toggle("changed", f.saved);

  if (demo.bal) demo.bal.textContent = masked(formatAmount(f.balance, lang));
  if (demo.spent) demo.spent.textContent = masked(formatMoney(f.spent, lang));
  if (demo.food) demo.food.textContent = masked(formatMoney(f.food, lang));
  // No HTML a camada maior vem primeiro, para as menores ficarem por cima dela.
  demo.layers.forEach((layer, i) => {
    layer.style.width = `${(f.reach[2 - i] ?? 0).toFixed(2)}%`;
  });
}

/*
 * Relogio da demo: 50ms por quadro, como no prototipo. So anda com o palco na
 * tela e a aba visivel — ninguem ve, ninguem paga bateria. O tempo parado nao
 * conta: ao voltar, a demo continua de onde estava em vez de pular.
 */
function startDemo(): void {
  if (!stage) return;
  if (reduceMotion) {
    renderDemo(demoFrame(STILL_T));
    return;
  }

  let visible = false;
  let raf = 0;
  let clock = 400;
  let prev = 0;

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (prev === 0) prev = now;
    const dt = now - prev;
    if (dt < 50) return;
    prev = now;
    clock = (clock + Math.min(dt, 250)) % LOOP_MS;
    lastT = clock;
    renderDemo(demoFrame(clock));
  };

  const sync = () => {
    const run = visible && document.visibilityState === "visible";
    if (run && raf === 0) {
      prev = 0;
      raf = requestAnimationFrame(tick);
    } else if (!run && raf !== 0) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    sync();
  }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  renderDemo(demoFrame(clock));
}

// --- O mes: calendario e saldo andam com a rolagem ---------------------------------------

const get = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const calendar = get("[data-calendar]");
const available = get("[data-available]");
const cardLine = get("[data-card-debt]");
const cardValue = get("[data-card-value]");
const todayLabel = get("[data-today]");
const stops = [...document.querySelectorAll<HTMLElement>("[data-stop]")];

const cells = Array.from({ length: DAYS }, (_, i) => {
  const cell = document.createElement("span");
  cell.textContent = String(i + 1);
  // Atraso so da pintura: os dias do PDF aparecem um atras do outro.
  cell.style.setProperty("--i", String(i));
  return cell;
});
cells[0]?.style.setProperty("--first", String(FIRST_COLUMN));
calendar?.append(...cells);

const dayLabel = (day: number) => (lang === "pt" ? `${day} de março` : `March ${day}`);

let today = 1;

function renderMonth(): void {
  const view = monthAt(today);
  const max = Math.max(...view.byDay);
  cells.forEach((cell, i) => {
    cell.dataset.heat = String(heatOf(view.byDay[i] ?? 0, max));
    cell.classList.toggle("future", i + 1 > today);
    cell.classList.toggle("today", i + 1 === today);
  });
  if (todayLabel) todayLabel.textContent = dayLabel(today);
  if (cardValue) cardValue.textContent = masked(formatMoney(view.cardDebt / 100, lang));
  cardLine?.classList.toggle("on", view.cardDebt > 0);

  if (!available) return;
  // O saldo troca de uma vez e entra do lado para onde foi, como no app: contar de um ao outro
  // mostraria saldos que nunca existiram. Trocar so de idioma nao e mudanca de saldo, e com os
  // valores escondidos nada se move: a direcao contaria se subiu ou desceu.
  const before = Number(available.dataset.m);
  available.dataset.m = String(view.available);
  available.textContent = masked(formatMoney(view.available / 100, lang));
  if (reduceMotion || hidden || before === view.available) return;
  const from = view.available < before ? "-10px" : "10px";
  available.animate([{ opacity: 0, transform: `translateY(${from})` }, {}], {
    duration: 250,
    easing: "ease-out",
  });
}

/*
 * A parada atual e a ultima cujo topo passou da linha de leitura. Medir a cada rolagem, em vez de
 * somar entradas e saidas de um observer, deixa o saldo certo tambem quando a pessoa pula pelo
 * menu, volta ou recarrega no meio da pagina.
 */
function followScroll(): void {
  const line = window.innerHeight * 0.6;
  let next = 1;
  for (const stop of stops) {
    if (stop.getBoundingClientRect().top > line) break;
    next = Number(stop.dataset.stop);
    stop.classList.add("seen");
  }
  if (next === today) return;
  today = next;
  renderMonth();
}

let queued = false;
function queueFollow(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    followScroll();
  });
}
window.addEventListener("scroll", queueFollow, { passive: true });
window.addEventListener("resize", queueFollow);

/** Escreve de novo todo valor da pagina: muda com o idioma e com o olho. */
function renderValues(): void {
  for (const el of document.querySelectorAll<HTMLElement>("[data-m]")) {
    const text = `${el.dataset.sign ?? ""}${formatMoney(Number(el.dataset.m) / 100, lang)}`;
    // Sem `.m` fica so o total do cupom: o preco do app nao e segredo de ninguem.
    el.textContent = el.classList.contains("m") ? masked(text) : text;
  }
  renderDemo(demoFrame(lastT));
  renderMonth();
}

// O olho do app, valendo para a pagina inteira.
const peek = get<HTMLButtonElement>("[data-peek]");
peek?.addEventListener("click", () => {
  hidden = !hidden;
  peek.setAttribute("aria-pressed", String(hidden));
  renderValues();
});

// --- Sem internet -------------------------------------------------------------------------

// O convite para testar sem rede so aparece com a pagina ja guardada pelo service worker: antes
// disso (primeiros segundos, aba privada) recarregar daria a tela de erro do navegador.
void navigator.serviceWorker?.ready.then(() => {
  root.dataset.cached = "";
});
const markOffline = () => root.toggleAttribute("data-offline", !navigator.onLine);
window.addEventListener("online", markOffline);
window.addEventListener("offline", markOffline);
markOffline();

// --- Idioma ---------------------------------------------------------------------------

function setLang(next: Lang): void {
  lang = next;
  applyLang(document, next);
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-lang]")) {
    button.setAttribute("aria-pressed", String(button.dataset.lang === next));
  }
  // Valores e datas nao estao no dicionario: sao os mesmos nos dois idiomas, so muda o formato.
  for (const el of document.querySelectorAll<HTMLElement>("[data-day]")) {
    el.textContent = dayLabel(Number(el.dataset.day));
  }
  renderValues();
}

setLang(pickLang(readLang(), navigator.language));

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-lang]")) {
  button.addEventListener("click", () => {
    const next = button.dataset.lang === "pt" ? "pt" : "en";
    setLang(next);
    saveLang(next);
  });
}

startDemo();

// --- Movimento ------------------------------------------------------------------------

// `motion` liga os estados iniciais escondidos do CSS (barras vazias, cupom dentro da fenda).
// Vem do script: sem ele, ou com movimento reduzido, tudo nasce no estado final.
if (!reduceMotion) {
  root.classList.add("motion");
  const print = get("[data-print]");
  if (print) {
    const printer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        printer.disconnect();
        print.classList.add("seen");
      },
      { threshold: 0.35 },
    );
    printer.observe(print);
  }
}
followScroll();

// --- Instalacao -----------------------------------------------------------------------

const flow = createInstallFlow();

window.addEventListener("beforeinstallprompt", (event) => {
  flow.capture(event as InstallPromptEvent);
});
window.addEventListener("appinstalled", markInstalled);

const sheet = document.getElementById("donate") as HTMLDialogElement | null;

function openSheet(view: "donate" | "steps"): void {
  if (!sheet) return;
  sheet.dataset.view = view;
  if (!sheet.open) sheet.showModal();
}

async function installNow(): Promise<void> {
  const result = await flow.install();
  if (result === "accepted") {
    markInstalled();
    sheet?.close();
  } else if (result === "dismissed") {
    sheet?.close();
  } else {
    // Sem prompt (iPhone, Firefox, prompt ja usado): a folha vira o passo a passo.
    openSheet("steps");
  }
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-install]")) {
  button.addEventListener("click", () => {
    // Sem <dialog> (navegador muito velho), a doacao sai do caminho: instalar
    // nunca depende de ver o convite.
    if (sheet && typeof sheet.showModal === "function") openSheet("donate");
    else void installNow();
  });
}

document.querySelector("[data-install-now]")?.addEventListener("click", () => {
  // O prompt() precisa deste clique como gesto do usuario: nada de await antes.
  void installNow();
});

for (const button of sheet?.querySelectorAll("[data-close]") ?? []) {
  button.addEventListener("click", () => sheet?.close());
}

// Toque no fundo escurecido fecha. O ::backdrop nao e elemento: o clique nele
// chega com alvo no proprio <dialog> — mas o padding da folha tambem. So a
// posicao fora do retangulo separa um do outro.
sheet?.addEventListener("click", (event) => {
  if (event.target !== sheet) return;
  const r = sheet.getBoundingClientRect();
  const inside =
    event.clientX >= r.left &&
    event.clientX <= r.right &&
    event.clientY >= r.top &&
    event.clientY <= r.bottom;
  if (!inside) sheet.close();
});
