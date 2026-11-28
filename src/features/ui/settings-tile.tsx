import { Icon } from "../icons/icon";

/**
 * Tile das linhas de Ajustes: quadrado de 36px com raio 12 em `surface-2`.
 *
 * Separado do `IconTile` (raio 8, tingido pela cor) porque os Ajustes são
 * neutros por desenho: a cor aqui só aparece na zona de risco (`danger`).
 */
export function SettingsTile({ icon, danger = false }: { icon: string; danger?: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`grid size-9 shrink-0 place-items-center rounded-xl ${
        danger ? "bg-danger/[0.14] text-danger" : "bg-surface-2 text-fg"
      }`}
    >
      <Icon name={icon} size={18} />
    </span>
  );
}
