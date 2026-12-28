import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { cardDetail, listCreditCards } from "../../domain/cards/card";
import type { Ulid } from "../../domain/ids/ulid";
import { detectDocumentKind, entriesPeriod } from "../../domain/import/detect";
import { groupLines } from "../../domain/import/lines";
import { suggestLinks } from "../../domain/import/link";
import {
  type DocumentKind,
  detectReferenceMonth,
  type ParsedEntry,
  parseStatement,
  SKIP_REASON_LABEL,
  type SkippedLine,
} from "../../domain/import/parse";
import {
  classifyImport,
  type ImportContext,
  type ImportSlots,
  planImport,
  type ReviewedEntry,
} from "../../domain/import/plan";
import { buildCategoryIndex, suggestCategory } from "../../domain/import/suggest-category";
import type { AppState } from "../../domain/model/app-state";
import type { Book } from "../../domain/model/book";
import type { PaymentMethod, PaymentMethodDraft } from "../../domain/model/payment-method";
import { pendingEstimates } from "../../domain/projections/estimates";
import { dayMonth } from "../../domain/projections/periods";
import { listCategoriesFor, listPaymentMethods } from "../../domain/projections/selectors";
import { NewCardButton, QuickCardSheet } from "../cards/quick-card-sheet";
import { Icon } from "../icons/icon";
import { periodLabel } from "../recurrence/adjust-sheet";
import { describeError } from "../session/session";
import { DashedTile } from "../transactions/pick-parts";
import { Button } from "../ui/button";
import { RadioChip, StatusChip } from "../ui/chip";
import { FIELD_PAGE, HINT, LABEL } from "../ui/field";
import { humanError } from "../ui/human-error";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { brl, signedBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { IconTile } from "../ui/tile";
import { CompleteSheet, printedDate, printedRest } from "./complete-sheet";
import { FileCard, RecognizedAs } from "./file-card";
import { PdfPasswordError, PdfReaderUnavailableError, type ReadPdf } from "./read-pdf";
import type { ImportResult } from "./store";

export interface ImportSheetProps {
  state: AppState;
  /**
   * As tabelas inteiras (as duas contas), onde o lugar de id de cada linha é
   * procurado: o v1 pode ser de uma linha da outra conta, que `state` esconde.
   * Ausente vale `state`.
   */
  fullState?: AppState;
  /** Conta de destino da importação; ausente vale a pessoal. */
  book?: Book;
  /** 'YYYY-MM-DD', injetado como no resto do app. */
  today: string;
  readPdf: ReadPdf;
  /** Grava um cartão novo; presente, a escolha do cartão oferece "Novo cartão de crédito". */
  onCreateCard?: (draft: PaymentMethodDraft) => Promise<PaymentMethod>;
  onImport: (plan: ReturnType<typeof planImport>) => Promise<ImportResult>;
  /** Abre o Classificar restrito a estes lançamentos (os importados sem categoria). */
  onClassify?: (ids: Ulid[]) => void;
  onClose: () => void;
}

interface Row extends ReviewedEntry {
  /** Já está no banco (importada antes, ou apagada depois): não entra de novo. */
  existing: boolean;
  /**
   * "Talvez já importado": o lugar do id é de uma linha que não casa — esta
   * mesma editada depois, ou outra que a colisão do id engoliu. Desmarcada, mas
   * a pessoa pode marcar.
   */
  maybe: boolean;
}

type Step =
  | { step: "choose" }
  | { step: "reading" }
  | { step: "password"; file: Blob; wrong: boolean }
  | { step: "review" }
  | { step: "done"; result: ImportResult; summary: ImportSummary };

/**
 * As quatro contagens do resumo final, todas em linhas do arquivo: somam `rows + skipped`,
 * para a conta fechar à vista. `imported` não é `result.transactions`: uma parcela vira uma
 * série e várias transações, e uma estimativa confirmada nem vira transação nova.
 */
interface ImportSummary {
  imported: number;
  /** Linhas cujo id já estava no banco (reimportação, ou apagada depois). */
  existing: number;
  skipped: SkippedLine[];
  /** Linhas novas que a pessoa desmarcou na revisão: ficaram de fora de propósito. */
  deselected: number;
  /** Importadas agora sem categoria: o Classificar do resumo trabalha só nelas. */
  uncategorized: Ulid[];
  /**
   * Parcelamentos importados sem categoria. Não entram em `uncategorized`: o Classificar
   * trabalha com transações, e a série ainda não é uma (a categoria dela se muda na repetição).
   */
  uncategorizedSeries: number;
}

/** "1 importada" / "2 importadas": o rótulo do quadro concorda com o número. */
function agree(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** Filtro de exibição da revisão: não mexe na seleção nem no que é gravado. */
type Filter = "all" | "new" | "existing" | "unread";

/** Linha "Não entendi" que a pessoa completou: o texto original identifica qual foi. */
interface Filled {
  /** Posição da linha no PDF: duas linhas de texto igual não se confundem. */
  at: number;
  entry: ParsedEntry;
}

const FILTERS = [
  { value: "all", label: "Todas" },
  { value: "new", label: "Novas" },
  { value: "existing", label: "Já existiam" },
  { value: "unread", label: "Não entendi" },
] as const;

const DOC_OPTIONS = [
  { value: "card", label: "Fatura de cartão", icon: "credit-card" },
  { value: "account", label: "Extrato", icon: "bank" },
] as const;

/** As três fases do sheet, no `Progress`: o arquivo, a revisão linha a linha e o resumo. */
const IMPORT_STEPS = ["Arquivo", "Revisar", "Resumo"] as const;

/** Contagem do resumo: ícone, número 24/700 e rótulo, no tom do que ela diz. */
function SummaryCount({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: number;
  icon: string;
  tone: string;
}) {
  return (
    <div class="flex flex-col gap-1.5 rounded-2xl bg-surface-2 p-3 text-left">
      {/* O DOM mantém rótulo e valor nesta ordem (leitor de tela); a prancha os inverte. */}
      <dt class="order-3 text-xs leading-[1.3] text-muted">{label}</dt>
      <dd class={`order-2 flex flex-col gap-1.5 ${tone}`}>
        <Icon name={icon} size={18} class="order-1" />
        <span class="hf-num order-2 text-2xl font-bold">{value}</span>
      </dd>
    </div>
  );
}

function slotsOf(state: AppState): ImportSlots {
  return { transactions: state.transactions, recurrences: state.recurrences };
}

/** O pdf.js desce sob demanda, e o `import()` falha por dois motivos distintos. */
function readError(cause: unknown): string {
  if (cause instanceof PdfReaderUnavailableError) {
    return cause.offline
      ? "O leitor de PDF ainda não foi baixado. Conecte-se à internet uma vez e tente de novo."
      : "O app foi atualizado e esta tela ainda é da versão anterior. Toque em “Atualizar” no aviso do início, ou feche e abra o app.";
  }
  return humanError(
    cause,
    "Não foi possível ler este PDF. Tente de novo ou baixe a fatura outra vez.",
  );
}

/**
 * Importar fatura ou extrato: escolher o tipo e a forma de pagamento, ler o
 * PDF, revisar linha a linha e gravar.
 *
 * A revisão não é opcional. O parser é genérico e erra; é a revisão que
 * transforma "o que o parser achou" em "o que o usuário confirmou".
 */
export function ImportSheet({
  state,
  fullState = state,
  book,
  today,
  readPdf,
  onCreateCard,
  onImport,
  onClassify,
  onClose,
}: ImportSheetProps) {
  const methods = listPaymentMethods(state);
  // Cada cartão é um cadastro: completos primeiro, os por completar depois (ainda
  // servem para importar, mas a fatura deles não tem ciclo).
  const cards = listCreditCards(state);

  const [doc, setDoc] = useState<DocumentKind>("card");
  const [methodId, setMethodId] = useState<Ulid | null>(cards[0]?.id ?? null);
  const [phase, setPhase] = useState<Step>({ step: "choose" });
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [referenceMonth, setReferenceMonth] = useState(today.slice(0, 7));
  const [rows, setRows] = useState<Row[]>([]);
  const [skipped, setSkipped] = useState<SkippedLine[]>([]);
  const [saving, setSaving] = useState(false);
  // O sheet do cartão ocupa o lugar da escolha: o estado da importação fica intacto.
  const [creatingCard, setCreatingCard] = useState(false);
  // Nome do arquivo para o subtítulo da revisão; só existe quando o seletor entrega um File.
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Marca o topo do corpo do sheet: quem rola é o contêiner do Modal, e não esta árvore.
  const topMark = useRef<HTMLDivElement>(null);
  // Cada fase abre no topo. Sem isto, rolar a revisão até o fim e tocar em "Importar" abria o
  // resumo rolado até o rodapé, com título e contagem cortados pelo topo do sheet (#186).
  useEffect(() => {
    const body = topMark.current?.closest<HTMLElement>("[data-sheet-body]");
    if (body) body.scrollTop = 0;
  }, [phase.step]);
  const [pages, setPages] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  // Linhas completadas à mão: sobrevivem a "Mês da fatura" e a "Ler como", que refazem as linhas.
  const [filled, setFilled] = useState<Filled[]>([]);
  const [completing, setCompleting] = useState<SkippedLine | null>(null);
  // Linha da revisão em edição (índice em `rows`), ou nenhuma. Uma por vez.
  const [editing, setEditing] = useState<number | null>(null);

  const categoryIndex = useMemo(() => buildCategoryIndex(state), [state]);
  const estimates = pendingEstimates(state);
  const needsCard = doc === "card" && methodId === null;
  const detected = useMemo(() => detectDocumentKind(lines), [lines]);

  function buildRows(
    source: string[],
    month: string,
    kind: DocumentKind = doc,
    method: Ulid | null = methodId,
    done: readonly Filled[] = filled,
  ): { rows: Row[]; skipped: SkippedLine[] } {
    const parsed = parseStatement(source, kind, month);
    const dropped = parsed.skipped.filter((line) => !done.some((item) => item.at === line.at));
    // As completadas vão no fim: o ordinal de duas linhas iguais conta pela ordem, e
    // acrescentar no fim não muda a semente de nenhuma linha que o leitor já tinha.
    const entries = [...parsed.entries, ...done.map((item) => item.entry)];
    const ctx: ImportContext = { paymentMethodId: method, referenceMonth: month, book };
    // Pela semente e pelos campos, não só pelo id: uma linha que confirmou uma
    // estimativa não criou transação com o próprio id, e o id v1 pode ser de
    // outro fato (`classifyImport`).
    const targets = classifyImport(entries, ctx, slotsOf(fullState));
    const built = entries.map((entry, index) => {
      const status = targets[index]?.status ?? "new";
      const existing = status === "imported";
      const maybe = status === "maybe";
      return {
        ...entry,
        categoryId: suggestCategory(categoryIndex, entry.rawDescription, entry.kind),
        selected: entry.selected && status === "new",
        note: existing ? "Já importado" : maybe ? "Talvez já importado" : entry.note,
        existing,
        maybe,
        linkTo: null,
      };
    });
    const links = suggestLinks(
      state,
      built.map((row) => ({
        date: row.date,
        kind: row.kind,
        categoryId: row.categoryId,
        eligible: row.selected && !row.existing && row.installment === null,
      })),
    );
    return {
      rows: built.map((row, index) => ({ ...row, linkTo: links[index] ?? null })),
      skipped: dropped,
    };
  }

  function chooseDoc(next: DocumentKind) {
    setDoc(next);
    // Fatura exige cartão; no extrato, a forma é opcional e começa vazia.
    setMethodId(next === "card" ? (cards[0]?.id ?? null) : null);
  }

  async function read(file: Blob, password?: string) {
    if (file instanceof File) setFileName(file.name);
    setError(null);
    setPhase({ step: "reading" });
    try {
      const items = await readPdf(file, password);
      const found = groupLines(items);
      if (found.length === 0) {
        setError("Este PDF não tem texto — parece escaneado. Use o PDF baixado do banco.");
        setPhase({ step: "choose" });
        return;
      }
      const fallback = today.slice(0, 7);
      const month = doc === "card" ? detectReferenceMonth(found, fallback) : fallback;
      // Sem completadas: as do arquivo anterior não valem para este.
      const built = buildRows(found, month, doc, methodId, []);
      if (built.rows.length === 0) {
        setError(
          built.skipped.length === 0
            ? "Nenhum lançamento reconhecido neste PDF."
            : `Nenhum lançamento reconhecido neste PDF (${built.skipped.length} ${built.skipped.length === 1 ? "linha" : "linhas"} com data não puderam ser lidas).`,
        );
        setPhase({ step: "choose" });
        return;
      }
      setLines(found);
      setPages(items.reduce((max, item) => Math.max(max, item.page), 0));
      setFilled([]);
      setFilter("all");
      setReferenceMonth(month);
      setRows(built.rows);
      setSkipped(built.skipped);
      setPhase({ step: "review" });
    } catch (cause) {
      if (cause instanceof PdfPasswordError) {
        setPhase({ step: "password", file, wrong: cause.wrong });
        return;
      }
      setError(readError(cause));
      setPhase({ step: "choose" });
    }
  }

  function changeMonth(month: string) {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    setReferenceMonth(month);
    // O ano de cada linha e a âncora das parcelas dependem do mês: reparseia.
    const rebuilt = buildRows(lines, month);
    setRows(rebuilt.rows);
    setSkipped(rebuilt.skipped);
  }

  /** "Ler como <outro>": refaz as linhas com o outro tipo, sobre o mesmo texto do PDF. */
  function readAs(next: DocumentKind) {
    // Mais de um cartão: a fatura é de qual? Volta à escolha, com o tipo já marcado.
    if (next === "card" && cards.length > 1) {
      setDoc("card");
      setMethodId(null);
      setPhase({ step: "choose" });
      return;
    }
    const method = next === "card" ? (cards[0]?.id ?? null) : null;
    const month =
      next === "card" ? detectReferenceMonth(lines, today.slice(0, 7)) : today.slice(0, 7);
    setDoc(next);
    setMethodId(method);
    setReferenceMonth(month);
    const rebuilt = buildRows(lines, month, next, method);
    setRows(rebuilt.rows);
    setSkipped(rebuilt.skipped);
  }

  function complete(line: SkippedLine, entry: ParsedEntry) {
    const at = line.at ?? -1;
    const next = [...filled, { at, entry: { ...entry, at } }];
    setFilled(next);
    const rebuilt = buildRows(lines, referenceMonth, doc, methodId, next);
    // As escolhas já feitas na revisão (caixa e categoria) não se perdem: a completada
    // é sempre a última das refeitas, e entra no fim sem depender do tamanho da lista.
    const added = rebuilt.rows[rebuilt.rows.length - 1];
    setRows((current) => (added === undefined ? current : [...current, added]));
    setSkipped(rebuilt.skipped);
    setCompleting(null);
    setFilter("all");
  }

  function patch(index: number, changes: Partial<Row>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  }

  /** Uma estimativa só pode ser confirmada por uma linha: tira de quem a tinha. */
  function link(index: number, linkTo: Ulid | null) {
    setRows((current) =>
      current.map((row, i) => {
        if (i === index) return { ...row, linkTo };
        return linkTo !== null && row.linkTo === linkTo ? { ...row, linkTo: null } : row;
      }),
    );
  }

  async function confirm() {
    setSaving(true);
    setError(null);
    try {
      const plan = planImport(
        rows,
        { paymentMethodId: methodId, referenceMonth, book },
        slotsOf(fullState),
      );
      const result = await onImport(plan);
      const uncategorized = plan.transactions
        .filter((item) => item.draft.categoryId == null)
        .map((item) => item.id);
      setPhase({
        step: "done",
        result,
        // `existing` vem da revisão (o estado em memória já mudou com a gravação).
        summary: {
          imported: rows.filter((row) => row.selected && !row.existing).length,
          existing: rows.filter((row) => row.existing).length,
          skipped,
          deselected: rows.filter((row) => !row.selected && !row.existing).length,
          uncategorized,
          uncategorizedSeries: plan.series.filter((item) => item.draft.categoryId == null).length,
        },
      });
    } catch (cause) {
      setError(`Não foi possível gravar: ${describeError(cause)}`);
    } finally {
      setSaving(false);
    }
  }

  // O título é fixo nas três fases (como em todo sheet de etapas), sem o nome da etapa como
  // subtítulo: ele mora só no aria-label do `Progress` (#179, TRV-5). O que muda de uma fase para
  // outra é o `Progress`. `maxReachable` = a etapa atual: não dá para pular para a revisão sem
  // arquivo nem voltar de um resumo que já gravou.
  const header = (current: number) => (
    <>
      <div ref={topMark} aria-hidden="true" />
      <SheetHeader title="Importar fatura ou extrato" onClose={onClose} />
      <div class="mt-5">
        <Progress
          steps={IMPORT_STEPS}
          current={current}
          maxReachable={current}
          onGo={(index) => {
            // Da revisão, "Arquivo" faz o mesmo que o Voltar do rodapé. No resumo os dados já
            // foram gravados: as etapas anteriores são só histórico.
            if (phase.step === "review" && index === 0) setPhase({ step: "choose" });
          }}
        />
      </div>
    </>
  );

  const alert =
    error === null ? null : (
      <p role="alert" class="mt-4 rounded-2xl bg-danger/[0.12] px-3.5 py-3 text-sm text-danger-fg">
        {error}
      </p>
    );

  if (completing !== null) {
    return (
      <CompleteSheet
        line={completing}
        referenceMonth={referenceMonth}
        today={today}
        onDone={(entry) => complete(completing, entry)}
        onCancel={() => setCompleting(null)}
      />
    );
  }

  if (phase.step === "reading") {
    return (
      <div>
        {header(0)}
        <p class="py-10 text-center text-muted" role="status">
          Lendo o PDF...
        </p>
      </div>
    );
  }

  if (phase.step === "password") {
    const file = phase.file;
    return (
      <form
        class="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem("pdf-password");
          void read(file, input instanceof HTMLInputElement ? input.value : "");
        }}
      >
        {header(0)}
        <div>
          <label class={LABEL} for="pdf-password">
            Senha do PDF
          </label>
          <input id="pdf-password" type="password" class={`${FIELD_PAGE} mt-2`} />
          <p class={HINT}>
            {phase.wrong
              ? "Senha incorreta. Tente de novo."
              : "Muitos bancos protegem a fatura com parte do CPF. A senha não é guardada."}
          </p>
        </div>
        <SheetFooter>
          <Button variant="secondary" onClick={() => setPhase({ step: "choose" })}>
            Voltar
          </Button>
          <Button type="submit" icon="lock-simple" iconSide="left" class="flex-1">
            Abrir
          </Button>
        </SheetFooter>
      </form>
    );
  }

  if (phase.step === "done") {
    const { transactions, series, confirmed } = phase.result;
    const {
      imported,
      existing,
      skipped: unread,
      deselected,
      uncategorized,
      uncategorizedSeries,
    } = phase.summary;
    return (
      <div>
        {header(2)}
        <p class="mt-4 flex items-center gap-2.5 text-sm font-semibold" role="status">
          <Icon name="check" size={18} class="shrink-0 text-income-fg" />
          {transactions === 0 && confirmed === 0
            ? "Nada novo para importar"
            : transactions === 0
              ? `${confirmed} ${confirmed === 1 ? "estimativa confirmada" : "estimativas confirmadas"}`
              : `${transactions} ${transactions === 1 ? "lançamento importado" : "lançamentos importados"}`}
        </p>
        <div class="mt-4">
          {/* Já gravado: trocar o arquivo agora seria recomeçar, e o que entrou já entrou. */}
          <FileCard name={fileName} pages={pages} />
        </div>
        <div class="mt-4">
          {/* Já gravado: a discordância da detecção só importa antes de salvar. */}
          <RecognizedAs kind={doc} detected={null} period={entriesPeriod(rows)} />
        </div>
        {/* As linhas do arquivo, uma só vez cada: os quatro quadros somam o que a revisão listou. */}
        <p class={`${LABEL} mt-4`}>Linhas do arquivo</p>
        <dl class="mt-2 grid grid-cols-2 gap-2" aria-label="Resumo da importação">
          <SummaryCount
            label={agree(imported, "importada", "importadas")}
            value={imported}
            icon="check"
            tone="text-income-fg"
          />
          <SummaryCount
            label={agree(existing, "já existia, pulada", "já existiam, puladas")}
            value={existing}
            icon="repeat"
            tone="text-fg"
          />
          <SummaryCount
            label={agree(unread.length, "não interpretada", "não interpretadas")}
            value={unread.length}
            icon="warning"
            tone="text-warning-fg"
          />
          <SummaryCount
            label={agree(deselected, "desmarcada", "desmarcadas")}
            value={deselected}
            icon="circle-dashed"
            tone="text-muted"
          />
        </dl>
        {transactions > 0 && confirmed > 0 && (
          <p class={HINT}>
            {confirmed} {confirmed === 1 ? "estimativa confirmada" : "estimativas confirmadas"} com
            o valor do PDF.
          </p>
        )}
        {series > 0 && (
          <p class={HINT}>
            {series}{" "}
            {series === 1 ? "parcelamento virou repetição" : "parcelamentos viraram repetições"}: as
            próximas parcelas aparecem nos meses seguintes.
          </p>
        )}
        {uncategorizedSeries > 0 && (
          <p class={HINT}>
            {uncategorizedSeries}{" "}
            {uncategorizedSeries === 1
              ? "parcelamento também está sem categoria"
              : "parcelamentos também estão sem categoria"}
            : o Classificar não os alcança, ajuste na repetição.
          </p>
        )}
        {unread.length > 0 && (
          <p class="mt-4 flex items-start gap-2.5 rounded-2xl bg-warning/[0.12] px-3.5 py-3 text-sm">
            <Icon name="warning" size={18} class="mt-px shrink-0 text-warning-fg" />
            {unread.length === 1
              ? "1 linha não foi entendida e ficou de fora. Revise para completar."
              : `${unread.length} linhas não foram entendidas e ficaram de fora. Revise para completar.`}
          </p>
        )}
        {uncategorized.length > 0 && onClassify !== undefined && (
          <div class="mt-4 flex items-center gap-3 rounded-2xl bg-surface-2 p-3.5">
            <DashedTile />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold">
                {uncategorized.length}{" "}
                {uncategorized.length === 1
                  ? "lançamento ficou sem categoria"
                  : "lançamentos ficaram sem categoria"}
              </p>
              <p class="mt-0.5 text-[13px] leading-[1.3] text-muted">
                Ao escolher a categoria de um, dá para aplicá-la aos parecidos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onClassify(uncategorized)}
              class="hf-press inline-flex min-h-11 shrink-0 items-center px-1 text-sm font-semibold text-accent-300"
            >
              Classificar
            </button>
          </div>
        )}
        {unread.length > 0 && (
          <div class="mt-4">
            <p class={LABEL}>Linhas que o leitor não interpretou</p>
            <ul class="mt-2 divide-y divide-divider" aria-label="Linhas não interpretadas">
              {unread.map((line, index) => (
                <li key={`${index}-${line.text}`} class="py-2">
                  <p class="break-words text-[13px] text-fg">{line.text}</p>
                  <p class="text-xs text-muted">{SKIP_REASON_LABEL[line.reason]}</p>
                </li>
              ))}
            </ul>
            <p class={HINT}>
              Revise para completar. O texto fica só aqui, no aparelho: nada é enviado.
            </p>
          </div>
        )}
        <SheetFooter>
          {unread.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                // Refaz a classificação contra o banco já gravado: o que acabou de entrar é "já existe".
                const rebuilt = buildRows(lines, referenceMonth);
                setRows(rebuilt.rows);
                setSkipped(rebuilt.skipped);
                setFilter("unread");
                setPhase({ step: "review" });
              }}
            >
              Revisar linhas
            </Button>
          )}
          <Button class="flex-1" onClick={onClose}>
            Concluir
          </Button>
        </SheetFooter>
      </div>
    );
  }

  if (phase.step === "review") {
    const selected = rows.filter((row) => row.selected).length;
    // Reimportar o mesmo arquivo deixa tudo travado: sem este caminho a pessoa
    // nunca veria o resumo dizendo que tudo já existia.
    const onlyExisting = selected === 0 && rows.some((row) => row.existing);
    const counts: Record<Filter, number> = {
      all: rows.length + skipped.length,
      new: rows.filter((row) => !row.existing).length,
      existing: rows.filter((row) => row.existing).length,
      unread: skipped.length,
    };
    const visible = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) =>
        filter === "all" || filter === "unread"
          ? filter === "all"
          : filter === "new"
            ? !row.existing
            : row.existing,
      );
    const showUnread = filter === "all" || filter === "unread";
    // Linhas e "Não entendi" na ordem em que estão no PDF (`at`); sem posição, vão ao fim.
    const merged = [
      ...visible.map((item) => ({ kind: "row" as const, at: item.row.at ?? 1e9, ...item })),
      ...(showUnread ? skipped : []).map((line) => ({
        kind: "unread" as const,
        at: line.at ?? 1e9,
        line,
      })),
    ].sort((x, y) => x.at - y.at);
    const unreadItem = (line: SkippedLine) => {
      const date = printedDate(line.text, referenceMonth);
      return (
        <li
          key={`unread-${line.at}-${line.text}`}
          class="my-2 flex gap-3 rounded-2xl border-l-[3px] border-warning bg-warning/[0.12] py-3 pr-3 pl-3"
        >
          <input
            type="checkbox"
            aria-label={`Não entendi: ${line.text}`}
            checked={false}
            disabled
            class="mt-0.5 size-[22px] shrink-0 bg-transparent"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <div class="flex items-baseline justify-between gap-2">
              <span class="min-w-0 break-words text-sm font-semibold">
                {date === null ? "" : `${dayMonth(date)} · `}
                {date === null ? line.text : printedRest(line.text)}
              </span>
              <span class="shrink-0 text-[13px] text-muted">sem valor</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <StatusChip tone="warning">Não entendi</StatusChip>
              <button
                type="button"
                onClick={() => setCompleting(line)}
                class="hf-press inline-flex h-8 items-center rounded-full bg-surface-2 px-3.5 text-[13px] font-semibold"
              >
                Completar
              </button>
            </div>
          </div>
        </li>
      );
    };
    const readAsOther =
      detected !== null && detected !== doc && (detected === "account" || cards.length > 0);
    return (
      <div>
        {header(1)}
        <div class="mt-4">
          <RecognizedAs
            kind={doc}
            detected={detected}
            period={entriesPeriod(rows)}
            cardName={methods.find((method) => method.id === methodId)?.name ?? null}
            onReadAs={readAsOther ? readAs : undefined}
          />
        </div>
        <fieldset class="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pt-0.5 pb-1">
          <legend class="sr-only">Filtrar linhas</legend>
          {FILTERS.map((item) => (
            <RadioChip
              key={item.value}
              name="import-filter"
              value={item.value}
              checked={filter === item.value}
              onSelect={() => setFilter(item.value)}
            >
              {item.label} {counts[item.value]}
            </RadioChip>
          ))}
        </fieldset>
        {doc === "card" && (
          <div class="mt-4">
            <label class={LABEL} for="import-month">
              Mês da fatura (vencimento)
            </label>
            <input
              id="import-month"
              type="month"
              class={`${FIELD_PAGE} mt-2`}
              value={referenceMonth}
              onChange={(event) => changeMonth(event.currentTarget.value)}
            />
            <p class={HINT}>Define o ano das compras. Mudar refaz a leitura.</p>
          </div>
        )}

        <ul class="mt-2" aria-label="Lançamentos encontrados">
          {merged.map((item) => {
            if (item.kind === "unread") return unreadItem(item.line);
            const { row, index } = item;
            const categories = listCategoriesFor(state, row.kind);
            const linkable = estimates.filter((estimate) => estimate.kind === row.kind);
            const linked = linkable.find((estimate) => estimate.id === row.linkTo) ?? null;
            const minor = row.kind === "income" ? row.amountMinor : -row.amountMinor;
            // Vinculada, a linha herda a categoria da série e o ícone mostra essa, e não a que a
            // leitura do PDF adivinhou: com a adivinhada, "Posto Ipiranga" vinculado a uma conta de
            // luz seguia com o carro (#178).
            const shownCategoryId = linked !== null ? linked.categoryId : row.categoryId;
            const category = categories.find((item) => item.id === shownCategoryId) ?? null;
            return (
              <li
                key={`${index}-${row.rawDescription}`}
                class={`flex gap-3 border-b border-divider py-1.5 ${row.selected ? "" : "opacity-55"}`}
              >
                <input
                  type="checkbox"
                  aria-label={`Importar ${row.description}`}
                  checked={row.selected}
                  disabled={row.existing}
                  onChange={(event) => patch(index, { selected: event.currentTarget.checked })}
                  class="mt-1.5 size-[22px] shrink-0 accent-[var(--color-accent)]"
                />
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <div class="flex items-start justify-between gap-2">
                    {/*
                      A descrição se lê inteira (até duas linhas, em Inter) e o lápis diz que
                      dá para corrigir: tocar abre o campo. `editing` é o estado de edição da
                      linha, e não só da descrição: editar valor, data e tipo (#131) entra aqui.
                    */}
                    {editing === index && !row.existing ? (
                      <input
                        type="text"
                        aria-label="Descrição"
                        // biome-ignore lint/a11y/noAutofocus: o campo nasce do toque no lápis
                        autoFocus
                        value={row.description}
                        onInput={(event) =>
                          patch(index, { description: event.currentTarget.value })
                        }
                        onBlur={() => setEditing(null)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === "Escape") {
                            event.preventDefault();
                            setEditing(null);
                          }
                        }}
                        class="min-h-8 min-w-0 flex-1 rounded-lg border border-accent bg-transparent px-2
                          text-sm font-semibold text-fg outline-none"
                      />
                    ) : row.existing ? (
                      <span class="line-clamp-2 min-h-8 min-w-0 flex-1 break-words py-1 text-sm leading-[1.25] font-semibold">
                        {row.description}
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Editar descrição de ${row.description}`}
                        onClick={() => setEditing(index)}
                        class="hf-press flex min-h-8 min-w-0 flex-1 items-start gap-1.5 py-1 text-left"
                      >
                        <span class="line-clamp-2 min-w-0 break-words text-sm leading-[1.25] font-semibold">
                          {row.description}
                        </span>
                        <Icon name="pencil-simple" size={12} class="mt-[3px] shrink-0 text-muted" />
                      </button>
                    )}
                    <span
                      class={`hf-num shrink-0 py-1 text-sm font-semibold ${
                        row.kind === "income" ? "text-income-fg" : "text-fg"
                      }`}
                    >
                      {signedBRL(minor, "always")}
                    </span>
                  </div>
                  {/*
                    Linha de meta: data, selo(s) e categoria. Em 360px (286 de conteúdo) parcela e
                    estimativa vinculada quebravam a categoria para uma terceira linha e a linha
                    passava de 100px (#178): a parcela troca o "Nova" pelo próprio selo, e a vinculada
                    herda a categoria da série, então a categoria vira só o ícone e o selo encolhe
                    com reticências em vez de empurrá-la para baixo.
                  */}
                  <div
                    class={`flex items-center gap-x-1.5 gap-y-1 ${
                      row.linkTo != null ? "flex-nowrap" : "flex-wrap"
                    }`}
                  >
                    <span class="hf-num shrink-0 text-xs text-muted">{dayMonth(row.date)}</span>
                    {/*
                      Com estimativa candidata, o selo "Nova" é o próprio seletor (o texto é desenho
                      e o <select> transparente por cima recebe o toque): o seletor em linha própria
                      acrescentava uns 36px a cada linha e a revisão passava de 110px (#178). Sem
                      candidata ou sendo parcela, segue o selo de sempre. Só avulsa vincula (parcela vira repetição
                      própria); a sugestão já vem marcada quando há uma candidata só, e o seletor é o
                      caminho manual e o jeito de desfazer.
                    */}
                    {row.installment === null && !row.existing && linkable.length > 0 ? (
                      <span
                        class={`relative inline-flex h-[22px] max-w-full min-w-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                          linked !== null
                            ? "bg-accent-900 text-accent-200"
                            : "bg-income/[0.16] text-income-fg"
                        }`}
                      >
                        {linked !== null && <Icon name="check" size={12} class="shrink-0" />}
                        <span class="min-w-0 truncate">
                          {linked !== null
                            ? `confirma ${linked.description} · ${
                                // Sem o ano quando é o mesmo da linha: no selo de 360px era o
                                // que cortava ("Nov 20…"), e o mês já diz qual ocorrência é.
                                linked.occurredOn.slice(0, 4) === row.date.slice(0, 4)
                                  ? periodLabel(linked.occurredOn.slice(0, 7)).replace(
                                      / \d{4}$/,
                                      "",
                                    )
                                  : periodLabel(linked.occurredOn.slice(0, 7))
                              }`
                            : row.maybe
                              ? "Vincular estimativa"
                              : "Nova"}
                        </span>
                        <Icon name="caret-down" size={10} class="shrink-0" />
                        <select
                          aria-label={`Estimativa que ${row.description} confirma`}
                          value={row.linkTo ?? ""}
                          onChange={(event) => link(index, event.currentTarget.value || null)}
                          class="absolute inset-0 size-full cursor-pointer opacity-0"
                        >
                          <option value="">Lançamento novo</option>
                          {linkable.map((estimate) => (
                            <option key={estimate.id} value={estimate.id}>
                              Confirma {estimate.description} ·{" "}
                              {periodLabel(estimate.occurredOn.slice(0, 7))} · ~
                              {brl(estimate.amountMinor)}
                            </option>
                          ))}
                        </select>
                      </span>
                    ) : (
                      !row.existing &&
                      !row.maybe &&
                      row.installment === null && (
                        <span class="inline-flex h-[22px] items-center rounded-full bg-income/[0.16] px-2.5 text-xs font-semibold text-income-fg">
                          Nova
                        </span>
                      )
                    )}
                    {/* Antes da categoria: o selo é curto e a categoria, que é a larga, quebra por último.
                        Parcela é sempre nova (só linha nova vira série), então o selo toma o lugar do
                        "Nova" e o leitor de tela ainda ouve as duas coisas. */}
                    {row.installment !== null && (
                      <span class="inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full bg-accent-900 px-2.5 text-xs font-semibold text-accent-200">
                        <Icon name="repeat" size={12} />
                        {!row.existing && !row.maybe && <span class="sr-only">Nova, parcela </span>}
                        {row.installment.k}/{row.installment.n}
                      </span>
                    )}
                    <label
                      class={`relative inline-flex h-7 items-center rounded-full bg-surface-2 text-[13px]
                        font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                          row.linkTo != null
                            ? "w-7 shrink-0 justify-center"
                            : "max-w-[13rem] gap-1.5 pr-2.5 pl-1"
                        }`}
                    >
                      {category === null ? (
                        <DashedTile size={20} iconSize={12} />
                      ) : (
                        <IconTile
                          icon={category.icon}
                          color={category.color}
                          size={20}
                          iconSize={12}
                          shape="circle"
                        />
                      )}
                      <select
                        aria-label={`Categoria de ${row.description}`}
                        value={shownCategoryId ?? ""}
                        // Vinculada, a linha herda a categoria da série.
                        disabled={row.existing || row.linkTo != null}
                        onChange={(event) =>
                          patch(index, { categoryId: event.currentTarget.value || null })
                        }
                        class={
                          row.linkTo != null
                            ? "absolute inset-0 size-full appearance-none opacity-0"
                            : "min-w-0 appearance-none bg-transparent pr-5 text-[13px] font-semibold text-fg outline-none"
                        }
                      >
                        <option value="">Sem categoria</option>
                        {categories.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                      {row.linkTo == null && (
                        <Icon
                          name="caret-down"
                          size={14}
                          class="pointer-events-none absolute right-2.5 text-muted"
                        />
                      )}
                    </label>
                    {row.note !== null &&
                      (row.existing || row.maybe ? (
                        <span class="inline-flex h-[22px] items-center rounded-full bg-surface-2 px-2.5 text-xs font-semibold">
                          {row.note}
                        </span>
                      ) : (
                        <span class="text-xs text-muted">{row.note}</span>
                      ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {rows.some((row) => row.installment !== null && row.selected) && (
          <p class={HINT}>
            Parcelas viram uma repetição mensal: as já vencidas entram agora, as próximas nos meses
            seguintes, e a fatura do mês que vem não as duplica.
          </p>
        )}

        {alert}

        <SheetFooter>
          <FooterBack compact onClick={() => setPhase({ step: "choose" })} />
          <Button
            icon="check"
            iconSide="left"
            class="flex-1"
            disabled={(selected === 0 && !onlyExisting) || saving}
            onClick={() => void confirm()}
          >
            {saving ? "Importando..." : onlyExisting ? "Ver resumo" : `Importar ${selected}`}
          </Button>
        </SheetFooter>
      </div>
    );
  }

  const offered = doc === "card" ? cards : methods;
  const selectedCard = cards.find((card) => card.id === methodId) ?? null;
  if (creatingCard && onCreateCard !== undefined) {
    return (
      <QuickCardSheet
        existingNames={methods.map((method) => method.name)}
        onCreate={onCreateCard}
        onCreated={(card) => {
          setMethodId(card.id);
          setCreatingCard(false);
        }}
        onCancel={() => setCreatingCard(false)}
      />
    );
  }
  return (
    <div>
      {header(0)}
      <div class="mt-4 space-y-5">
        <Segmented
          name="import-doc"
          legend="Tipo de documento"
          variant="pill"
          options={DOC_OPTIONS}
          value={doc}
          onChange={chooseDoc}
        />

        <div>
          <p class={LABEL}>{doc === "card" ? "Cartão" : "Forma de pagamento (opcional)"}</p>
          {offered.length === 0 && doc === "card" ? (
            <p class={HINT}>
              Cadastre um cartão de crédito em Ajustes → Formas de pagamento para importar faturas.
            </p>
          ) : (
            <div class="mt-2 flex flex-wrap gap-2">
              {doc === "account" && (
                <RadioChip
                  name="import-method"
                  value=""
                  checked={methodId === null}
                  onSelect={() => setMethodId(null)}
                >
                  Nenhuma
                </RadioChip>
              )}
              {offered.map((method) => (
                <RadioChip
                  key={method.id}
                  name="import-method"
                  value={method.id}
                  checked={methodId === method.id}
                  onSelect={() => setMethodId(method.id)}
                  color={method.color}
                >
                  {method.name}
                </RadioChip>
              ))}
            </div>
          )}
          {doc === "card" && selectedCard !== null && cardDetail(selectedCard) !== null && (
            <p class={HINT}>{cardDetail(selectedCard)}</p>
          )}
          {doc === "card" && onCreateCard !== undefined && (
            <NewCardButton class="mt-3" onClick={() => setCreatingCard(true)} />
          )}
        </div>

        <div>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            aria-label="Escolher PDF"
            disabled={needsCard}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file !== undefined) void read(file);
            }}
            class="sr-only"
          />
          <p class={HINT}>
            Use o PDF baixado do app ou do site do banco. O arquivo é lido aqui no aparelho e não
            sai dele. Você revisa tudo antes de salvar.
          </p>
        </div>

        {alert}
      </div>

      {/* A ação que avança mora no rodapé, no mesmo lugar dos outros sheets de etapas. */}
      <SheetFooter>
        <Button key="cancelar" variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          key="escolher"
          icon="file-pdf"
          iconSide="left"
          class="flex-1"
          disabled={needsCard}
          onClick={() => fileInput.current?.click()}
        >
          Escolher PDF
        </Button>
      </SheetFooter>
    </div>
  );
}
