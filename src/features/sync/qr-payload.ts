import { normalizeAddress, normalizeToken } from "./address";
import { type HubDeepLink, parseHubDeepLink } from "./deep-link";

/**
 * O que o QR do hub carrega, de um dos dois jeitos:
 *   - o guia da CA: `http(s)://<host>:<porta>/p/<TOKEN>`, com `?https=<porta>`
 *     quando o hub não usa a 7777;
 *   - o link do app: `...#hub=<ip>:7777&token=<TOKEN>`, ou sem `token` no QR
 *     de endereço novo (o mesmo hub num IP novo, ver `parseHubDeepLink`).
 * Tudo passa por `normalizeAddress` e `normalizeToken`: o QR é entrada de
 * terceiros, e o app manda para o endereço lido a chave e o financeiro todo.
 * Qualquer outro texto devolve null, e o leitor segue procurando.
 */
export function parseHubQr(text: string): HubDeepLink | null {
  const raw = text.trim();
  if (raw.startsWith("#hub=")) return parseHubDeepLink(raw);

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hash.startsWith("#hub=")) return parseHubDeepLink(url.hash);

  const match = /^\/p\/([^/]+)\/?$/.exec(url.pathname);
  if (match === null) return null;
  const token = normalizeToken(match[1] ?? "");
  if (token === null) return null;

  const https = url.searchParams.get("https");
  if (https !== null && !/^\d{1,5}$/.test(https)) return null;
  // Sem `?https` o hub está na porta padrão; o `normalizeAddress` põe a 7777.
  const address = normalizeAddress(https === null ? url.hostname : `${url.hostname}:${https}`);
  return address === null ? null : { address, token };
}
