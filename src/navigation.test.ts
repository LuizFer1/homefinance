import { describe, expect, it } from "vitest";
import {
  goBack,
  goToTab,
  HOME,
  leaveBook,
  markedTab,
  type Nav,
  navDepth,
  openPlace,
  type Place,
  remember,
  stepBack,
  TAB_IDS,
} from "./navigation";

const CONFIG: Place = { screen: "config" };
const NEGOCIO: Place = { screen: "negocio" };
const HELP: Place = { screen: "section", section: "help" };
const CATEGORIES: Place = { screen: "section", section: "category" };
const RESERVE: Place = { screen: "reserve", id: "01JC0000000000000000000001" };
const invoices = (cardId: string, month: string): Place => ({ screen: "invoices", cardId, month });
const open = (nav: Nav, ...places: Place[]) => places.reduce(openPlace, nav);

describe("navegação", () => {
  it("as abas vêm na ordem da barra", () => {
    expect(TAB_IDS).toEqual(["inicio", "extrato", "planejar", "dashboard"]);
  });

  it("entre abas, o lado é o da barra", () => {
    const extrato = goToTab(HOME, "extrato");
    expect(extrato.dir).toBe("next");
    expect(goToTab(extrato, "dashboard").dir).toBe("next");
    expect(goToTab(extrato, "inicio").dir).toBe("back");
  });

  it("de uma sub-tela, o lado conta da aba a que ela pertence", () => {
    const bill = open(HOME, invoices("a", "2026-08"));
    expect(goToTab(bill, "dashboard").dir).toBe("next");
    expect(goToTab(bill, "planejar").dir).toBe("back");
    expect(goToTab(bill, "extrato").dir).toBe("back");
    // Os Ajustes não são de aba nenhuma: conta a aba onde foram abertos.
    const settings = open(goToTab(HOME, "extrato"), CONFIG, HELP);
    expect(goToTab(settings, "planejar").dir).toBe("next");
    expect(goToTab(settings, "extrato").dir).toBe("back");
  });

  it("cada volta leva à tela de onde se veio, uma de cada vez", () => {
    const deep = open(HOME, CONFIG, HELP, CATEGORIES);
    expect(deep.dir).toBe("next");
    const once = goBack(deep);
    expect(once).toMatchObject({ place: HELP, dir: "back" });
    const twice = goBack(once);
    expect(twice.place).toEqual(CONFIG);
    expect(goBack(twice)).toMatchObject({ place: { screen: "inicio" }, trail: [] });
  });

  it("abrir a tela que já está aberta não cria uma volta para ela mesma", () => {
    const help = open(HOME, HELP);
    expect(openPlace(help, HELP)).toBe(help);
  });

  it("abrir a tela que já está no caminho é voltar para ela, sem empilhar de novo", () => {
    const again = openPlace(open(HOME, CONFIG, HELP), CONFIG);
    expect(again).toMatchObject({ place: CONFIG, dir: "back" });
    expect(goBack(again)).toMatchObject({ place: { screen: "inicio" }, trail: [] });
  });

  it("o que foi escolhido na tela volta com ela, e some ao abri-la de novo", () => {
    const july: Place = { screen: "dashboard", month: "2026-07" };
    const summary = remember(goToTab(HOME, "dashboard"), july);
    const business = openPlace(summary, NEGOCIO);
    expect(goBack(business).place).toEqual(july);
    expect(goToTab(goToTab(summary, "extrato"), "dashboard").place).toEqual({
      screen: "dashboard",
    });
    expect(leaveBook(openPlace(summary, CONFIG), "business").trail.at(-1)).toEqual({
      screen: "dashboard",
    });
    expect(goBack(openPlace(goToTab(summary, "dashboard"), NEGOCIO)).place).toEqual(july);
    // Um aviso atrasado da tela que já saiu não troca a que está aberta.
    expect(remember(business, july)).toBe(business);
  });

  it("a aba marcada: Negócio é Resumo, Faturas e reserva são Planejar, Ajustes nenhuma", () => {
    expect(markedTab(NEGOCIO)).toBe("dashboard");
    expect(markedTab(invoices("a", "2026-08"))).toBe("planejar");
    expect(markedTab(RESERVE)).toBe("planejar");
    expect(markedTab(CONFIG)).toBeNull();
    expect(markedTab(HELP)).toBeNull();
  });

  it("trocar de conta tira da tela e do caminho o que é só da outra", () => {
    const business = open(goToTab(HOME, "dashboard"), NEGOCIO);
    expect(leaveBook(business, "personal")).toMatchObject({
      place: { screen: "inicio" },
      trail: [],
      dir: "back",
    });
    expect(leaveBook(open(HOME, invoices("a", "2026-08")), "business")).toMatchObject({
      place: { screen: "planejar" },
      trail: [],
    });
    // Nos Ajustes a pessoa fica, mas a volta não passa mais pelo Negócio.
    const settings = leaveBook(open(business, CONFIG), "personal");
    expect(settings.place).toEqual(CONFIG);
    expect(goBack(settings).place).toEqual({ screen: "dashboard" });
    const extrato = goToTab(HOME, "extrato");
    expect(leaveBook(extrato, "business")).toBe(extrato);
  });
});

describe("voltar do sistema", () => {
  const ARTICLE: Place = { screen: "section", section: "help", article: "editar-categorias" };

  it("a profundidade conta aba, sub-telas e artigos, inclusive o que ficou no caminho", () => {
    expect(navDepth(HOME)).toBe(0);
    expect(navDepth(goToTab(HOME, "extrato"))).toBe(1);
    expect(navDepth(open(HOME, CONFIG))).toBe(1);
    expect(navDepth(open(goToTab(HOME, "planejar"), RESERVE))).toBe(2);
    expect(navDepth(open(HOME, CONFIG, HELP))).toBe(2);
    expect(navDepth(open(HOME, CONFIG, ARTICLE))).toBe(3);
    expect(navDepth(open(HOME, CONFIG, ARTICLE, CATEGORIES))).toBe(4);
  });

  it("cada passo desce exatamente um nível, na ordem artigo, sub-tela, aba, e para em Início", () => {
    let nav = open(goToTab(HOME, "dashboard"), CONFIG, ARTICLE, CATEGORIES);
    const seen: string[] = [];
    while (navDepth(nav) > 0) {
      const next = stepBack(nav);
      expect(navDepth(next)).toBe(navDepth(nav) - 1);
      expect(next.trail.length === nav.trail.length || next.dir === "back").toBe(true);
      nav = next;
      const { place } = nav;
      seen.push(
        place.screen === "section" ? `${place.section}:${place.article ?? ""}` : place.screen,
      );
    }
    expect(seen).toEqual(["help:editar-categorias", "help:", "config", "dashboard", "inicio"]);
    expect(stepBack(nav)).toBe(nav);
  });
});
