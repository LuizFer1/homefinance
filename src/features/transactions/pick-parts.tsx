import { cssVarForToken, onTokenColor } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { initialsFor, isDisplayableAvatar } from "../profile/avatar-view";
import { IconTile } from "../ui/tile";

/**
 * Tile em círculo com o ícone da categoria. Colorido, é o `IconTile
 * shape="circle"`; `color` null (opção "Todas", "Sem categoria") é o neutro da
 * prancha, `surface-3`, e não o `fg/7%` dos Ajustes.
 */
export function CircleTile({
  icon,
  color,
  size = 40,
}: {
  icon: string;
  color: string | null;
  size?: number;
}) {
  if (color !== null) {
    return <IconTile icon={icon} color={color} size={size} shape="circle" />;
  }

  return (
    <span
      aria-hidden="true"
      class="grid shrink-0 place-items-center rounded-full bg-surface-3 text-fg"
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** Tile pontilhado de quem ainda não tem categoria (o ícone `tag`, 18px). */
export function DashedTile({ size = 40, iconSize = 18 }: { size?: number; iconSize?: number }) {
  return (
    <span
      aria-hidden="true"
      class="grid shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-muted text-muted"
      style={{ width: size, height: size }}
    >
      <Icon name="tag" size={iconSize} />
    </span>
  );
}

/**
 * Quem lançou, em 18px no canto do tile, com um anel da cor do card para
 * recortá-lo. Só a inicial: a 18px uma foto vira borrão, mas ela entra quando existe.
 */
export function AuthorBadge({
  name,
  color,
  avatar,
}: {
  name: string;
  color: string;
  avatar: string | null;
}) {
  const place = "absolute -right-[3px] -bottom-[3px] size-[18px] rounded-full";
  const ring = "shadow-[0_0_0_2px_var(--color-surface)]";

  if (isDisplayableAvatar(avatar)) {
    return (
      <img
        src={avatar}
        alt=""
        aria-hidden="true"
        data-testid="author-avatar"
        class={`${place} object-cover ${ring}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      data-testid="author-avatar"
      style={{ backgroundColor: cssVarForToken(color), color: onTokenColor(color) }}
      class={`${place} grid place-items-center text-[10px] leading-none font-bold ${ring}`}
    >
      {initialsFor(name).slice(0, 1)}
    </span>
  );
}

/**
 * Caixa de seleção de 22px (raio 7). O `<input>` real fica ao lado, escondido:
 * esta é só a cara dele, e o rótulo que o envolve leva o nome acessível.
 */
export function CheckMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`grid size-[22px] shrink-0 place-items-center rounded-[7px] border-2 ${
        checked ? "border-accent bg-accent text-on-accent" : "border-muted"
      }`}
    >
      {checked && <Icon name="check" size={14} />}
    </span>
  );
}

/**
 * Chip de categoria: tile de 32px e nome, em cápsula de 44px. `max-w-full` + `truncate`:
 * numa linha `flex-wrap` o chip nunca passa da largura do sheet, mesmo com "Assinaturas de
 * streaming e serviços digitais" (sem isso ele criava rolagem horizontal).
 */
export function CategoryChip({
  name,
  icon,
  color,
  checked,
  group,
  onSelect,
}: {
  name: string;
  icon: string;
  color: string;
  checked: boolean;
  group: string;
  onSelect: () => void;
}) {
  return (
    <label
      title={name}
      class={`hf-press inline-flex h-11 max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-full pr-3.5 pl-1.5
        text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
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
      <CircleTile icon={icon} color={color} size={32} />
      <span class="min-w-0 truncate">{name}</span>
    </label>
  );
}
