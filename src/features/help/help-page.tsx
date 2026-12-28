import { type ComponentChildren, Fragment } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { normalizeDescription } from "../../domain/import/suggest-category";
import { Icon } from "../icons/icon";
import { guessDeviceName } from "../sync/device-name";
import { chipClass, RadioChip } from "../ui/chip";
import { PageHeader } from "../ui/page-header";
import {
  HELP_CHIPS,
  HELP_EMPTY_HINTS,
  HELP_SUGGESTIONS,
  HELP_TOPIC_LABELS_PT,
  HELP_TOPICS,
  type HelpPlatform,
  type HelpStep,
  type HelpTarget,
} from "./content";
import { helpLink, pendingHelp } from "./deep-link";
import { plainText, splitBold } from "./plain-text";
import {
  buildHelpEntries,
  type HelpEntry,
  readMinutes,
  relatedEntries,
  searchHelp,
} from "./search";

export interface HelpPageProps {
  onBack: () => void;
  /**
   * Leva o botão "Abrir …" do fim do artigo para a tela de que ele fala. Sem isto o botão não
   * aparece (a Ajuda continua sendo só leitura).
   */
  onOpenTarget?: (target: HelpTarget) => void;
  /** User agent para escolher Android ou iPhone nos artigos com variante. */
  userAgent?: string;
  /** Artigos; o padrão é o conteúdo real. Injetável para o teste usar uma entrada com variantes. */
  entries?: readonly HelpEntry[];
  /**
   * Artigo aberto. Com `onArticle`, quem manda é o pai: o app o guarda na navegação, para o voltar
   * do sistema sair do artigo e para a volta de um "Abrir …" reabri-lo.
   */
  article?: string | null;
  onArticle?: (id: string | null) => void;
  /** Linha(s) no fim da lista: a Atualização do app, passada por quem conhece o `UpdateStore`. */
  footer?: ComponentChildren;
}

/**
 * A consulta fala da versão do app? O rodapé não é artigo, então a busca no texto não o acharia.
 *
 * Vale a partir de quatro letras, porque a lista filtra a cada tecla ("atua", "vers"). Palavra
 * de outro assunto desliga: quem busca "atualizar fatura" quer o artigo, não a versão.
 */
function asksForVersion(query: string): boolean {
  const terms = normalizeDescription(query)
    .split(" ")
    .filter(
      (term) => term.length > 2 && !["APP", "NOVA", "NOVAS", "QUAL", "COMO", "QUE"].includes(term),
    );
  return (
    terms.length > 0 &&
    terms.every(
      (term) =>
        /^(ATUALIZ|VERSAO|VERSOES)/.test(term) ||
        (term.length > 3 && ["ATUALIZ", "VERSAO"].some((word) => word.startsWith(term))),
    )
  );
}

const CARD = "overflow-hidden rounded-[20px] bg-surface shadow-[var(--hf-card-ring)]";

/** Texto da Ajuda com o nome de botões e telas em negrito (`**assim**`). */
function RichText({ text }: { text: string }) {
  return (
    <>
      {splitBold(text).map((part, index) =>
        part.bold ? (
          <strong key={index} class="font-semibold">
            {part.text}
          </strong>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function ArticleRow({
  entry,
  onOpen,
  showTopic = false,
  compact = false,
}: {
  entry: HelpEntry;
  onOpen: () => void;
  showTopic?: boolean;
  /** Sem a linha de apoio (sugestões da busca vazia). */
  compact?: boolean;
}) {
  return (
    <li id={`ajuda-${entry.id}`}>
      <button
        type="button"
        onClick={onOpen}
        class="hf-press flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-fg/[0.04]"
      >
        <Icon name="book-open" size={18} class="shrink-0 text-muted" />
        <span class="min-w-0 flex-1">
          {showTopic && (
            <span class="mb-0.5 block text-xs font-medium tracking-[0.06em] text-muted uppercase">
              {HELP_TOPIC_LABELS_PT[entry.topic]}
            </span>
          )}
          <span class={`block text-[15px] leading-snug ${compact ? "font-normal" : "font-medium"}`}>
            {entry.question}
          </span>
          {!compact && entry.answer[0] !== undefined && (
            <span class="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted">
              {plainText(entry.answer[0])}
            </span>
          )}
        </span>
        <Icon name="caret-right" size={18} class="shrink-0 text-muted" />
      </button>
    </li>
  );
}

function Steps({ steps }: { steps: readonly HelpStep[] }) {
  return (
    <ol class="flex flex-col gap-[18px]">
      {steps.map((step, index) => (
        <li key={step.title} class="flex items-start gap-3.5">
          <span class="grid size-7 shrink-0 place-items-center rounded-full bg-accent-900 text-[13px] font-bold text-accent-200">
            {index + 1}
          </span>
          <div class="min-w-0">
            <div class="text-[15px] leading-snug font-semibold">
              <RichText text={step.title} />
            </div>
            {step.detail !== undefined && (
              <div class="mt-0.5 text-sm text-muted">
                <RichText text={step.detail} />
              </div>
            )}
            {step.code !== undefined && (
              <code class="mt-1 block text-sm break-all text-muted">{step.code}</code>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Article({
  entry,
  entries,
  platform,
  onPlatform,
  onBack,
  onOpen,
  onOpenTarget,
}: {
  entry: HelpEntry;
  entries: readonly HelpEntry[];
  platform: HelpPlatform;
  onPlatform: (platform: HelpPlatform) => void;
  onBack: () => void;
  onOpen: (id: string) => void;
  onOpenTarget?: (target: HelpTarget) => void;
}) {
  const [copied, setCopied] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Abrir o artigo troca a tela inteira: sem levar o foco ao título, quem usa
  // leitor de tela ou teclado ficaria num botão que sumiu.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  async function copyLink() {
    const url = `${location.origin}${location.pathname}${helpLink(entry.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Sem permissão de área de transferência: o link continua acessível
      // pela barra de endereço, então não há erro a mostrar.
      setCopied(false);
    }
  }

  const steps = entry.variants ? entry.variants[platform] : entry.steps;
  const related = relatedEntries(entries, entry, HELP_SUGGESTIONS);

  return (
    <article aria-label={entry.question}>
      <header class="flex items-center gap-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar para a Ajuda"
          class="hf-press -ml-2 grid size-11 shrink-0 place-items-center rounded-full text-fg"
        >
          <Icon name="caret-left" size={20} />
        </button>
        <div class="min-w-0 flex-1">
          <h1
            ref={titleRef}
            tabIndex={-1}
            class="text-xl leading-tight font-bold tracking-[-0.01em] text-balance outline-none"
          >
            {entry.question}
          </h1>
          <p class="mt-0.5 text-[13px] text-muted">
            {HELP_TOPIC_LABELS_PT[entry.topic]} · {readMinutes(entry)} min de leitura
          </p>
        </div>
      </header>

      <div class="mt-4 flex flex-col gap-[18px]">
        {entry.variants && (
          <fieldset class="flex gap-2">
            <legend class="sr-only">Plataforma</legend>
            <RadioChip
              name="ajuda-plataforma"
              value="android"
              checked={platform === "android"}
              onSelect={() => onPlatform("android")}
            >
              Android
            </RadioChip>
            <RadioChip
              name="ajuda-plataforma"
              value="iphone"
              checked={platform === "iphone"}
              onSelect={() => onPlatform("iphone")}
            >
              iPhone
            </RadioChip>
          </fieldset>
        )}
        {entry.answer.map((paragraph) => (
          <p key={paragraph} class="text-[15px] leading-[1.55] text-fg text-pretty">
            <RichText text={paragraph} />
          </p>
        ))}
        {steps !== undefined && steps.length > 0 && <Steps steps={steps} />}

        {entry.link !== undefined && onOpenTarget !== undefined && (
          <button
            type="button"
            onClick={() => entry.link && onOpenTarget(entry.link.target)}
            class="hf-press flex h-12 items-center justify-center gap-2 rounded-full bg-accent-900 px-5
              text-[15px] font-semibold text-accent-200 shadow-[inset_0_0_0_1.5px_var(--color-accent)]"
          >
            {entry.link.label}
            <Icon name="arrow-up-right" size={16} />
          </button>
        )}

        {related.length > 0 && (
          <section aria-label="Não resolveu? Veja também">
            <h2 class="px-1 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
              Não resolveu? Veja também
            </h2>
            <ul class={`mt-2.5 divide-y divide-divider ${CARD}`}>
              {related.map((other) => (
                <ArticleRow key={other.id} entry={other} compact onOpen={() => onOpen(other.id)} />
              ))}
            </ul>
          </section>
        )}

        <div aria-live="polite" class="self-start">
          <button
            type="button"
            onClick={() => void copyLink()}
            class="hf-press flex h-11 items-center gap-1.5 rounded-md pr-2 text-sm font-semibold text-accent-300"
          >
            <Icon name="arrow-up-right" size={14} />
            <span>{copied ? "Link copiado" : "Copiar link deste artigo"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * Ajuda embutida: artigos agrupados por tema, com chips de tópico e busca no
 * texto inteiro. O conteúdo é estático e vem no pacote do app, então abre sem
 * rede. Tocar numa pergunta (ou abrir `#ajuda=<id>`) mostra o artigo.
 *
 * É uma tela de leitura, não um formulário: a regra de formulários em etapas
 * (Modal, Progress, prévia) não se aplica. O único campo é a busca, que filtra
 * a lista na hora. Não há "este artigo ajudou?": a resposta ficava só no aparelho e não ia a
 * lugar nenhum, o que contrariava "nada daqui sai do aparelho"; no fim do artigo entra o "Não
 * resolveu? Veja também".
 */
export function HelpPage({
  onBack,
  onOpenTarget,
  userAgent,
  entries: injected,
  article = null,
  onArticle,
  footer,
}: HelpPageProps) {
  const entries = useMemo(() => injected ?? buildHelpEntries(), [injected]);
  const [query, setQuery] = useState("");
  const [ownId, setOwnId] = useState<string | null>(article);
  const openId = onArticle === undefined ? ownId : article;
  const setOpenId = onArticle ?? setOwnId;
  const [platform, setPlatform] = useState<HelpPlatform>(() => {
    const ua = userAgent ?? (typeof navigator === "undefined" ? "" : navigator.userAgent);
    const device = guessDeviceName(ua);
    return device === "iPhone" || device === "iPad" ? "iphone" : "android";
  });
  const searchRef = useRef<HTMLInputElement>(null);
  // Rolagem da lista e artigo de onde se saiu, para devolver a pessoa ao mesmo
  // ponto (e ao mesmo botão) ao voltar.
  // Reaberta já num artigo, a rolagem da lista se perdeu: vale a linha dele (`null`).
  const listScroll = useRef<number | null>(null);
  const cameFrom = useRef<string | null>(article);

  function openArticle(id: string) {
    // Só guarda a partir da lista: abrir um "Talvez ajude" de dentro de um
    // artigo sobrescreveria a posição da lista com a do artigo.
    if (openId === null) {
      listScroll.current = window.scrollY ?? 0;
      cameFrom.current = id;
    }
    setOpenId(id);
  }

  // Pedido de link: abre o artigo e zera o sinal. Sem zerar, voltar para a
  // Ajuda depois reabriria o mesmo artigo. Lido do sinal (e não de uma prop)
  // para valer também quando o link chega com a Ajuda já aberta.
  const requested = pendingHelp.value;
  useEffect(() => {
    if (requested === null) return;
    setQuery("");
    setOpenId(requested === "" ? null : requested);
    pendingHelp.value = null;
  }, [requested]);

  // Abrir um artigo troca a tela inteira: sem ir ao topo, ele abriria no meio
  // da rolagem da lista. Ao voltar, restaura a rolagem e devolve o foco à
  // linha que abriu o artigo. `scrollTo` falta em alguns ambientes de teste.
  const mounted = useRef(false);
  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    if (openId !== null) {
      // Reaberta num artigo, quem devolve a rolagem é o app.
      if (!first) window.scrollTo?.(0, 0);
      return;
    }
    const from = cameFrom.current;
    if (from === null) return;
    cameFrom.current = null;
    const top = listScroll.current;
    if (top !== null) window.scrollTo?.(0, top);
    document
      .querySelector<HTMLElement>(`#ajuda-${from} button`)
      ?.focus({ preventScroll: top !== null });
  }, [openId]);

  const open = openId === null ? undefined : entries.find((entry) => entry.id === openId);
  if (open !== undefined) {
    return (
      <Article
        key={open.id}
        entry={open}
        entries={entries}
        onOpenTarget={onOpenTarget}
        platform={platform}
        onPlatform={setPlatform}
        onBack={() => setOpenId(null)}
        onOpen={setOpenId}
      />
    );
  }

  const searching = query.trim() !== "";
  const results = searchHelp(entries, query);
  // Quem busca a versão vê o rodapé logo abaixo do campo; nos outros casos ele fecha a tela.
  const footerFirst = searching && footer !== undefined && asksForVersion(query);
  const footerCard = footer !== undefined && <div class={`mt-6 ${CARD}`}>{footer}</div>;
  const suggestions = HELP_SUGGESTIONS.map((id) => entries.find((entry) => entry.id === id)).filter(
    (entry): entry is HelpEntry => entry !== undefined,
  );

  function goToChip(chip: (typeof HELP_CHIPS)[number]) {
    const target = document.getElementById(`ajuda-topico-${chip.topic}`);
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    target?.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" });
    // O foco vai ao título da seção, não fica no chip.
    target?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }

  return (
    <section aria-label="Ajuda">
      <PageHeader
        title="Ajuda"
        subtitle="Funciona sem internet. Nada daqui sai do aparelho."
        onBack={onBack}
      />

      {/* Campo próprio e não `IconField`: a busca é uma pílula de `surface` com anel de card, e a
          classe do chamador não vence o raio e o fundo que o campo de formulário já define. */}
      <div
        class={`mt-4 flex min-h-[52px] items-center gap-2.5 rounded-full bg-surface shadow-[var(--hf-card-ring)]
          transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)] ${
            searching ? "pr-2 pl-4" : "px-4"
          }`}
      >
        <Icon name="magnifying-glass" size={20} class="shrink-0 text-muted" />
        <input
          ref={searchRef}
          type="search"
          enterkeyhint="search"
          aria-label="Buscar na ajuda"
          placeholder="Buscar na ajuda"
          autocomplete="off"
          class="min-w-0 flex-1 appearance-none bg-transparent py-3 text-base font-medium text-fg outline-none [&::-webkit-search-cancel-button]:appearance-none
            placeholder:text-muted focus-visible:outline-none"
          value={query}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        {searching && (
          <button
            type="button"
            aria-label="Limpar busca"
            onClick={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
            class="hf-press -mr-1 grid size-11 shrink-0 place-items-center text-fg"
          >
            <span class="grid size-8 place-items-center rounded-full bg-surface-2">
              <Icon name="x" size={16} />
            </span>
          </button>
        )}
      </div>

      {footerFirst && footerCard}

      {searching ? (
        <section aria-label="Resultados da busca" class="mt-4">
          <p role="status" class={results.length === 0 ? "sr-only" : "text-[13px] text-muted"}>
            {results.length === 0
              ? footerFirst
                ? "Nenhuma pergunta encontrada, mas a versão do app está logo acima."
                : "Nenhuma pergunta encontrada. Tente outra palavra."
              : results.length === 1
                ? "1 pergunta encontrada"
                : `${results.length} perguntas encontradas`}
          </p>
          {results.length === 0 && (
            <>
              {/* "Nada sobre atualização" embaixo da própria linha Atualização seria mentira. */}
              {!footerFirst && (
                <div class="flex flex-col items-center gap-2.5 px-5 py-8 text-center">
                  <span class="grid size-14 place-items-center rounded-full bg-surface-2 text-muted">
                    <Icon name="magnifying-glass" size={24} />
                  </span>
                  <h2 class="text-[17px] font-bold">Nada sobre “{query.trim()}”</h2>
                  <p class="text-sm text-muted">
                    Tente outras palavras, como “{HELP_EMPTY_HINTS[0]}” ou “{HELP_EMPTY_HINTS[1]}”.
                  </p>
                </div>
              )}
              {suggestions.length > 0 && (
                <section aria-label="Talvez ajude">
                  <h2 class="px-1 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
                    Talvez ajude
                  </h2>
                  <ul class={`mt-2.5 divide-y divide-divider ${CARD}`}>
                    {suggestions.map((entry) => (
                      <ArticleRow
                        key={entry.id}
                        entry={entry}
                        compact
                        onOpen={() => openArticle(entry.id)}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
          {results.length > 0 && (
            <ul class={`mt-2 divide-y divide-divider ${CARD}`}>
              {results.map((entry) => (
                <ArticleRow
                  key={entry.id}
                  entry={entry}
                  showTopic
                  onOpen={() => openArticle(entry.id)}
                />
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          {/* Um chip por seção, na ordem delas; a fileira rola de lado em vez de ocupar a tela. */}
          <nav
            aria-label="Tópicos"
            class="-mx-5 mt-3.5 flex gap-2 overflow-x-auto px-5 pt-0.5 pb-1 [scrollbar-width:none]"
          >
            {HELP_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => goToChip(chip)}
                class={`${chipClass(false)} whitespace-nowrap before:absolute before:inset-x-0
                  before:-inset-y-0.5 before:content-['']`}
              >
                {chip.label}
              </button>
            ))}
          </nav>
          {HELP_TOPICS.map((topic) => {
            const rows = entries.filter((entry) => entry.topic === topic);
            if (rows.length === 0) return null;
            const label = HELP_TOPIC_LABELS_PT[topic];
            return (
              <section
                key={topic}
                id={`ajuda-topico-${topic}`}
                aria-label={label}
                class="mt-6 scroll-mt-4"
              >
                <h2
                  tabIndex={-1}
                  class="px-1 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase outline-none"
                >
                  {label}
                </h2>
                <ul class={`mt-2.5 divide-y divide-divider ${CARD}`}>
                  {rows.map((entry) => (
                    <ArticleRow key={entry.id} entry={entry} onOpen={() => openArticle(entry.id)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}

      {!footerFirst && footerCard}
    </section>
  );
}
