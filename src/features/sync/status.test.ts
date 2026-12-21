import { describe, expect, it } from "vitest";
import type { HubLink } from "../../data/hub-link";
import { describeFailure, describeHubStatus, staleSyncDay } from "./status";

const LINK: HubLink = {
  address: "192.168.0.5:7777",
  name: "HubFinance",
  key: "k",
  epoch: "E",
  deviceName: "Pixel",
  cursor: 0,
  tables: "",
  lastSyncAt: null,
  revoked: false,
};

function syncError(kind: string, message = "do hub") {
  return Object.assign(new Error(message), { name: "SyncError", kind });
}

describe("describeFailure", () => {
  it("traduz os kinds do SyncError sem importar a classe", () => {
    expect(describeFailure(syncError("unreachable"))).toMatchObject({
      kind: "unreachable",
      message: expect.stringContaining("certificado"),
    });
    expect(describeFailure(syncError("unauthorized"))).toMatchObject({
      kind: "unauthorized",
      message: expect.stringContaining("Pareie"),
    });
    expect(describeFailure(syncError("invalid_token"))).toMatchObject({ kind: "invalid_token" });
    expect(describeFailure(syncError("hub", "Mais de 1000 linhas num envio."))).toEqual({
      kind: "hub",
      message: "Mais de 1000 linhas num envio.",
    });
  });

  it("módulo não baixado × versão velha", () => {
    const offline = Object.assign(new Error("x"), {
      name: "SyncModuleUnavailableError",
      offline: true,
    });
    const stale = Object.assign(new Error("x"), {
      name: "SyncModuleUnavailableError",
      offline: false,
    });
    expect(describeFailure(offline).message).toContain("internet");
    // Online pode ser só a LAN, sem internet: as duas causas cabem.
    expect(describeFailure(stale).message).toContain("Atualize");
    expect(describeFailure(stale).message).toContain("internet");
  });

  it("qualquer outra coisa vira unknown com a mensagem", () => {
    expect(describeFailure(new Error("quota"))).toEqual({ kind: "unknown", message: "quota" });
  });
});

describe("describeHubStatus", () => {
  const base = {
    link: LINK,
    status: "idle" as const,
    revoked: false,
    lastError: null,
    lastSyncAt: null,
  };

  it("cobre os seis estados da spec", () => {
    expect(describeHubStatus({ ...base, link: null })).toContain("nunca um servidor");
    expect(describeHubStatus({ ...base, status: "syncing" })).toBe("Sincronizando…");
    expect(describeHubStatus({ ...base, revoked: true })).toContain("Desconectado");
    expect(describeHubStatus({ ...base, lastError: { kind: "timeout", message: "x" } })).toBe(
      "Hub fora de alcance na última tentativa.",
    );
    expect(
      describeHubStatus({ ...base, lastError: { kind: "hub", message: "Erro interno do hub." } }),
    ).toBe("Erro interno do hub.");
    expect(describeHubStatus({ ...base, lastSyncAt: "2026-10-01T18:42:00.000Z" })).toMatch(
      /^Sincronizado /,
    );
    expect(describeHubStatus(base)).toBe("Pareado. Ainda não sincronizou.");
  });

  // Datas locais (não UTC) para o teste valer em qualquer fuso do CI.
  const NOW = new Date(2026, 11, 9, 15, 0);
  const at = (y: number, m: number, d: number, h: number, min: number) =>
    new Date(y, m - 1, d, h, min).toISOString();

  it("diz hoje, ontem ou a data curta, sempre com a hora", () => {
    const status = (lastSyncAt: string) => describeHubStatus({ ...base, lastSyncAt, now: NOW });
    expect(status(at(2026, 12, 9, 12, 51))).toBe("Sincronizado hoje, 12:51");
    expect(status(at(2026, 12, 8, 23, 5))).toBe("Sincronizado ontem, 23:05");
    expect(status(at(2026, 12, 7, 9, 0))).toMatch(/^Sincronizado em 7 de dez\.?$/);
    expect(status(at(2025, 12, 31, 9, 0))).toBe("Sincronizado em 31/12/2025");
  });

  it("ontem vale a virada do mes e nunca soma a hoje", () => {
    const now = new Date(2027, 0, 1, 8, 0);
    expect(describeHubStatus({ ...base, lastSyncAt: at(2026, 12, 31, 20, 30), now })).toBe(
      "Sincronizado ontem, 20:30",
    );
    expect(describeHubStatus({ ...base, lastSyncAt: at(2026, 12, 30, 20, 30), now })).not.toContain(
      "ontem",
    );
  });

  it("data ilegivel cai no texto de pareado", () => {
    expect(describeHubStatus({ ...base, lastSyncAt: "lixo", now: NOW })).toBe(
      "Pareado. Ainda não sincronizou.",
    );
  });
});

describe("staleSyncDay", () => {
  const now = new Date(2026, 11, 21, 12, 0);
  const at = (day: number, hour = 9) => new Date(2026, 11, day, hour, 0).toISOString();

  it("só fala depois de 24 h, contadas da última sincronização", () => {
    expect(staleSyncDay(null, now)).toBeNull();
    expect(staleSyncDay(at(21), now)).toBeNull();
    expect(staleSyncDay(at(20, 13), now)).toBeNull();
    expect(staleSyncDay(at(20, 11), now)).toBe("20 dez");
    expect(staleSyncDay(at(18), now)).toBe("18 dez");
    expect(staleSyncDay("lixo", now)).toBeNull();
  });

  it("de outro ano leva o ano; com o hub revogado, nada", () => {
    expect(staleSyncDay(new Date(2025, 11, 31, 9).toISOString(), now)).toBe("31 dez 2025");
    expect(staleSyncDay(at(18), now, true)).toBeNull();
  });
});
