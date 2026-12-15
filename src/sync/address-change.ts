import type { HomeFinanceDb } from "../data/db";
import { type HubLink, readHubLink, writeHubAddress } from "../data/hub-link";
import { addressProblem, normalizeAddress } from "../features/sync/address";
import { type HubTransport, SyncError } from "./transport";

export interface AddressChangeDeps {
  db: HomeFinanceDb;
  transport: HubTransport;
}

/**
 * Aponta a ligação para um endereço novo sem parear de novo. Antes de gravar,
 * pergunta ao endereço novo, com a chave deste aparelho, quem ele é: só a mesma
 * epoch prova que é o mesmo banco. Outro hub com a mesma chave não existe (ela é
 * aleatória), mas um hub reinstalado no mesmo PC responderia 401, e um banco
 * apagado responderia outra epoch — e o cursor velho pularia linhas dele.
 * Qualquer falha não grava nada: a ligação antiga fica como estava.
 */
export async function changeHubAddress(deps: AddressChangeDeps, input: string): Promise<HubLink> {
  const address = normalizeAddress(input);
  if (address === null) {
    throw new SyncError("hub", addressProblem(input) ?? "Endereço do hub inválido.");
  }
  const link = await readHubLink(deps.db);
  if (link === null) throw new SyncError("hub", "Este aparelho não está pareado com um hub.");

  const me = await deps.transport.me(address, link.key);
  if (me.epoch !== link.epoch) {
    throw new SyncError(
      "other_hub",
      "Esse endereço responde, mas é outro hub (ou o banco do hub foi apagado). O endereço não foi trocado.",
    );
  }
  await writeHubAddress(deps.db, address);
  const saved = await readHubLink(deps.db);
  if (saved === null) throw new SyncError("hub", "O endereço novo não foi gravado.");
  return saved;
}
