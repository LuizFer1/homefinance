import type { ComponentChildren } from "preact";
import type { Category } from "../../domain/model/category";
import {
  PAYMENT_KINDS,
  type PaymentKind,
  type PaymentMethod,
} from "../../domain/model/payment-method";
import { CardMark } from "../cards/card-mark";
import { tileStyle } from "../colors/color-token";
import { Icon } from "../icons/icon";

type Item = Category | PaymentMethod;

export interface RegistryListProps {
  items: Item[];
  emptyHint: string;
  onEdit: (item: Item) => void;
  /** Linha de meta sob o nome ("9 lançamentos no mês", "Crédito"). */
  meta?: (item: Item) => string;
  /** Tag opcional ao lado da meta ("cashback" em crédito e débito). */
  tag?: (item: Item) => string | null;
  /** Linha extra ao fim do cartão ("Novo cartão de crédito"). */
  footer?: ComponentChildren;
  class?: string;
}

/** Cartão de lista da prancha: raio 20, anel do card e cantos recortados. */
export const LIST_CARD = "overflow-hidden rounded-[20px] bg-surface shadow-[var(--hf-card-ring)]";

/**
 * Tile do cadastro. Local, e não o `IconTile`: ele é sempre quadrado de raio 8, e
 * uma classe `rounded-*` vinda de fora não venceria a dele (ordem do CSS gerado).
 */
function RegistryTile({ item }: { item: Item }) {
  // Forma de pagamento é quadrado de raio 12 em `surface-2`; categoria, disco colorido
  // (pranchas Formas e Categorias). O `kind` já diz de qual das duas é a linha.
  if (PAYMENT_KINDS.includes(item.kind as PaymentKind)) {
    return (
      <span
        aria-hidden="true"
        class="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-fg"
      >
        {item.kind === "credit" ? (
          <CardMark color={item.color} size={36} />
        ) : (
          <Icon name={item.icon} size={18} />
        )}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      class="grid size-9 shrink-0 place-items-center rounded-full"
      style={tileStyle(item.color)}
    >
      <Icon name={item.icon} size={18} />
    </span>
  );
}

/**
 * Lista de cadastro: a linha inteira é tocável e abre a edição, onde fica o
 * excluir.
 *
 * Os botões "Editar" e "Excluir" por linha saíram: davam ao destrutivo o mesmo
 * peso visual do inócuo e comiam a largura do nome num celular.
 */
export function RegistryList({
  items,
  emptyHint,
  onEdit,
  meta,
  tag,
  footer,
  class: className = "",
}: RegistryListProps) {
  if (items.length === 0 && footer === undefined) {
    return (
      <p
        class={`rounded-[20px] border border-dashed border-divider p-6 text-center text-sm text-muted ${className}`.trim()}
      >
        {emptyHint}
      </p>
    );
  }

  return (
    <ul class={`${LIST_CARD} ${className}`.trim()}>
      {items.map((item, index) => {
        const label = tag?.(item) ?? null;
        const detail = meta?.(item) ?? "";

        return (
          <li key={item.id} class="relative">
            {index > 0 && (
              <span aria-hidden="true" class="absolute inset-x-0 top-0 h-px bg-divider" />
            )}
            <button
              type="button"
              aria-label={`Editar ${item.name}`}
              onClick={() => onEdit(item)}
              class="hf-press flex min-h-[60px] w-full items-center gap-3 px-4 text-left"
            >
              <RegistryTile item={item} />
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-2">
                  <span class="truncate text-[15px] font-medium">{item.name}</span>
                  {label !== null && (
                    <span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-900 px-2 py-0.5 text-[11px] font-semibold text-accent-200">
                      <Icon name="coins" size={11} />
                      {label}
                    </span>
                  )}
                </span>
                {detail !== "" && (
                  <span class="block truncate text-[13px] text-muted">{detail}</span>
                )}
              </span>
              <Icon name="caret-right" size={16} class="shrink-0 text-muted" />
            </button>
          </li>
        );
      })}
      {footer !== undefined && (
        <li class="relative">
          {items.length > 0 && (
            <span aria-hidden="true" class="absolute inset-x-0 top-0 h-px bg-divider" />
          )}
          {footer}
        </li>
      )}
    </ul>
  );
}
