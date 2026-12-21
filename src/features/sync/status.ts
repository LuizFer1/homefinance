import type { HubLink } from "../../data/hub-link";
import type { SyncErrorKind } from "../../sync/transport";
import { describeError } from "../session/session";

export type SyncStatus = "idle" | "pairing" | "syncing";

export type SyncFailureKind = SyncErrorKind | "module" | "unknown";

export interface SyncFailure {
  kind: SyncFailureKind;
  message: string;
}

const MESSAGES: Partial<Record<SyncFailureKind, string>> = {
  unreachable:
    "Não foi possível falar com o hub. Confira se ele está aberto, se o celular está no mesmo Wi-Fi e se o certificado do hub foi instalado.",
  timeout: "O hub demorou demais para responder.",
  unauthorized: "Este aparelho foi removido do hub. Pareie de novo.",
  invalid_token: "Código inválido ou expirado. Gere outro no hub.",
  other_hub:
    "Esse endereço responde, mas é outro hub (ou o banco do hub foi apagado). O endereço não foi trocado.",
  protocol: "Resposta inesperada do hub. Atualize o app e o hub.",
};

/**
 * `SyncError` mora no chunk; importar a classe aqui traria o chunk inteiro
 * para o shell. O shell a reconhece pela forma.
 */
function isSyncError(cause: unknown): cause is Error & { kind: SyncErrorKind } {
  return (
    cause instanceof Error &&
    cause.name === "SyncError" &&
    typeof (cause as { kind?: unknown }).kind === "string"
  );
}

export function describeFailure(cause: unknown): SyncFailure {
  if (cause instanceof Error && cause.name === "SyncModuleUnavailableError") {
    const offline = (cause as { offline?: unknown }).offline === true;
    return {
      kind: "module",
      message: offline
        ? "O módulo de sincronização ainda não foi baixado. Conecte à internet uma vez e tente de novo."
        : // `onLine` também vale para Wi-Fi de casa sem internet: o chunk pode
          // ser de uma versão que o deploy apagou ou nunca ter sido baixado.
          "Não foi possível carregar o módulo de sincronização. Atualize o app ou, se este aparelho nunca sincronizou, conecte à internet uma vez para baixá-lo, e tente de novo.",
    };
  }
  if (isSyncError(cause))
    return { kind: cause.kind, message: MESSAGES[cause.kind] ?? cause.message };
  return { kind: "unknown", message: describeError(cause) };
}

const TIME = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const SHORT_DAY = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const NUMERIC_DAY = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Dia do calendário local, como número comparável (ano*10000 + mês*100 + dia). */
function localDayKey(date: Date): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

/**
 * Quando foi a última sincronização, sem o verbo: "hoje, 12:51", "ontem, 12:51" ou a data
 * curta ("7 dez." no ano corrente, "31/12/2025" nos outros; sem hora, para a linha de 360 px
 * não quebrar). O dia é o do relógio do aparelho (não o UTC do ISO): às 22h em Brasília o
 * UTC já virou o dia.
 */
export function lastSyncWhen(lastSyncAt: string, now: Date): string | null {
  const date = new Date(lastSyncAt);
  if (Number.isNaN(date.getTime())) return null;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const day = localDayKey(date);
  if (day === localDayKey(now)) return `hoje, ${TIME.format(date)}`;
  if (day === localDayKey(yesterday)) return `ontem, ${TIME.format(date)}`;
  return `em ${(date.getFullYear() === now.getFullYear() ? SHORT_DAY : NUMERIC_DAY).format(date)}`;
}

/** "Sincronizado hoje, 12:51": a segunda linha da linha do hub em Ajustes. */
export function describeLastSync(lastSyncAt: string, now: Date): string | null {
  const when = lastSyncWhen(lastSyncAt, now);
  return when === null ? null : `Sincronizado ${when}`;
}

export interface HubStatusInput {
  link: HubLink | null;
  status: SyncStatus;
  revoked: boolean;
  lastError: SyncFailure | null;
  lastSyncAt: string | null;
  /** Relógio injetado nos testes; sem ele vale o do aparelho. */
  now?: Date;
}

/** A segunda linha de "Sincronizar com o hub" nos Ajustes e na sub-tela. */
export function describeHubStatus(input: HubStatusInput): string {
  if (input.link === null) return "Um programa no seu computador — nunca um servidor de terceiros.";
  if (input.status === "syncing") return "Sincronizando…";
  if (input.status === "pairing") return "Pareando…";
  if (input.revoked) return "Desconectado do hub. Toque para parear de novo.";
  if (input.lastError !== null) {
    const { kind, message } = input.lastError;
    return kind === "unreachable" || kind === "timeout"
      ? "Hub fora de alcance na última tentativa."
      : message;
  }
  if (input.lastSyncAt !== null) {
    const text = describeLastSync(input.lastSyncAt, input.now ?? new Date());
    if (text !== null) return text;
  }
  return "Pareado. Ainda não sincronizou.";
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/**
 * A data da última sincronização, só quando ela ficou para trás: mais de 24 h desde
 * `lastSyncAt` (e não "outro dia do calendário", que às 0h05 acusaria a de 23h50). Fala deste
 * telefone com o hub, e não do outro celular: é tudo o que `lastSyncAt` sabe. Com o hub
 * revogado não diz nada: o pareamento acabou, e a data viraria um alarme sem saída.
 *
 * "18 dez", sem "de" e sem ponto, para caber na linha; de outro ano, "18 dez 2025".
 */
export function staleSyncDay(lastSyncAt: string | null, now: Date, revoked = false): string | null {
  if (lastSyncAt === null || revoked) return null;
  const date = new Date(lastSyncAt);
  if (Number.isNaN(date.getTime()) || now.getTime() - date.getTime() <= DAY_MS) return null;
  const day = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}
