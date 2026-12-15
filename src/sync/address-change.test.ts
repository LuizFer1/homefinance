import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HomeFinanceDb } from "../data/db";
import { HUB_KEYS, readHubLink } from "../data/hub-link";
import { openTestDb } from "../data/test-db.fake";
import { changeHubAddress } from "./address-change";
import { createFakeHub, type FakeHub } from "./fake-hub.fake";
import { pairWithHub } from "./pairing";
import { createHubTransport, type HubTransport } from "./transport";

const ME = "01J9F3K2M7QX8YB4TVWZ0DCEHA";
const OLD = "192.168.0.5:7777";
const NEW = "192.168.0.6:7777";

let db: HomeFinanceDb;
let hub: FakeHub;
let transport: HubTransport;

beforeEach(async () => {
  db = openTestDb();
  hub = createFakeHub();
  transport = createHubTransport({ fetch: hub.fetch });
  await pairWithHub(
    { db, transport, deviceId: ME, userId: null },
    { address: OLD, token: hub.issueToken(), deviceName: "Pixel" },
  );
  await db.meta.put({ key: HUB_KEYS.cursor, value: "7" });
});

afterEach(async () => {
  await db.delete();
});

describe("changeHubAddress", () => {
  it("mesma epoch: grava só o endereço, sem aparelho novo no hub", async () => {
    const before = await readHubLink(db);

    const link = await changeHubAddress({ db, transport }, "192.168.0.6");

    expect(link).toEqual({ ...before, address: NEW });
    const call = hub.calls.at(-1);
    expect(call).toMatchObject({ method: "GET", path: "/v1/me", auth: `Bearer ${before?.key}` });
    expect(hub.devices()).toHaveLength(1);
  });

  it("epoch diferente: recusa como outro hub e a ligação antiga fica", async () => {
    hub.recreate(true);
    const before = await readHubLink(db);

    await expect(changeHubAddress({ db, transport }, NEW)).rejects.toMatchObject({
      name: "SyncError",
      kind: "other_hub",
    });
    expect(await readHubLink(db)).toEqual(before);
  });

  it("rede fora: não grava nada", async () => {
    const before = await readHubLink(db);
    hub.failNext("network");

    await expect(changeHubAddress({ db, transport }, NEW)).rejects.toMatchObject({
      kind: "unreachable",
    });
    expect(await readHubLink(db)).toEqual(before);
  });

  it("endereço fora da rede de casa é recusado antes de qualquer requisição", async () => {
    const calls = hub.calls.length;
    await expect(changeHubAddress({ db, transport }, "evil.example:443")).rejects.toMatchObject({
      kind: "hub",
    });
    expect(hub.calls).toHaveLength(calls);
    expect((await readHubLink(db))?.address).toBe(OLD);
  });
});
