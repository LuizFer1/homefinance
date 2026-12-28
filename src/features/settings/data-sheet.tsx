import { Icon } from "../icons/icon";
import { SheetHeader } from "../ui/modal";
import { SettingsTile } from "../ui/settings-tile";
import { formatBytes } from "./storage-usage";

export type DataAction = "export" | "restore" | "reset";

export interface DataSheetProps {
  /** Lançamentos vivos do aparelho, somando as contas. */
  transactionCount: number;
  /** Existe conta comercial: a contagem precisa dizer que cobre as duas. */
  bothBooks: boolean;
  /** Bytes usados pelo site, ou null quando o navegador não sabe. */
  usage: number | null;
  /** Quem monta o sheet fecha este antes de abrir o da ação. */
  onPick: (action: DataAction) => void;
  onClose: () => void;
}

const ROW = "flex min-h-[60px] w-full items-center gap-3.5 py-2.5 text-left";
const SUB = "mt-0.5 block text-[13px] leading-snug text-muted";

function ActionRow({
  icon,
  title,
  support,
  danger = false,
  onClick,
}: {
  icon: string;
  title: string;
  support: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onClick} class={`hf-press ${ROW}`}>
        <SettingsTile icon={icon} danger={danger} />
        <span class="min-w-0 flex-1">
          <span class={`block text-[15px] font-medium ${danger ? "text-danger-fg" : ""}`}>
            {title}
          </span>
          <span class={SUB}>{support}</span>
        </span>
        <Icon name="caret-right" size={18} class="shrink-0 text-muted" />
      </button>
    </li>
  );
}

/**
 * "Backup e dados": tudo o que mexe no banco inteiro, junto e longe das linhas do dia a dia.
 *
 * Apagar fica por último e em vermelho porque é a única ação sem desfazer do app. Aqui ela só
 * abre a confirmação por digitação; nada é apagado neste sheet.
 */
export function DataSheet({ transactionCount, bothBooks, usage, onPick, onClose }: DataSheetProps) {
  return (
    <>
      <SheetHeader title="Backup e dados" onClose={onClose} />
      <ul class="mt-3 divide-y divide-divider">
        <ActionRow
          icon="download-simple"
          title="Exportar uma cópia"
          support="Baixa um arquivo com tudo, sem internet."
          onClick={() => onPick("export")}
        />
        <ActionRow
          icon="upload-simple"
          title="Restaurar backup"
          support="Não apaga o que já está aqui."
          onClick={() => onPick("restore")}
        />
        <li class={ROW}>
          <SettingsTile icon="device-mobile" />
          <span class="min-w-0 flex-1">
            <span class="block text-[15px] font-medium">Guardados neste aparelho</span>
            <span class={SUB}>
              {transactionCount.toLocaleString("pt-BR")}{" "}
              {transactionCount === 1 ? "lançamento" : "lançamentos"}
              {bothBooks && " nas duas contas"}
              {usage !== null && ` · ${formatBytes(usage)}`} · sem nuvem
            </span>
          </span>
        </li>
        <ActionRow
          icon="trash"
          title="Apagar tudo deste aparelho"
          support="Sem desfazer. Pede confirmação."
          danger
          onClick={() => onPick("reset")}
        />
      </ul>
    </>
  );
}
