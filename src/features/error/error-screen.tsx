import { useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import { describeError } from "../session/session";
import { Button } from "../ui/button";
import { humanError } from "../ui/human-error";

/** Um stack longo estoura o bloco e a mensagem de e-mail de quem o copia. */
const MAX_DETAILS = 4000;

/** Erro de exportação que não reconhecemos: a mensagem crua é inglês técnico, não vai para a tela. */
const EXPORT_FALLBACK = "Tente de novo; se continuar, veja os detalhes do erro.";

/**
 * Texto técnico do erro, para a pessoa copiar e mandar. Chrome já põe
 * "Nome: mensagem" na primeira linha do stack; Safari e Firefox não, então a
 * mensagem é prefixada quando falta.
 */
export function errorDetails(error: unknown): string {
  let text: string;
  if (error instanceof Error) {
    const head = `${error.name}: ${error.message}`;
    text = error.stack
      ? error.stack.includes(error.message)
        ? error.stack
        : `${head}\n${error.stack}`
      : head;
  } else {
    text = describeError(error);
  }
  return text.length > MAX_DETAILS ? `${text.slice(0, MAX_DETAILS)}…` : text;
}

export interface ErrorScreenProps {
  /** `screen` fica dentro do `<main>` do app (abas visíveis); `root` ocupa a página. */
  variant: "screen" | "root";
  error: unknown;
  /**
   * Ausente na raiz: remontar o App inteiro rodaria o boot de novo, possivelmente em
   * paralelo com um boot ainda em andamento (duas `session.init`, dois syncs). Lá a
   * saída é recarregar a página.
   */
  onRetry?: () => void;
  onReload: () => void;
  /**
   * O mesmo `onExport` do app: lê do Dexie, não do estado em memória. Por isso
   * funciona mesmo quando a árvore que desenhava os dados é a que quebrou.
   */
  onExport: () => Promise<void>;
  /** Dentro de uma página que segue de pé e já tem o próprio `h1` (um segmento de Planejar). */
  nested?: boolean;
}

type ExportState = { status: "idle" | "busy" | "done" } | { status: "failed"; message: string };

/**
 * O que a pessoa vê quando uma tela não pôde ser desenhada. Não promete conserto:
 * diz que os dados estão guardados e dá três saídas, da mais leve à mais drástica.
 */
export function ErrorScreen({
  variant,
  error,
  onRetry,
  onReload,
  onExport,
  nested = false,
}: ErrorScreenProps) {
  const Title = nested ? "h2" : "h1";
  const [exporting, setExporting] = useState<ExportState>({ status: "idle" });
  const root = variant === "root";

  async function exportData() {
    if (exporting.status === "busy") return;
    setExporting({ status: "busy" });
    try {
      await onExport();
      setExporting({ status: "done" });
    } catch (cause) {
      setExporting({
        status: "failed",
        message: `Não foi possível gerar o arquivo. ${humanError(cause, EXPORT_FALLBACK)}`,
      });
    }
  }

  const body = (
    <>
      <span
        aria-hidden="true"
        class="grid size-[72px] place-items-center rounded-full bg-danger/16 text-danger"
      >
        <Icon name="warning-circle" size={32} />
      </span>

      <Title class="mt-5 text-[28px] leading-[1.15] font-bold tracking-[-0.02em]">
        {root ? "Algo deu errado" : "Não deu para mostrar esta tela"}
      </Title>
      <p role="alert" class="mt-2.5 text-[15px] text-muted">
        Seus dados continuam guardados neste aparelho.{" "}
        <b class="font-semibold text-fg">Nada foi apagado.</b>{" "}
        {root
          ? "Recarregue o app. Se continuar, exporte uma cópia dos dados antes de qualquer outra coisa."
          : `Você pode ${nested ? "abrir outra parte aqui em cima" : "trocar de aba na barra de baixo"}, tentar de novo ou exportar uma cópia dos dados.`}
      </p>

      <details class="mt-5 rounded-2xl bg-surface px-4 shadow-[var(--hf-card-ring)]">
        {/* O padding fica no summary: no <details> ele não abre o bloco (alvo de toque de 20 px). */}
        <summary class="block cursor-pointer py-3.5 text-sm font-semibold">
          Detalhes do erro
        </summary>
        <pre
          class="mb-3.5 max-h-60 overflow-auto font-mono text-[13px] leading-normal
            break-words whitespace-pre-wrap text-muted select-all"
        >
          {errorDetails(error)}
        </pre>
      </details>

      <div class="mt-6 flex flex-col gap-3">
        {onRetry !== undefined && (
          <div class="flex flex-col gap-1.5">
            <Button icon="arrow-clockwise" iconSide="left" onClick={onRetry} class="w-full">
              Tentar de novo
            </Button>
            <p class="px-1 text-center text-[13px] text-muted">
              Desenha esta tela outra vez, sem fechar o app.
            </p>
          </div>
        )}
        <div class="flex flex-col gap-1.5">
          <Button
            variant={onRetry === undefined ? "primary" : "secondary"}
            icon={onRetry === undefined ? "arrow-clockwise" : undefined}
            iconSide="left"
            onClick={onReload}
            class="w-full"
          >
            Recarregar
          </Button>
          <p class="px-1 text-center text-[13px] text-muted">
            Abre o app do zero, como se você o tivesse fechado e aberto de novo.
          </p>
        </div>
        <Button
          variant="outline"
          icon="download-simple"
          iconSide="left"
          disabled={exporting.status === "busy"}
          onClick={() => void exportData()}
          class="w-full"
        >
          {exporting.status === "busy" ? "Gerando arquivo…" : "Exportar uma cópia"}
        </Button>
      </div>

      {exporting.status === "done" && (
        <p role="status" class="mt-3 text-sm text-muted">
          Arquivo gerado. Ele traz todos os seus valores em texto puro: guarde onde só você acessa.
        </p>
      )}
      {exporting.status === "failed" && (
        <p role="alert" class="mt-3 text-sm text-danger-fg">
          {exporting.message}
        </p>
      )}
    </>
  );

  if (root) {
    return (
      <main
        class="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-bg px-6
          pt-[max(5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]
          text-fg"
      >
        {body}
      </main>
    );
  }
  // Dentro do `<main>` do app: o fundo e a margem já vêm de lá.
  return <section class="pt-10 text-fg">{body}</section>;
}
