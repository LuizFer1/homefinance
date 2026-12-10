import { BrandMark } from "../brand/brand-mark";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";
import { humanError, stripUrls } from "../ui/human-error";

/**
 * Telas de antes do app: abrir o banco e a falha ao abrir.
 *
 * Moram fora de `app.tsx` porque não dependem de nada da sessão além da
 * mensagem de erro, e o app não deve crescer com tela que ele quase nunca vê.
 */

/** Marca com o nome por extenso, como no cabeçalho do primeiro uso. */
function Wordmark({ size }: { size: number }) {
  return (
    <span style={{ fontSize: size }} class="tracking-[-0.015em] whitespace-nowrap">
      <b class="font-bold">Home</b>
      <span class="font-normal">Finance</span>
    </span>
  );
}

/** "Abrindo seus dados…": a barra é fixa, porque abrir o banco não tem percentual. */
export function LoadingScreen() {
  return (
    <main
      class="relative flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg px-10
        text-fg"
    >
      <BrandMark size={88} />
      <Wordmark size={26} />
      <div
        role="progressbar"
        aria-label="Abrindo seus dados"
        class="mt-2 h-1 w-40 overflow-hidden rounded-full bg-surface-2"
      >
        <div class="h-full w-[45%] rounded-full bg-accent" />
      </div>
      <p class="text-sm text-muted">Abrindo seus dados…</p>

      <p
        class="absolute inset-x-0 bottom-[max(3rem,env(safe-area-inset-bottom))] flex items-center
          justify-center gap-2 text-[13px] text-muted"
      >
        <Icon name="lock-simple" size={14} />
        Tudo fica neste aparelho
      </p>
    </main>
  );
}

export interface DatabaseErrorScreenProps {
  /** O que o navegador respondeu (`session.error`). */
  message: string | null;
  onRetry: () => void;
}

/** O que a pessoa pode fazer, pelo erro que o navegador deu; sem causa conhecida, o mais comum. */
function explain(message: string | null): string {
  return humanError(message, "Muitas vezes é falta de espaço: libere um pouco e tente de novo.");
}

/**
 * O banco do aparelho não abriu. Não promete conserto: diz que nada foi apagado
 * (o app nunca escreve antes de abrir) e oferece tentar de novo.
 */
export function DatabaseErrorScreen({ message, onRetry }: DatabaseErrorScreenProps) {
  return (
    <main
      class="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-bg px-6
        pt-[max(7.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]
        text-fg"
    >
      <span
        aria-hidden="true"
        class="grid size-[72px] place-items-center rounded-full bg-danger/16 text-danger"
      >
        <Icon name="database" size={32} />
      </span>

      <h1 class="mt-5 text-[28px] leading-[1.15] font-bold tracking-[-0.02em]">
        Não deu para abrir seus dados
      </h1>
      <p role="alert" class="mt-2.5 text-[15px] text-muted">
        O banco de dados deste celular não respondeu.{" "}
        <b class="font-semibold text-fg">Nada foi apagado.</b> {explain(message)}
      </p>

      {message !== null && message !== "" && (
        <details class="mt-5 rounded-2xl bg-surface px-4 shadow-[var(--hf-card-ring)]">
          <summary class="cursor-pointer py-3.5 text-sm font-semibold">Detalhes do erro</summary>
          <p class="pb-3.5 font-mono text-[13px] leading-normal break-words text-muted">
            {stripUrls(message)}
          </p>
        </details>
      )}

      <div class="mt-auto pt-8">
        <Button icon="arrow-clockwise" iconSide="left" onClick={onRetry} class="w-full">
          Tentar de novo
        </Button>
      </div>
    </main>
  );
}
