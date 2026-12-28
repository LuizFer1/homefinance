import type { Ulid } from "./domain/ids/ulid";
import type { Book } from "./domain/model/book";
import type { SettingsSection } from "./features/settings/settings-page";

/** As abas, na ordem da barra, que é também a do arraste. Iguais nas duas contas. */
export const TABS = [
  { id: "inicio", label: "Início", icon: "house" },
  { id: "extrato", label: "Extrato", icon: "file-text" },
  { id: "planejar", label: "Planejar", icon: "calendar-check" },
  { id: "dashboard", label: "Resumo", icon: "chart-pie-slice" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

export const TAB_IDS: readonly TabId[] = TABS.map((tab) => tab.id);

/**
 * Tudo que pode estar na tela: uma aba, ou uma sub-tela aberta a partir de outra.
 *
 * `month` e `article` são o que a pessoa escolheu ali dentro (ver `remember`). Moram no lugar, e
 * não na página, que desmonta ao abrir uma sub-tela: a volta mostraria outro mês, na mesma
 * rolagem, e ela leria o número errado sem perceber.
 */
export type Place =
  | { screen: Exclude<TabId, "dashboard"> }
  | { screen: "dashboard"; month?: string }
  | { screen: "negocio" }
  | { screen: "invoices"; cardId: string | null; month: string | null }
  | { screen: "reserve"; id: Ulid }
  | { screen: "config" }
  | { screen: "section"; section: SettingsSection; article?: string | null };

export interface Nav {
  place: Place;
  /**
   * O caminho até `place`, da aba para cá. É uma pilha, e não uma origem só: de Início aos
   * Ajustes, à Ajuda e às Faturas são três voltas, cada uma para a tela de onde se veio.
   */
  trail: readonly Place[];
  /**
   * Lado de onde `place` entra; `none` quando o navegador já animou o gesto. Muda junto com
   * `place`: separados, a entrada leria o lado antigo.
   */
  dir: "next" | "back" | "none";
}

export const HOME: Nav = { place: { screen: "inicio" }, trail: [], dir: "next" };

/** Identidade da tela: mudou, a anterior sai e a nova é montada do zero. */
export function placeId(place: Place): string {
  switch (place.screen) {
    // Cartão e mês fazem parte: Faturas só os lê ao montar.
    case "invoices":
      return `invoices:${place.cardId ?? ""}:${place.month ?? ""}`;
    case "reserve":
      return `reserve:${place.id}`;
    case "section":
      return `section:${place.section}`;
    default:
      return place.screen;
  }
}

/** Aba marcada na barra, ou `null` nos Ajustes, que não são de aba nenhuma. */
export function markedTab(place: Place): TabId | null {
  switch (place.screen) {
    case "negocio":
      return "dashboard";
    case "invoices":
    case "reserve":
      return "planejar";
    case "config":
    case "section":
      return null;
    default:
      return place.screen;
  }
}

const isTab = (place: Place) => TAB_IDS.some((id) => id === place.screen);

/** Ir para uma aba, pela barra, pelo arraste ou por um atalho: esquece o caminho de volta. */
export function goToTab(nav: Nav, tab: TabId): Nav {
  // Tocar na aba já aberta não muda nada na tela: não pode, calado, esquecer o mês escolhido nela.
  if (nav.place.screen === tab) return nav;
  // Os Ajustes não têm lugar na barra: o lado se mede da aba onde foram abertos.
  const from = markedTab(nav.place) ?? markedTab(nav.trail[0] ?? HOME.place) ?? "inicio";
  const step = TAB_IDS.indexOf(tab) - TAB_IDS.indexOf(from);
  // Da sub-tela para a própria aba é uma volta.
  const back = step < 0 || (step === 0 && !isTab(nav.place));
  return { place: { screen: tab }, trail: [], dir: back ? "back" : "next" };
}

export function openPlace(nav: Nav, place: Place): Nav {
  const id = placeId(place);
  if (id === placeId(nav.place)) return nav;
  // Já está no caminho ("Abrir Ajustes", na Ajuda aberta pelos Ajustes): é uma volta. Empilhar de
  // novo pediria dois toques a mais em Voltar, passando duas vezes pela mesma tela.
  const at = nav.trail.findIndex((visited) => placeId(visited) === id);
  const visited = nav.trail[at];
  if (visited !== undefined) return { place: visited, trail: nav.trail.slice(0, at), dir: "back" };
  return { place, trail: [...nav.trail, nav.place], dir: "next" };
}

/** Guarda no lugar atual o que foi escolhido nele. Não troca de tela: a identidade é a mesma. */
export function remember(nav: Nav, place: Place): Nav {
  return placeId(place) === placeId(nav.place) ? { ...nav, place } : nav;
}

export function goBack(nav: Nav): Nav {
  const place = nav.trail.at(-1);
  if (place === undefined) return { ...HOME, dir: "back" };
  return { place, trail: nav.trail.slice(0, -1), dir: "back" };
}

const articleOf = (place: Place) => (place.screen === "section" ? (place.article ?? null) : null);

/**
 * Quantos voltares do sistema separam a tela de agora do Início. O artigo conta também no caminho:
 * quem saiu dele por um "Abrir …" volta para ele, e só depois para a lista da Ajuda.
 */
export function navDepth({ place, trail }: Nav): number {
  const articles = [...trail, place].filter((visited) => articleOf(visited) !== null).length;
  const root = trail[0] ?? place;
  return trail.length + articles + (root.screen === "inicio" ? 0 : 1);
}

/** Um voltar do sistema: sai do artigo, da sub-tela ou da aba. Em Início não há o que desfazer. */
export function stepBack(nav: Nav): Nav {
  const { place, trail } = nav;
  if (place.screen === "section" && articleOf(place) !== null) {
    return { ...nav, place: { ...place, article: null } };
  }
  return trail.length === 0 && place.screen === "inicio" ? nav : goBack(nav);
}

/** Telas que mostram uma linha (cartão, reserva) ou um recurso que só existe numa das contas. */
const isBoundToBook = ({ screen }: Place) =>
  screen === "negocio" || screen === "invoices" || screen === "reserve";

/**
 * A conta ativa mudou (na escolha, no reparo ou pelo sync). O que é só da outra conta sai da tela
 * e do caminho de volta; as abas e os Ajustes existem nas duas e ficam.
 */
export function leaveBook(nav: Nav, book: Book): Nav {
  // O mês escolhido no Resumo também era da outra conta.
  const forget = (place: Place): Place =>
    place.screen === "dashboard" && place.month !== undefined ? { screen: "dashboard" } : place;
  const trail = nav.trail.filter((place) => !isBoundToBook(place)).map(forget);
  if (nav.place.screen === "negocio" && book !== "business") return { ...HOME, dir: "back" };
  if (nav.place.screen === "invoices" || nav.place.screen === "reserve") {
    return { place: { screen: "planejar" }, trail: [], dir: "back" };
  }
  const place = forget(nav.place);
  const same = place === nav.place && trail.length === nav.trail.length;
  return same && trail.every((visited, i) => visited === nav.trail[i])
    ? nav
    : { ...nav, place, trail };
}
