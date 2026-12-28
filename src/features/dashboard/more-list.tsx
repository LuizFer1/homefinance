import type { ComponentChildren } from "preact";
import { Icon } from "../icons/icon";
import { IconTile } from "../ui/tile";
import { LIST } from "./parts";

export interface MoreItem {
  id: string;
  icon: string;
  label: string;
  /** Pista do que há dentro, para quem não abre a linha. */
  hint?: ComponentChildren;
  onOpen: () => void;
}

/** "Ver mais": consultas que abrem num sheet, uma por linha. */
export function MoreList({ items }: { items: MoreItem[] }) {
  return (
    <ul class={`divide-y divide-divider ${LIST}`}>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={item.onOpen}
            class="hf-press flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left"
          >
            <IconTile icon={item.icon} color={null} size={38} iconSize={20} />
            <span class="min-w-0 flex-1">
              <span class="block text-[15px] font-medium">{item.label}</span>
              {item.hint !== undefined && <span class="block text-[13px]">{item.hint}</span>}
            </span>
            <Icon name="caret-right" size={16} class="shrink-0 text-muted" />
          </button>
        </li>
      ))}
    </ul>
  );
}
