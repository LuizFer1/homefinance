import type { Book } from "../../domain/model/book";
import { Icon } from "../icons/icon";

export interface BookSwitchButtonProps {
  /** A conta em que a pessoa está agora. O chip mostra **esta**; tocar abre o sheet de contas. */
  book: Book;
  onSwitch: () => void;
  /** Nome da conta comercial. Sem ele o chip diz só "Negócio". */
  businessName?: string | null;
  /** Ícone da conta comercial; sem ele, `storefront`. */
  icon?: string | null;
}

/**
 * Chip de conta do cabeçalho da Home: "Casa · Pessoal" ou "<negócio> · Comercial".
 *
 * Mostra a conta atual (como na prancha) e o toque abre o sheet "Trocar de conta", onde a
 * conta ativa leva o check: quem trocou sem querer acha o caminho de volta no mesmo lugar.
 * Tem 36px de altura visível; o alvo de toque cresce para 44px com área invisível, sem mexer
 * no desenho.
 */
export function BookSwitchButton({
  book,
  onSwitch,
  businessName = null,
  icon = null,
}: BookSwitchButtonProps) {
  const business = book === "business";
  return (
    <button
      type="button"
      // O nome acessível começa pelo texto visível (WCAG 2.5.3).
      aria-label={
        business
          ? `${businessName ?? "Negócio"} · Comercial, trocar de conta`
          : "Casa · Pessoal, trocar de conta"
      }
      aria-haspopup="dialog"
      onClick={onSwitch}
      class="hf-press relative inline-flex h-9 max-w-full items-center gap-2 self-start rounded-full
        bg-surface pr-2.5 pl-1.5 text-[13px] font-semibold whitespace-nowrap
        shadow-[var(--hf-card-ring)] before:absolute before:inset-x-0 before:-inset-y-1
        before:content-['']"
    >
      <span
        aria-hidden="true"
        class={`grid size-6 shrink-0 place-items-center rounded-full ${
          business ? "bg-accent-900 text-accent" : "bg-surface-2 text-fg"
        }`}
      >
        <Icon name={business ? (icon ?? "storefront") : "house"} size={14} />
      </span>
      {/* Só o nome cede lugar (reticências): "· Comercial" nunca some, mesmo com nome longo. */}
      <span class="flex min-w-0 items-baseline gap-1">
        <span class="min-w-0 truncate">{business ? (businessName ?? "Negócio") : "Casa"}</span>{" "}
        <span class="shrink-0 font-normal text-muted">· {business ? "Comercial" : "Pessoal"}</span>
      </span>
      <Icon name="caret-down" size={16} class="text-muted" />
    </button>
  );
}
