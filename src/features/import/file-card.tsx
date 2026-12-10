import type { DocumentKind } from "../../domain/import/parse";
import { dayMonth } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";

export const KIND_NAME: Record<DocumentKind, string> = {
  card: "fatura do cartão",
  account: "extrato da conta",
};

const KIND_SHORT: Record<DocumentKind, string> = { card: "fatura", account: "extrato" };

/** "1 a 23 nov" no mesmo mês, "28 out a 3 nov" entre meses, "23 nov" num dia só. */
export function periodText(period: { from: string; to: string }): string {
  if (period.from === period.to) return dayMonth(period.from);
  if (period.from.slice(0, 7) === period.to.slice(0, 7)) {
    return `${Number(period.from.slice(8, 10))} a ${dayMonth(period.to)}`;
  }
  return `${dayMonth(period.from)} a ${dayMonth(period.to)}`;
}

export interface FileCardProps {
  /** Ausente quando o seletor entregou um Blob sem nome. */
  name: string | null;
  /** Maior página com texto; 0 quando desconhecido. */
  pages: number;
  /** Ausente depois de gravar: trocar o arquivo seria recomeçar, então o botão some. */
  onChange?: () => void;
}

/** Cartão do arquivo lido: nome, páginas, "lido neste aparelho" e, enquanto dá, Trocar. */
export function FileCard({ name, pages, onChange }: FileCardProps) {
  return (
    <div class="flex items-center gap-3.5 rounded-2xl bg-surface-2 p-3.5">
      <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-expense/[0.14] text-expense-fg">
        <Icon name="file-pdf" size={20} />
      </span>
      <div class="min-w-0 flex-1">
        <p class="truncate text-[15px] font-semibold">{name ?? "PDF"}</p>
        <p class="mt-0.5 text-[13px] leading-[1.3] text-muted">
          {pages > 0 && `${pages} ${pages === 1 ? "página" : "páginas"} · `}lido neste aparelho
        </p>
      </div>
      {onChange !== undefined && (
        <button
          type="button"
          onClick={onChange}
          class="hf-press inline-flex min-h-11 shrink-0 items-center px-1 text-sm font-semibold"
        >
          Trocar
        </button>
      )}
    </div>
  );
}

export interface RecognizedAsProps {
  /** O tipo em uso (o escolhido pela pessoa). */
  kind: DocumentKind;
  /** O que a leitura do cabeçalho sugere; `null` quando indeciso. */
  detected: DocumentKind | null;
  period: { from: string; to: string } | null;
  /** Cartão em uso na fatura: a leitura nunca escolhe um cartão sem dizer qual. */
  cardName?: string | null;
  /** Só passada quando o outro tipo pode ser usado (fatura precisa de cartão). */
  onReadAs?: (kind: DocumentKind) => void;
}

/** "Reconhecido como <tipo> · <período>", com "Ler como <outro>" se a leitura discorda. */
export function RecognizedAs({ kind, detected, period, cardName, onReadAs }: RecognizedAsProps) {
  const disagrees = detected !== null && detected !== kind;
  return (
    <div>
      <p class="flex items-center gap-2.5 text-sm">
        <Icon name="check" size={18} class="shrink-0 text-income-fg" />
        <span>
          Reconhecido como <b class="font-semibold">{KIND_NAME[kind]}</b>
          {kind === "card" && cardName != null && ` · ${cardName}`}
          {period !== null && ` · ${periodText(period)}`}
        </span>
      </p>
      {disagrees && (
        <p class="mt-1 flex flex-wrap items-center gap-x-1.5 pl-[28px] text-[13px] text-muted">
          Parece {detected === "card" ? "uma" : "um"} {KIND_NAME[detected]}
          {onReadAs !== undefined && (
            <>
              {" · "}
              <button
                type="button"
                onClick={() => onReadAs(detected)}
                class="hf-press inline-flex min-h-11 items-center font-semibold text-accent-300"
              >
                Ler como {KIND_SHORT[detected]}
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
