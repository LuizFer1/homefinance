import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { BudgetStatus } from "../../domain/budgets/status";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { monthYearLabel } from "../../domain/projections/periods";
import { findCategory } from "../../domain/projections/selectors";
import { Icon } from "../icons/icon";
import { LEAVE_ROW_MS, LeavingList } from "../ui/leaving-list";
import { brl } from "../ui/money";
import { IconTile } from "../ui/tile";

export interface AttentionListProps {
  state: AppState;
  /** Valores a confirmar, do mais antigo ao mais novo, de qualquer mês. */
  pending: Transaction[];
  /** Lançamentos sem categoria. Vazio quando não há para onde levar. */
  loose: Transaction[];
  /** Limites passados ou perto, o pior primeiro. Vazio quando não há para onde levar. */
  atRisk: BudgetStatus[];
  /** Falso enquanto o boot ainda muda a lista sem que ninguém tenha feito nada. */
  live: boolean;
  onConfirm: (record: Transaction) => void;
  onClassify?: () => void;
  onOpenBudgets?: () => void;
}

/** Quantos valores a confirmar cabem antes de "Ver todas": o resto da tela precisa aparecer. */
const MAX_PENDING = 3;

type Item =
  | { key: string; kind: "confirm"; record: Transaction }
  | { key: "more"; kind: "more" }
  | { key: "uncategorized"; kind: "uncategorized" }
  | { key: "limits"; kind: "limits" };

/** "Mercado", "Mercado e Lazer", "Mercado, Lazer e mais 2". */
function namesOf(rows: BudgetStatus[]): string {
  const names = rows.map((row) => row.category.name);
  if (names.length <= 2) return names.join(" e ");
  return `${names.slice(0, 2).join(", ")} e mais ${names.length - 2}`;
}

/** Só nomes e porcentagem, menos o "além do definido", que passa por `brl` e some ao ocultar. */
function limitTexts(atRisk: BudgetStatus[]): { title: string; support: string } {
  const over = atRisk.filter((row) => row.level === "over");
  const near = atRisk.filter((row) => row.level !== "over");
  const nearVerb = near.length === 1 ? "está perto" : "estão perto";
  const [first] = over;
  if (first === undefined) {
    const ratio = near[0]?.usedRatio ?? 0;
    return {
      title: `${namesOf(near)} ${nearVerb} do limite`,
      support:
        near.length === 1 ? `${Math.floor(ratio * 100)}% já usados` : "80% ou mais já usados",
    };
  }
  const nearText = near.length === 0 ? null : `${namesOf(near)} ${nearVerb}`;
  if (over.length === 1) {
    return {
      title: `${first.category.name} passou do limite`,
      support: nearText ?? `${brl(first.overMinor)} além do definido`,
    };
  }
  return {
    title: `${over.length} categorias passaram do limite`,
    support: [namesOf(over), nearText].filter(Boolean).join(" · "),
  };
}

function Row({
  first,
  tile,
  title,
  support,
  action,
  label,
  onClick,
  ...data
}: {
  first: boolean;
  tile: ComponentChildren;
  title: string;
  support: string;
  /** Verbo à direita. A linha inteira é o alvo. */
  action: string;
  /** Nome acessível, quando o texto da linha não diz a ação primeiro. */
  label?: string;
  onClick?: () => void;
  "data-testid"?: string;
  "data-level"?: string;
}) {
  const supportId = useId();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-describedby={label === undefined ? undefined : supportId}
      {...data}
      // A linha divisória é desenhada por cima, sem altura: numa borda ou num `divide-y` sobraria
      // 1px na linha recolhida, e ele sumiria de repente no fim da saída.
      class={`hf-press relative flex min-h-16 w-full items-center gap-3 py-2.5 text-left ${
        first
          ? ""
          : "before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-divider before:content-['']"
      }`}
    >
      {tile}
      <span class="min-w-0 flex-1">
        <span class="line-clamp-2 text-[15px] leading-snug font-medium break-words">{title}</span>
        <span id={supportId} class="hf-num mt-0.5 block text-[13px] text-muted text-pretty">
          {support}
        </span>
      </span>
      <span class="shrink-0 text-sm font-semibold text-accent-300">{action}</span>
    </button>
  );
}

const ALERT_TILE = "grid size-[38px] shrink-0 place-items-center rounded-lg";

/**
 * O próximo título da página, para onde vai o foco quando a última pendência sai. Sem seção
 * abaixo, o botão do saldo.
 */
function headingAfter(section: Element | null): HTMLElement | null {
  for (let el = section?.nextElementSibling ?? null; el !== null; el = el.nextElementSibling) {
    const heading = el.querySelector<HTMLElement>("h2[tabindex]");
    if (heading !== null) return heading;
  }
  return document.querySelector<HTMLElement>("[data-balance]");
}

/**
 * Quem resolveu pelo teclado está com o foco na linha que acaba de sair, ou num sheet que vai
 * devolvê-lo a ela. Nos dois casos o foco cairia no `body` e a pessoa recomeçaria do topo: ele
 * segue para a linha que tomou o lugar, ou para o título seguinte.
 */
function useFocusAfterLeave(section: RefObject<HTMLElement>, keys: string[]) {
  const previous = useRef(keys);
  const current = useRef(keys);
  current.current = keys;
  /** Última linha focada, por toque ou teclado. */
  const focused = useRef<string | null>(null);
  const stop = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = keys;
    const gone = focused.current;
    if (gone === null || keys.includes(gone) || !before.includes(gone)) return;
    focused.current = null;
    // Da vizinha mais próxima para cima.
    const above = before.slice(0, before.indexOf(gone)).reverse();
    const heading = headingAfter(section.current);

    const move = () => {
      const now = current.current;
      const neighbor = above.find((key) => now.includes(key));
      const next = now[neighbor === undefined ? 0 : now.indexOf(neighbor) + 1];
      const target =
        next === undefined
          ? heading
          : section.current?.querySelector<HTMLElement>(
              `li:not([inert]) [data-row="${next}"] button`,
            );
      target?.focus({ preventScroll: true });
    };

    stop.current?.();
    stop.current = null;
    const active = document.activeElement;
    const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
    if (dialog !== null) {
      // O sheet da ação ainda está aberto e prende o foco. Ao fechar ele o devolve à linha, que
      // não o aceita mais; se a pessoa já focou outra coisa, não se mexe.
      const closed = () => {
        stop.current = null;
        const now = document.activeElement;
        if (now === null || now === document.body || now.closest("[inert]") !== null) move();
      };
      dialog.addEventListener("close", closed, { once: true });
      stop.current = () => dialog.removeEventListener("close", closed);
      return;
    }
    if (active === null || active === document.body || active.closest("[inert]") !== null) move();
  });

  useEffect(() => () => stop.current?.(), []);

  return (event: FocusEvent) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-row]");
    focused.current = row?.dataset.row ?? null;
  };
}

/**
 * "Precisa de atenção": o que espera uma decisão, numa lista só, que some quando está em dia.
 *
 * Valores a confirmar vêm primeiro porque mudam o saldo; sem categoria e limites são uma linha
 * cada, senão uma importação grande tomaria a tela.
 */
export function AttentionList({
  state,
  pending,
  loose,
  atRisk,
  live,
  onConfirm,
  onClassify,
  onOpenBudgets,
}: AttentionListProps) {
  const [showAll, setShowAll] = useState(false);
  const section = useRef<HTMLElement>(null);

  const items: Item[] = [];
  for (const record of showAll ? pending : pending.slice(0, MAX_PENDING)) {
    items.push({ key: record.id, kind: "confirm", record });
  }
  if (!showAll && pending.length > MAX_PENDING) items.push({ key: "more", kind: "more" });
  if (loose.length > 0) items.push({ key: "uncategorized", kind: "uncategorized" });
  if (atRisk.length > 0) items.push({ key: "limits", kind: "limits" });
  const empty = items.length === 0;

  // Decidido no próprio render: um render sem a seção desmontaria a última linha antes de ela
  // recolher. Esvaziou sem ninguém ter feito nada (boot): some direto.
  const shown = useRef(false);
  const [, refresh] = useState(0);
  if (!empty) shown.current = true;
  else if (!live) shown.current = false;
  const held = empty && shown.current;
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => {
      shown.current = false;
      refresh((n) => n + 1);
    }, LEAVE_ROW_MS);
    return () => clearTimeout(timer);
  }, [held]);

  const keys = items.map((item) => item.key);
  const onFocusIn = useFocusAfterLeave(section, keys);

  if (!shown.current) return null;

  function row(item: Item) {
    const first = item === items[0];
    switch (item.kind) {
      case "confirm": {
        const { record } = item;
        const category = findCategory(state, record.categoryId);
        return (
          <Row
            first={first}
            tile={
              <IconTile
                icon={category?.icon ?? "receipt"}
                color={category?.color ?? null}
                size={38}
                iconSize={20}
              />
            }
            title={record.description}
            support={`${monthYearLabel(record.occurredOn.slice(0, 7))} · ~${brl(record.amountMinor)}`}
            action="Confirmar"
            label={`Confirmar ${record.description}`}
            onClick={() => onConfirm(record)}
          />
        );
      }
      case "more":
        return (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            class="hf-press relative flex min-h-12 w-full items-center text-left text-sm font-semibold
              text-accent-300 before:absolute before:inset-x-0 before:top-0 before:h-px
              before:bg-divider before:content-['']"
          >
            Ver todas as {pending.length}
          </button>
        );
      case "uncategorized": {
        const [only] = loose;
        const single = loose.length === 1 && only !== undefined;
        return (
          <Row
            data-testid="uncategorized-counter"
            first={first}
            tile={
              <span aria-hidden="true" class={`${ALERT_TILE} bg-warning/15 text-warning-fg`}>
                <Icon name="tag" size={20} />
              </span>
            }
            title={single ? only.description : `${loose.length} lançamentos sem categoria`}
            support={single ? `Sem categoria · ${brl(only.amountMinor)}` : "Classificar um a um"}
            action="Classificar"
            onClick={onClassify}
          />
        );
      }
      case "limits": {
        const over = atRisk.some((status) => status.level === "over");
        return (
          <Row
            data-testid="budget-alert"
            data-level={over ? "over" : "warning"}
            first={first}
            tile={
              // A gravidade não vive só na cor: o ícone muda e o título diz "passou".
              <span
                aria-hidden="true"
                class={`${ALERT_TILE} ${
                  over ? "bg-expense/15 text-danger-fg" : "bg-warning/15 text-warning-fg"
                }`}
              >
                <Icon name={over ? "warning-circle" : "warning"} size={20} />
              </span>
            }
            {...limitTexts(atRisk)}
            action="Ver"
            onClick={onOpenBudgets}
          />
        );
      }
    }
  }

  return (
    // A última linha leva o título e as margens junto: segurar só a linha deixaria o título
    // sumir de uma vez no fim, com o salto que a saída evita.
    <section
      ref={section}
      aria-labelledby={empty ? undefined : "attention-title"}
      data-testid="attention"
      data-open={empty ? "false" : "true"}
      inert={empty}
      onFocusIn={onFocusIn}
      class="hf-collapse"
    >
      <div class={empty ? "hf-collapse-body px-1" : "min-w-0"}>
        <h2 id="attention-title" class="pt-6 pb-2 text-[17px] font-semibold tracking-[-0.01em]">
          Precisa de atenção
        </h2>
        <LeavingList
          // No boot cada mudança remonta a lista, e lista recém-montada não anima.
          key={live ? "live" : keys.join()}
          items={items}
          keyOf={(item) => item.key}
          label="Pendências"
          class="rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]"
        >
          {(item) => <div data-row={item.key}>{row(item)}</div>}
        </LeavingList>
      </div>
    </section>
  );
}
