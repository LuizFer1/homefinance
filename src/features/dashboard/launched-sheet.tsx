import type { AppState } from "../../domain/model/app-state";
import type { LaunchedBy } from "../../domain/projections/launched-by";
import { Avatar } from "../profile/avatar-view";
import { brl } from "../ui/money";
import { ListSheet } from "./list-sheet";

export interface LaunchedSheetProps {
  open: boolean;
  rows: LaunchedBy[];
  /** De onde sai a foto de cada pessoa. */
  users: AppState["users"];
  note: string;
  onClose: () => void;
}

/**
 * Dois autores *reais*: "Sem autor" ao lado de uma pessoa só não compara ninguém.
 */
export function hasSeveralAuthors(rows: LaunchedBy[]): boolean {
  return rows.filter((row) => row.userId !== null).length > 1;
}

/** "Quem lançou": a despesa do mês por quem registrou, que não é o mesmo que quem gastou. */
export function LaunchedSheet({ open, rows, users, note, onClose }: LaunchedSheetProps) {
  return (
    <ListSheet open={open} title="Quem lançou" note={note} onClose={onClose}>
      <ul class="divide-y divide-divider">
        {rows.map((row) => (
          <li key={row.userId ?? "none"} class="flex min-h-[60px] items-center gap-3 py-2.5">
            {/* Decorativo: o nome está ao lado, e a foto o repetiria no leitor de tela. */}
            <span aria-hidden="true" class="shrink-0">
              <Avatar
                name={row.name}
                color={row.color}
                avatar={row.userId === null ? null : (users[row.userId]?.avatar ?? null)}
                size={38}
              />
            </span>
            <span class="line-clamp-2 min-w-0 flex-1 text-[15px] font-medium break-words">
              {row.name}
            </span>
            <span class="hf-num shrink-0 text-[15px] font-semibold">{brl(row.expenseMinor)}</span>
          </li>
        ))}
      </ul>
      <p class="mt-3 text-[13px] text-muted text-pretty">
        Quem importa a fatura fica com os lançamentos dela.
      </p>
    </ListSheet>
  );
}
