/**
 * Texto de erro para gente: o que a tela mostra no lugar da exceção crua.
 *
 * Fica sem importar Dexie nem pdf.js de propósito: o erro chega por `name` e por trechos da
 * mensagem (o worker do pdf.js serializa só `name`/`code`, e `session.error` já é uma string),
 * e importar as duas bibliotecas aqui as traria para o shell do app. O texto cru nunca some,
 * ele só vai para dentro de "Detalhes do erro" (ver `stripUrls`).
 */

interface Known {
  /** Casa por `name` ou por trecho da mensagem, sem diferenciar maiúsculas. */
  test?: RegExp;
  /**
   * Casa só o `name` da exceção, inteiro. Para os nomes genéricos (`InvalidStateError` é, no
   * IndexedDB, banco fechando ou transação inativa, não bloqueio), por isso o nome não pode
   * casar por trecho dentro da mensagem.
   */
  name?: RegExp;
  /** Casa só trechos específicos da mensagem, sem palavras soltas como "network" ou "denied". */
  message?: RegExp;
  text: string;
}

// A ordem importa: o primeiro que casar vence. Os específicos vêm antes dos de bloqueio.
const KNOWN: readonly Known[] = [
  {
    test: /MissingAPIError|IndexedDB API missing/i,
    text: "Este navegador não liberou o armazenamento do app. Isso acontece em aba privada ou quando o armazenamento do site está bloqueado. Abra o app numa aba normal e libere o armazenamento do site.",
  },
  {
    test: /QuotaExceededError|quota/i,
    text: "Não há espaço livre neste aparelho para guardar os dados. Libere um pouco de espaço e tente de novo.",
  },
  {
    test: /InvalidPDFException|Invalid PDF/i,
    text: "Este arquivo não parece ser um PDF válido. Baixe a fatura de novo no app do banco.",
  },
  {
    test: /PasswordException|PdfPasswordError|No password given|Incorrect Password/i,
    text: "Este PDF tem senha. Informe a senha para ler o arquivo.",
  },
  {
    name: /^(SecurityError|NotAllowedError)$/,
    message: /operation is insecure|did not allow mutations|permission denied|access is denied/i,
    text: "O navegador bloqueou o acesso ao armazenamento do app. Confira se o site pode guardar dados (e se não é uma aba privada) e tente de novo.",
  },
  {
    name: /^NetworkError$/,
    message: /Failed to fetch|Load failed|NetworkError|network request failed/i,
    text: "Não foi possível conectar. Confira a conexão com a internet e tente de novo.",
  },
];

const DEFAULT_TEXT = "Algo deu errado. Tente de novo; se continuar, veja os detalhes do erro.";

/**
 * `name` e `message` de qualquer coisa lançada. Texto puro (como `session.error`, que já perdeu
 * o nome) entra como mensagem.
 */
function partsOf(cause: unknown): { name: string; message: string } {
  if (cause instanceof Error) return { name: cause.name, message: cause.message };
  if (typeof cause === "object" && cause !== null) {
    const { name, message } = cause as { name?: unknown; message?: unknown };
    return {
      name: typeof name === "string" ? name : "",
      message: typeof message === "string" ? message : "",
    };
  }
  return { name: "", message: String(cause) };
}

/** O texto em português para um erro conhecido, ou `null` para os que não reconhecemos. */
export function knownError(cause: unknown): string | null {
  const { name, message } = partsOf(cause);
  const all = `${name} ${message}`;
  const match = KNOWN.find(
    (entry) =>
      entry.test?.test(all) === true ||
      entry.name?.test(name) === true ||
      entry.message?.test(message) === true,
  );
  return match?.text ?? null;
}

/**
 * Texto para a tela. Erro desconhecido cai em `fallback` (quando o chamador sabe mais do
 * contexto, como "Não foi possível ler o PDF") ou no texto padrão. Nunca devolve a mensagem crua.
 */
export function humanError(cause: unknown, fallback: string = DEFAULT_TEXT): string {
  return knownError(cause) ?? fallback;
}

/**
 * Tira endereços do texto cru: nem dentro dos detalhes a tela mostra link (a mensagem do
 * Dexie traz um encurtador, e o app não manda ninguém para fora).
 */
export function stripUrls(text: string): string {
  return text.replace(/\bhttps?:\/\/\S+/gi, "[endereço omitido]");
}
