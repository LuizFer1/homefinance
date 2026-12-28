import { CardMark } from "../cards/card-mark";
import { tileStyle } from "../colors/color-token";
import { Icon } from "../icons/icon";

/**
 * Disco ou quadrado de ícone local: a prancha pede círculo de 40px na grade e
 * quadrado de 36px com raio 12 na lista de pagamento, e o `IconTile` compartilhado
 * é sempre raio 8. Uma classe `rounded-*` passada de fora não venceria a do
 * primitivo (ordem do CSS gerado), então a forma mora aqui.
 */
function ChoiceTile({
  icon,
  color,
  size,
  iconSize,
  round,
}: {
  icon: string;
  color: string | null;
  size: number;
  iconSize: number;
  round: "full" | "soft";
}) {
  return (
    <span
      aria-hidden="true"
      class={`grid shrink-0 place-items-center ${round === "full" ? "rounded-full" : "rounded-xl"} ${
        color === null ? "bg-surface-3 text-fg" : ""
      }`}
      style={{ width: size, height: size, ...(color === null ? {} : tileStyle(color)) }}
    >
      <Icon name={icon} size={iconSize} />
    </span>
  );
}

export interface ChoiceProps {
  name: string;
  icon: string;
  /** `null` = opção neutra ("Sem categoria"). */
  color: string | null;
  checked: boolean;
  onSelect: () => void;
  /** `name` do grupo de rádios; muda para o filtro não dividir grupo com o wizard. */
  group?: string;
}

/**
 * Tile da grade de categoria (4 colunas): disco de 40px em cima, nome embaixo.
 *
 * Marcado: fundo `accent-900` e anel de 2px `accent`, sem brilho. Rádio nativo
 * escondido: o nome acessível é o texto do próprio `<label>`, então nada de
 * `aria-label` — ele venceria o texto e obrigaria a manter dois nomes.
 */
export function CategoryTile({
  name,
  icon,
  color,
  checked,
  onSelect,
  group = "categoryId",
}: ChoiceProps) {
  return (
    <label
      class={`hf-press flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-1 py-3
        text-xs font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
          checked ? "bg-accent-900 shadow-[inset_0_0_0_2px_var(--color-accent)]" : "bg-surface-2"
        }`}
    >
      <input
        type="radio"
        name={group}
        value={name}
        checked={checked}
        onChange={onSelect}
        class="sr-only"
      />
      <ChoiceTile icon={icon} color={color} size={40} iconSize={20} round="full" />
      <span class="line-clamp-2 max-w-full text-ellipsis text-center leading-tight">{name}</span>
    </label>
  );
}

/** Linha de 56px da lista de pagamento: tile de 36px, nome e rádio à direita. */
export function MethodRow({
  name,
  icon,
  color,
  checked,
  onSelect,
  first,
  detail,
  credit = false,
  group = "paymentMethodId",
}: ChoiceProps & {
  first?: boolean;
  detail?: string | null;
  /** Cartão de crédito: identificado só pela cor, sem tile de ícone. */
  credit?: boolean;
}) {
  return (
    <label
      class={`flex min-h-14 cursor-pointer items-center gap-3 py-2
        has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2
        has-[:focus-visible]:outline-accent ${first ? "" : "border-t border-divider"}`}
    >
      <input
        type="radio"
        name={group}
        value={name}
        checked={checked}
        onChange={onSelect}
        class="sr-only"
      />
      {credit && color !== null ? (
        <CardMark color={color} size={36} />
      ) : (
        <ChoiceTile icon={icon} color={color} size={36} iconSize={18} round="soft" />
      )}
      <span class="min-w-0 flex-1">
        <span
          class={`line-clamp-2 break-words text-[15px] font-medium ${color === null ? "text-muted" : ""}`}
        >
          {name}
        </span>
        {detail != null && (
          <span class="line-clamp-2 break-words text-[13px] text-muted">{detail}</span>
        )}
      </span>
      <span
        aria-hidden="true"
        class="size-[22px] shrink-0 rounded-full"
        style={{
          boxShadow: checked
            ? "inset 0 0 0 2px var(--color-accent), inset 0 0 0 6px var(--color-surface), inset 0 0 0 11px var(--color-accent)"
            : "inset 0 0 0 2px var(--color-muted)",
        }}
      />
    </label>
  );
}
