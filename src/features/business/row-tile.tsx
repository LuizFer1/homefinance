import { Icon } from "../icons/icon";

/** Tile neutro das linhas de bens e dívidas: quadrado de 40px com raio 12 em `surface-2`. */
export function RowTile({ icon, size = 40 }: { icon: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      class="grid shrink-0 place-items-center rounded-[12px] bg-surface-2 text-fg"
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={18} />
    </span>
  );
}
