import { isAlive } from "../../domain/model/base";
import type { Book } from "../../domain/model/book";
import type { BookAccount } from "../../domain/model/book-account";
import type { User } from "../../domain/model/user";
import { Icon } from "../icons/icon";
import { SheetHeader } from "../ui/modal";

/** Até quantos nomes aparecem no subtítulo da Casa; o resto vira "+N". */
const MAX_NAMES = 3;

/**
 * Nomes dos perfis vivos para o subtítulo da Casa: o perfil deste aparelho primeiro,
 * os outros em ordem de nome (estável entre aparelhos), até 3 e "+N" para o resto.
 */
export function profileNames(users: readonly User[], localUserId: string | null): string {
  const alive = users.filter((user) => isAlive(user) && user.name.trim() !== "");
  const local = alive.filter((user) => user.id === localUserId);
  const others = alive
    .filter((user) => user.id !== localUserId)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || (a.id < b.id ? -1 : 1));
  const names = [...local, ...others].map((user) => user.name.trim());
  const shown = names.slice(0, MAX_NAMES);
  const rest = names.length - shown.length;
  if (shown.length === 0) return "";
  const joined =
    shown.length === 1
      ? (shown[0] ?? "")
      : `${shown.slice(0, -1).join(", ")} e ${shown[shown.length - 1]}`;
  return rest > 0 ? `${shown.join(", ")} +${rest}` : joined;
}

export interface BookSheetProps {
  activeBook: Book;
  /** A conta comercial viva, ou nulo: sem ela aparece "Criar conta comercial". */
  business: BookAccount | null;
  users: readonly User[];
  localUserId: string | null;
  /** Escolhe a conta. O dono fecha o sheet; tocar na ativa só fecha. */
  onPick: (book: Book) => void;
  onCreate: () => void;
  onClose: () => void;
}

const ROW = "hf-press flex w-full items-center gap-3.5 rounded-[20px] px-4 py-3.5 text-left";

/**
 * "Trocar de conta": um seletor de visão, não um form. A conta ativa é `meta` local e
 * nada daqui grava dado, por isso não tem etapas (decisão provisória 4 da spec).
 */
export function BookSheet({
  activeBook,
  business,
  users,
  localUserId,
  onPick,
  onCreate,
  onClose,
}: BookSheetProps) {
  const people = profileNames(users, localUserId);
  const personalActive = activeBook === "personal";
  const businessActive = activeBook === "business" && business !== null;
  return (
    <div class="flex flex-col">
      <SheetHeader title="Trocar de conta" onClose={onClose} />
      <div class="mt-3 flex flex-col gap-4">
        <button
          type="button"
          aria-current={personalActive ? "true" : undefined}
          onClick={() => onPick("personal")}
          class={`${ROW} ${personalActive ? "bg-accent-900 shadow-[inset_0_0_0_2px_var(--color-accent)]" : "bg-surface-2"}`}
        >
          <span
            class={`grid size-11 shrink-0 place-items-center rounded-full text-fg ${personalActive ? "bg-surface-2" : "bg-surface-3"}`}
          >
            <Icon name="house" size={20} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-base font-semibold">Casa</span>
            <span class="line-clamp-2 break-words text-[13px] text-muted">
              {people === "" ? "Pessoal" : `Pessoal · ${people}`}
            </span>
          </span>
          {personalActive && <Check />}
        </button>

        {business !== null ? (
          <button
            type="button"
            aria-current={businessActive ? "true" : undefined}
            onClick={() => onPick("business")}
            class={`${ROW} ${businessActive ? "bg-accent-900 shadow-[inset_0_0_0_2px_var(--color-accent)]" : "bg-surface-2"}`}
          >
            <span
              class={`grid size-11 shrink-0 place-items-center rounded-full text-accent ${businessActive ? "bg-surface-2" : "bg-accent-900"}`}
            >
              <Icon name={business.icon || "storefront"} size={20} />
            </span>
            <span class="min-w-0 flex-1">
              <span class="line-clamp-2 break-words text-base font-semibold">{business.name}</span>
              <span class="line-clamp-2 break-words text-[13px] text-muted">
                Comercial · com bens e dívidas
              </span>
            </span>
            {businessActive && <Check />}
          </button>
        ) : (
          <button
            type="button"
            onClick={onCreate}
            class={`${ROW} border-[1.5px] border-dashed border-divider`}
          >
            <span class="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-muted text-muted">
              <Icon name="plus" size={20} />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-base font-semibold">Criar conta comercial</span>
              <span class="block text-[13px] text-muted">
                Para separar o dinheiro de um negócio
              </span>
            </span>
          </button>
        )}

        <p class="flex items-start gap-2 text-[13px] text-muted">
          <Icon name="info" size={16} class="mt-0.5 shrink-0" />
          <span>
            Cada conta tem os próprios lançamentos, categorias e reservas. Tudo continua só neste
            aparelho e no hub da casa.
          </span>
        </p>
      </div>
    </div>
  );
}

function Check() {
  return (
    <span
      aria-hidden="true"
      class="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-on-highlight"
    >
      <Icon name="check" size={14} />
    </span>
  );
}
