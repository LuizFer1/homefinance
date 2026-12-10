import { ICON_SET, type IconKey } from "./icon-set";

/**
 * Nome em português de cada ícone, para o leitor de tela. A chave gravada ("dumbbell",
 * "paw-print") é inglês e interna: lê-la em voz alta não diz nada a quem não enxerga o desenho.
 * `Record<IconKey, …>` obriga cada chave nova do mapa a ganhar o nome aqui.
 */
export const ICON_LABELS: Record<IconKey, string> = {
  baby: "Bebê",
  banknote: "Dinheiro",
  book: "Livro",
  briefcase: "Maleta",
  bus: "Ônibus",
  calendar: "Calendário",
  car: "Carro",
  "chevron-down": "Seta para baixo",
  coffee: "Café",
  "credit-card": "Cartão de crédito",
  dog: "Cachorro",
  dumbbell: "Halter",
  film: "Cinema",
  fuel: "Combustível",
  gamepad: "Videogame",
  gift: "Presente",
  graduation: "Formatura",
  health: "Saúde",
  house: "Casa",
  landmark: "Banco",
  laptop: "Notebook",
  lifebuoy: "Boia",
  music: "Música",
  "paw-print": "Pata",
  "piggy-bank": "Cofrinho",
  pill: "Remédio",
  plane: "Avião",
  "plane-tilt": "Avião inclinado",
  receipt: "Recibo",
  scissors: "Tesoura",
  shirt: "Camiseta",
  "shopping-bag": "Sacola",
  "shopping-cart": "Carrinho de compras",
  smartphone: "Celular",
  store: "Loja",
  tag: "Etiqueta",
  utensils: "Talheres",
  wallet: "Carteira",
  wifi: "Wi-Fi",
  zap: "Raio",
};

/** Nome neutro de uma chave que esta versão não conhece (veio por sync de uma versão mais nova). */
export const FALLBACK_ICON_LABEL = "Ícone";

/** Nome em português da chave; chave sem rótulo cai em "Ícone" em vez de quebrar. */
export function iconLabel(key: string): string {
  return Object.hasOwn(ICON_SET, key) ? ICON_LABELS[key as IconKey] : FALLBACK_ICON_LABEL;
}
