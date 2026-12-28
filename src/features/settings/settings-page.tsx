import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { PrepareResult } from "../../data/import";
import type { ImportPlan } from "../../domain/export/import-data";
import type { AppState } from "../../domain/model/app-state";
import type { Book } from "../../domain/model/book";
import type { User } from "../../domain/model/user";
import { colorName, cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { Avatar } from "../profile/avatar-view";
import { describeHubStatus } from "../sync/status";
import type { SyncStore } from "../sync/store";
import { ThemeToggle } from "../theme/theme-toggle";
import { Modal, SheetHeader } from "../ui/modal";
import { PageHeader } from "../ui/page-header";
import { SettingsTile } from "../ui/settings-tile";
import type { UpdateStore } from "../update/store";
import { type DataAction, DataSheet } from "./data-sheet";
import { ExportSheet } from "./export-sheet";
import { ImportSheet } from "./import-sheet";
import { ResetSection } from "./reset-section";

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
  /** @deprecated Faturas mora em Planejar; ninguém lê. */
  cardCount?: number;
  /** @deprecated Orçamento mora em Planejar; ninguém lê. */
  budgetCount?: number;
  /** Perfil local, ou null enquanto ele não existe. */
  profile: User | null;
  /** @deprecated A linha Atualização vai no `footer` da Ajuda; ninguém lê. */
  update?: UpdateStore;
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
  /** A conta atual. Sem ela vale a pessoal, a única que todo aparelho tem. */
  book?: Book;
  /** Nome da conta comercial, ou null enquanto ela não existe. */
  businessName?: string | null;
  businessIcon?: string | null;
  onSwitchBook?: () => void;
  /** Bytes usados pelo site, ou null quando o navegador não sabe. */
  estimate?: () => Promise<number | null>;
  /** @deprecated Importar PDF mora no Extrato; ninguém lê. */
  onImportPdf?: () => void;
  /** Volta para a tela de onde os Ajustes foram abertos. Sem ela, o cabeçalho é o de aba. */
  onBack?: () => void;
}

/** Meia-noite local do 'YYYY-MM-DD' de hoje: o relógio da tela é o injetado, não o do aparelho. */
function dayOf(today: string): Date {
  const [year = 1970, month = 1, day = 1] = today.split("-").map(Number);
  return new Date(year, month - 1, day);
}

const ROW =
  "hf-press flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-fg/[0.04] " +
  // O cartão corta o que passa da borda: por fora, o anel de foco apareceria pela metade.
  "focus-visible:-outline-offset-2";
const TITLE = "block text-[15px] font-medium";
const SUB = "mt-0.5 block text-[13px] leading-snug text-muted";

function Card({ children }: { children: ComponentChildren }) {
  return (
    <div
      class="mt-4 divide-y divide-divider overflow-hidden rounded-[20px] bg-surface
        shadow-[var(--hf-card-ring)]"
    >
      {children}
    </div>
  );
}

function Chevron() {
  return <Icon name="caret-right" size={18} class="shrink-0 text-muted" />;
}

/** Linha que abre algo: tile, título, apoio e seta. */
function Row({
  icon,
  title,
  support,
  dialog = false,
  onClick,
}: {
  icon: string;
  title: ComponentChildren;
  support?: ComponentChildren;
  /** Abre um sheet por cima, e não outra tela. */
  dialog?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      class={ROW}
      aria-haspopup={dialog ? "dialog" : undefined}
      onClick={onClick}
    >
      <SettingsTile icon={icon} />
      <span class="min-w-0 flex-1">
        <span class={`${TITLE} [overflow-wrap:anywhere]`}>{title}</span>
        {support !== undefined && <span class={SUB}>{support}</span>}
      </span>
      <Chevron />
    </button>
  );
}

/**
 * Ajustes: só manutenção, em sete linhas e o tema. O que é de todo mês (limites, faturas) mora
 * em Planejar e o PDF no Extrato, onde são usados.
 *
 * A linha do hub existe antes de parear, e não escondida: comunica que sync
 * existe no projeto, é opcional e roda na máquina da pessoa — nunca num
 * servidor de terceiros. Pareada, mostra o estado e abre o painel, onde mora "Sincronizar agora".
 */
export function SettingsPage({
  categoryCount,
  paymentMethodCount,
  profile,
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
  book = "personal",
  businessName = null,
  businessIcon = null,
  onSwitchBook,
  estimate,
  onBack,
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

  // Um estado só, e não um por sheet: dois `<dialog>` abertos ao mesmo tempo ficam impossíveis.
  const [sheet, setSheet] = useState<"data" | DataAction | null>(null);
  // O `close` nativo chega depois de o sheet seguinte já ter aberto. Fechar só se ainda for o
  // mesmo impede que o fim do "Backup e dados" derrube a ação que a pessoa acabou de escolher.
  const close = (which: "data" | DataAction) => () =>
    setSheet((current) => (current === which ? null : current));

  const inBusiness = book === "business";
  const hasBusiness = inBusiness || businessName !== null;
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
      {/* Sem o olho de ocultar valores: não há dinheiro nesta tela nem nos sheets dela. */}
      <PageHeader title="Ajustes" onBack={onBack} />

      <Card>
        {profile !== null && (
          <button type="button" onClick={() => onOpen("profile")} class={ROW}>
            <Avatar name={profile.name} color={profile.color} avatar={profile.avatar} size={36} />
            <span class="min-w-0 flex-1">
              <span class="sr-only">Editar perfil: </span>
              <span class={`${TITLE} [overflow-wrap:anywhere]`}>{profile.name}</span>
              {/*
                A bolinha já mostra a cor: o texto é o nome do aparelho, inteiro (quebra em vez
                de cortar). Sem nome de aparelho, o nome da cor é o único texto que sobra.
              */}
              <span class="mt-0.5 flex min-w-0 items-start gap-1.5 text-[13px] leading-snug text-muted">
                <span
                  aria-hidden="true"
                  class="mt-[3px] size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: cssVarForToken(profile.color) }}
                />
                <span class="min-w-0 [overflow-wrap:anywhere]">
                  {deviceName ? deviceName : colorName(profile.color)}
                </span>
              </span>
            </span>
            <Chevron />
          </button>
        )}
        <Row
          icon={inBusiness ? (businessIcon ?? "storefront") : "house"}
          title={
            <>
              <span class="sr-only">Conta: </span>
              {inBusiness ? (businessName ?? "Negócio") : "Casa"}
            </>
          }
          support={
            hasBusiness
              ? `${inBusiness ? "Comercial" : "Pessoal"} · Cadastros e limites são desta conta.`
              : "Trocar ou criar conta do negócio"
          }
          dialog
          onClick={onSwitchBook ?? (() => {})}
        />
      </Card>

      <div class="mt-4">
        <ThemeToggle />
      </div>

      <Card>
        <Row
          icon="tag"
          title="Categorias"
          support={`${categoryCount} ${categoryCount === 1 ? "cadastrada" : "cadastradas"}`}
          onClick={() => onOpen("category")}
        />
        <Row
          icon="wallet"
          title="Formas de pagamento"
          support={`${paymentMethodCount} ${paymentMethodCount === 1 ? "cadastrada" : "cadastradas"}`}
          onClick={() => onOpen("paymentMethod")}
        />
      </Card>

      <Card>
        {/* A linha inteira abre o painel do hub; "Sincronizar agora" mora lá, não aqui. */}
        <Row
          icon="wifi-high"
          title="Sincronizar com o hub"
          support={<span role="status">{hubStatus}</span>}
          onClick={() => onOpen("hub")}
        />
        <Row
          icon="database"
          title="Backup e dados"
          support="Exportar, restaurar ou apagar"
          dialog
          onClick={() => setSheet("data")}
        />
        <Row icon="question" title="Ajuda e versão" onClick={() => onOpen("help")} />
      </Card>

      <p class="mt-5 text-center text-[13px] text-muted">Seus dados ficam neste aparelho.</p>

      {/*
        Primeiro na árvore de propósito: os efeitos rodam nesta ordem, então o `close()` dele
        devolve o foco à linha antes do `showModal()` da ação, e fechar a ação volta para cá.
      */}
      <Modal open={sheet === "data"} title="Backup e dados" onClose={close("data")}>
        {sheet === "data" && (
          <DataSheet
            transactionCount={transactionCount}
            bothBooks={hasBusiness}
            usage={usage}
            onPick={setSheet}
            onClose={close("data")}
          />
        )}
      </Modal>

      <Modal open={sheet === "export"} title="Exportar dados" onClose={close("export")}>
        {sheet === "export" && (
          <ExportSheet state={state} today={today} onExport={onExport} onClose={close("export")} />
        )}
      </Modal>

      <Modal open={sheet === "restore"} title="Restaurar backup" onClose={close("restore")}>
        {sheet === "restore" && (
          <ImportSheet
            onPrepare={onImportPrepare}
            onApply={onImportApply}
            onClose={close("restore")}
          />
        )}
      </Modal>

      <Modal open={sheet === "reset"} title="Apagar tudo deste aparelho" onClose={close("reset")}>
        {sheet === "reset" && (
          <>
            <SheetHeader title="Apagar tudo deste aparelho" onClose={close("reset")} />
            <ResetSection onReset={onReset} onClose={close("reset")} />
          </>
        )}
      </Modal>
    </section>
  );
}
