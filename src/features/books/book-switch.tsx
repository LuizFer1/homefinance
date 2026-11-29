import type { Book } from "../../domain/model/book";
import { Icon } from "../icons/icon";

export interface BookSwitchButtonProps {
  /** A conta em que a pessoa está agora. O chip mostra **esta**; tocar leva à outra. */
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
 * Mostra a conta atual (como na prancha) e o nome acessível diz para onde o toque
 * leva: quem trocou sem querer acha o caminho de volta no mesmo lugar. Tem 36px de
 * altura visível; o alvo de toque cresce para 44px com área invisível, sem mexer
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
      // O nome acessível começa pelo texto visível (WCAG 2.5.3) e diz para onde leva.
      aria-label={
        business
          ? `${businessName ?? "Negócio"} · Comercial, voltar para a conta pessoal`
          : "Casa · Pessoal, ir para a conta comercial"
      }
      onClick={onSwitch}
      class="hf-press relative inline-flex h-9 max-w-full items-center gap-2 self-start rounded-full
        bg-surface pr-3 pl-1.5 text-[13px] font-semibold whitespace-nowrap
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
      <span class="min-w-0 truncate">
        {business ? (businessName ?? "Negócio") : "Casa"}{" "}
        <span class="font-normal text-muted">· {business ? "Comercial" : "Pessoal"}</span>
      </span>
    </button>
  );
}
