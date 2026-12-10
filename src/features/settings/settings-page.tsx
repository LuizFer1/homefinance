import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { PrepareResult } from "../../data/import";
import type { ImportPlan } from "../../domain/export/import-data";
import type { AppState } from "../../domain/model/app-state";
import type { Book } from "../../domain/model/book";
import type { User } from "../../domain/model/user";
import { BookSwitchButton } from "../books/book-switch";
import { BrandMark } from "../brand/brand-mark";
import { colorName, cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { Avatar } from "../profile/avatar-view";
import { describeHubStatus } from "../sync/status";
import type { SyncStore } from "../sync/store";
import { ThemeToggle } from "../theme/theme-toggle";
import { Modal, SheetHeader } from "../ui/modal";
import { PageHeader } from "../ui/page-header";
import { SettingsTile } from "../ui/settings-tile";
import type { UpdateStore } from "../update/store";
import { UpdateSection } from "../update/update-section";
import { ExportSheet } from "./export-sheet";
import { ImportSheet } from "./import-sheet";
import { ResetSection } from "./reset-section";
import { formatBytes } from "./storage-usage";

export type SettingsSection =
  | "category"
  | "paymentMethod"
  | "budget"
  | "invoices"
  | "profile"
  | "hub"
  | "help";

export interface SettingsPageProps {
  categoryCount: number;
  paymentMethodCount: number;
  /** Cartões de crédito completos (os que têm fatura). */
  cardCount?: number;
  /** Metas mensais por categoria definidas. */
  budgetCount: number;
  /** Perfil local, ou null enquanto ele não existe. */
  profile: User | null;
  update: UpdateStore;
  onOpen: (section: SettingsSection) => void;
  onReset: () => Promise<void>;
  /** Estado para a prévia da exportação (contagens). */
  state: AppState;
  /** Data de hoje em 'YYYY-MM-DD'; nome do arquivo exportado. */
  today: string;
  /** Lê o banco e baixa o arquivo JSON; rejeita se falhar. */
  onExport: () => Promise<void>;
  onImportPrepare: (file: File) => Promise<PrepareResult>;
  onImportApply: (plan: ImportPlan) => Promise<void>;
  sync: SyncStore;
  /** Nome do aparelho: o do pareamento, ou o palpite pelo user agent. Só leitura. */
  deviceName?: string;
  /** Lançamentos vivos de todas as contas. */
  transactionCount?: number;
  /**
   * A conta atual, só quando existe conta comercial. Sem ela (`undefined`) Ajustes não
   * mostra a etiqueta nem fala em "contas": há uma só e a contagem é a da conta.
   */
  book?: Book;
  businessName?: string | null;
  businessIcon?: string | null;
  onSwitchBook?: () => void;
  /** Bytes usados pelo site, ou null quando o navegador não sabe. */
  estimate?: () => Promise<number | null>;
  /** Abre o ImportSheet de PDF (o mesmo do Início). */
  onImportPdf?: () => void;
}

/** Meia-noite local do 'YYYY-MM-DD' de hoje: o relógio da tela é o injetado, não o do aparelho. */
function dayOf(today: string): Date {
  const [year = 1970, month = 1, day = 1] = today.split("-").map(Number);
  return new Date(year, month - 1, day);
}

const ROW = "relative flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left";
const TAPPABLE = `hf-press ${ROW} hover:bg-fg/[0.04]`;
const TITLE = "block text-[15px] font-medium";
const SUB = "mt-0.5 block text-[13px] leading-snug text-muted";
const COUNT = "hf-num whitespace-nowrap text-sm text-muted";
/** Rótulo de grupo da prancha: 13/600, caixa alta, 0.06em, `muted`, recuado 4px. */
const LABEL_CLASS = "mx-1 text-[13px] font-semibold tracking-[0.06em] uppercase";

function Group({
  label,
  danger = false,
  children,
}: {
  label: string;
  /** Zona de risco: só o rótulo vai para `danger-fg`; o card é igual ao dos outros grupos. */
  danger?: boolean;
  children: ComponentChildren;
}) {
  return (
    <section aria-label={label} class="mt-6">
      <h2 class={`${LABEL_CLASS} ${danger ? "text-danger" : "text-muted"}`}>{label}</h2>
      <div
        class="mt-3 divide-y divide-divider overflow-hidden rounded-[20px] bg-surface
          shadow-[var(--hf-card-ring)]"
      >
        {children}
      </div>
    </section>
  );
}

function Chevron() {
  return <Icon name="caret-right" size={18} class="shrink-0 text-muted" />;
}

/**
 * Ajustes sem cara de tela de desenvolvedor: cada linha diz o que é e o que
 * faz, com a contagem e o chevron do que abre algo.
 *
 * A linha do hub existe antes de parear, e não escondida: comunica que sync
 * existe no projeto, é opcional e roda na máquina da pessoa — nunca num
 * servidor de terceiros. Pareada, mostra o estado e abre o painel, onde mora "Sincronizar agora".
 */
export function SettingsPage({
  categoryCount,
  paymentMethodCount,
  cardCount = 0,
  budgetCount,
  profile,
  update,
  onOpen,
  onReset,
  state,
  today,
  onExport,
  onImportPrepare,
  onImportApply,
  sync,
  deviceName,
  transactionCount = 0,
  book,
  businessName = null,
  businessIcon = null,
  onSwitchBook,
  estimate,
  onImportPdf,
}: SettingsPageProps) {
  const [usage, setUsage] = useState<number | null>(null);
  useEffect(() => {
    if (estimate === undefined) return;
    let alive = true;
    void estimate().then(
      (bytes) => alive && setUsage(bytes),
      () => alive && setUsage(null),
    );
    return () => {
      alive = false;
    };
  }, [estimate, transactionCount]);

  const [resetting, setResetting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const hubStatus = describeHubStatus({
    link: sync.link.value,
    status: sync.status.value,
    revoked: sync.revoked.value,
    lastError: sync.lastError.value,
    lastSyncAt: sync.lastSyncAt.value,
    now: dayOf(today),
  });

  return (
    <section aria-label="Configurações">
      <PageHeader title="Ajustes" action={<PrivacyToggle />} />

      {book !== undefined && (
        <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <BookSwitchButton
            book={book}
            onSwitch={onSwitchBook ?? (() => {})}
            businessName={businessName}
            icon={businessIcon}
          />
          <p class="min-w-0 flex-1 basis-40 text-[13px] leading-snug text-muted">
            Cadastros e limites são desta conta. A contagem de lançamentos é do aparelho.
          </p>
        </div>
      )}

      {profile !== null && (
        <button
          type="button"
          onClick={() => onOpen("profile")}
          class="hf-press mt-6 flex w-full items-center gap-3.5 rounded-[20px] bg-surface p-4 text-left
            shadow-[var(--hf-card-ring)] hover:bg-fg/[0.04]"
        >
          <Avatar name={profile.name} color={profile.color} avatar={profile.avatar} size={56} />
          <span class="min-w-0 flex-1">
            <span class="sr-only">Editar perfil: </span>
            <span class="block truncate text-lg font-bold">{profile.name}</span>
            {/*
              A bolinha já mostra a cor: o texto é o nome do aparelho, inteiro (quebra em vez
              de cortar). Sem nome de aparelho, o nome da cor é o único texto que sobra.
            */}
            <span class="mt-0.5 flex min-w-0 items-start gap-1.5 text-[13px] text-muted">
              <span
                aria-hidden="true"
                class="mt-1 size-3 shrink-0 rounded-full"
                style={{ backgroundColor: cssVarForToken(profile.color) }}
              />
              <span class="min-w-0 [overflow-wrap:anywhere]">
                {deviceName ? deviceName : colorName(profile.color)}
              </span>
            </span>
          </span>
          <Icon name="caret-right" size={18} class="shrink-0 text-accent" />
        </button>
      )}

      <section aria-label="Aparência" class="mt-6">
        <h2 class={`${LABEL_CLASS} text-muted`}>Aparência</h2>
        <div class="mt-3">
          <ThemeToggle />
        </div>
      </section>

      <Group label="Aplicativo">
        {/* A linha inteira abre o painel do hub; "Sincronizar agora" mora lá, não aqui. */}
        <button type="button" class={TAPPABLE} onClick={() => onOpen("hub")}>
          <SettingsTile icon="wifi-high" />
          <span class="min-w-0 flex-1">
            <span class={TITLE}>Sincronizar com o hub</span>
            <span role="status" class={SUB}>
              {hubStatus}
            </span>
          </span>
          <Chevron />
        </button>
        <button type="button" class={TAPPABLE} onClick={() => onOpen("help")}>
          <SettingsTile icon="question" />
          <span class="min-w-0 flex-1">
            <span class={TITLE}>Ajuda</span>
            <span class={SUB}>Perguntas e respostas, com busca. Funciona sem internet.</span>
          </span>
          <Chevron />
        </button>
        <UpdateSection update={update} />
      </Group>

      <Group label="Cadastros">
        <button type="button" class={TAPPABLE} onClick={() => onOpen("category")}>
          <SettingsTile icon="tag" />
          <span class="min-w-0 flex-1 text-[15px] font-medium">Categorias</span>
          <span class={COUNT}>{categoryCount}</span>
          <Chevron />
        </button>
        <button type="button" class={TAPPABLE} onClick={() => onOpen("paymentMethod")}>
          <SettingsTile icon="wallet" />
          <span class="min-w-0 flex-1 text-[15px] font-medium">Formas de pagamento</span>
          <span class={COUNT}>{paymentMethodCount}</span>
          <Chevron />
        </button>
        <button type="button" class={TAPPABLE} onClick={() => onOpen("budget")}>
          <SettingsTile icon="target" />
          <span class="min-w-0 flex-1">
            <span class={TITLE}>Orçamento por categoria</span>
            <span class={SUB}>
              {budgetCount} {budgetCount === 1 ? "limite" : "limites"} · valem todo mês
            </span>
          </span>
          <Chevron />
        </button>
        <button type="button" class={TAPPABLE} onClick={() => onOpen("invoices")}>
          <SettingsTile icon="receipt" />
          <span class="min-w-0 flex-1 text-[15px] font-medium">Faturas</span>
          <span class={COUNT}>
            {cardCount} {cardCount === 1 ? "cartão" : "cartões"}
          </span>
          <Chevron />
        </button>
      </Group>

      <Group label="Seus dados">
        {onImportPdf !== undefined && (
          <button type="button" class={TAPPABLE} onClick={onImportPdf}>
            <SettingsTile icon="file-text" />
            <span class="min-w-0 flex-1 text-[15px] font-medium">Importar PDF</span>
            <Chevron />
          </button>
        )}
        <button type="button" class={TAPPABLE} onClick={() => setExporting(true)}>
          <SettingsTile icon="download-simple" />
          <span class="min-w-0 flex-1">
            <span class={TITLE}>Exportar dados</span>
            <span class={SUB}>Baixa uma cópia dos seus dados em arquivo, sem internet.</span>
          </span>
          <Chevron />
        </button>
        <button type="button" class={TAPPABLE} onClick={() => setImporting(true)}>
          <SettingsTile icon="upload-simple" />
          <span class="min-w-0 flex-1">
            <span class={TITLE}>Restaurar backup</span>
            <span class={SUB}>Restaura um arquivo exportado, sem apagar o que já está aqui.</span>
          </span>
          <Chevron />
        </button>
        <div class={ROW}>
          <SettingsTile icon="device-mobile" />
          <span class="min-w-0 flex-1">
            <span class={TITLE}>Guardados neste aparelho</span>
            <span class={SUB}>
              {transactionCount.toLocaleString("pt-BR")}{" "}
              {transactionCount === 1 ? "lançamento" : "lançamentos"}
              {book !== undefined && " nas duas contas"}
              {usage !== null && ` · ${formatBytes(usage)}`} · sem nuvem
            </span>
          </span>
        </div>
      </Group>

      {/*
        Por último e visualmente separada: é a única ação sem desfazer do app, e
        ela não pode dividir peso com "Categorias". A confirmação mora num sheet
        próprio, a um toque a mais de distância.
      */}
      <Group label="Zona de risco" danger>
        <button type="button" class={TAPPABLE} onClick={() => setResetting(true)}>
          <SettingsTile icon="trash" danger />
          <span class="min-w-0 flex-1">
            <span class={`${TITLE} text-danger-fg`}>Apagar tudo deste aparelho</span>
            <span class={SUB}>Sem desfazer. Pede confirmação.</span>
          </span>
          <Chevron />
        </button>
      </Group>

      <div class="mt-3 flex flex-col items-center gap-2 pt-3 text-muted">
        <BrandMark size={40} />
        <p class="text-[15px] text-fg">
          <b class="font-bold">Home</b>Finance
        </p>
        <p class="text-xs">Seus dados ficam neste aparelho.</p>
      </div>

      <Modal open={exporting} title="Exportar dados" onClose={() => setExporting(false)}>
        {exporting && (
          <ExportSheet
            state={state}
            today={today}
            onExport={onExport}
            onClose={() => setExporting(false)}
          />
        )}
      </Modal>

      <Modal open={importing} title="Restaurar backup" onClose={() => setImporting(false)}>
        {importing && (
          <ImportSheet
            onPrepare={onImportPrepare}
            onApply={onImportApply}
            onClose={() => setImporting(false)}
          />
        )}
      </Modal>

      <Modal
        open={resetting}
        title="Apagar tudo deste aparelho"
        onClose={() => setResetting(false)}
      >
        {resetting && (
          <>
            <SheetHeader title="Apagar tudo deste aparelho" onClose={() => setResetting(false)} />
            <ResetSection onReset={onReset} onClose={() => setResetting(false)} />
          </>
        )}
      </Modal>
    </section>
  );
}
