import { useMemo, useState } from "preact/hooks";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { NEUTRAL_TOKEN } from "../../domain/model/tokens";
import type { Transaction } from "../../domain/model/transaction";
import { dayMonth } from "../../domain/projections/periods";
import { findUser } from "../../domain/projections/selectors";
import { findSimilar, type SimilarQuery } from "../../domain/transactions/similar";
import { Icon } from "../icons/icon";
import { describeError, StaleRowsError } from "../session/session";
import { Button } from "../ui/button";
import { HINT } from "../ui/field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { signedBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { useSwipeNav } from "../ui/use-swipe-nav";
import { AuthorBadge, CheckMark, CircleTile } from "./pick-parts";

/** Tile da categoria atual do lançamento, com o selo de quem lançou. */
function Lead({ state, item }: { state: AppState; item: Transaction }) {
  const was = item.categoryId === null ? null : state.categories[item.categoryId];
  const author = findUser(state, item.userId);
  return (
    <span class="relative block shrink-0">
      <CircleTile icon={was?.icon ?? "receipt"} color={was?.color ?? NEUTRAL_TOKEN} />
      {author !== null && (
        <AuthorBadge name={author.name} color={author.color} avatar={author.avatar} />
      )}
    </span>
  );
}

const STEPS = ["Semelhantes", "Prévia"] as const;

export interface SimilarSheetProps {
  state: AppState;
  query: SimilarQuery;
  /** Grava a categoria nos lançamentos de uma vez; rejeita sem gravar nada se falhar. */
  onApply: (ids: Ulid[], categoryId: Ulid) => Promise<number>;
  onClose: () => void;
}

/**
 * "Aplicar às semelhantes": depois de reclassificar uma compra, oferece levar a
 * mesma categoria às outras da mesma loja. Duas etapas — marcar e conferir a
 * prévia — e só o botão final grava, num lote só (tudo ou nada).
 *
 * A lista vem do `state` vivo, não de uma foto: se o sync trouxer ou tirar um
 * lançamento com a folha aberta, a contagem acompanha. Quem já foi alterado
 * deixa de ser "semelhante" (já está na categoria) e sai sozinho.
 */
export function SimilarSheet({ state, query, onApply, onClose }: SimilarSheetProps) {
  const items = useMemo(() => findSimilar(state, query), [state, query]);
  // Começa tudo marcado: o usuário acabou de dizer que aquela loja é daquela
  // categoria. Nada grava antes de "Aplicar" na prévia.
  const [unpicked, setUnpicked] = useState<ReadonlySet<Ulid>>(new Set());
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const category = state.categories[query.categoryId] ?? null;
  const selected = items.filter((item) => !unpicked.has(item.id));
  // Desmarcar tudo rebaixa a etapa em vez de deixar a prévia vazia.
  const maxReachable = selected.length === 0 ? 0 : STEPS.length - 1;
  const current = Math.min(step, maxReachable);

  function goToIndex(index: number) {
    const next = Math.max(0, Math.min(index, maxReachable));
    setDir(next < current ? "back" : "next");
    setStep(next);
  }

  const swipe = useSwipeNav({
    screens: STEPS,
    screen: STEPS[current] ?? "Semelhantes",
    enabled: true,
    onChange: (id) => goToIndex(STEPS.indexOf(id)),
  });
  // O arraste do app inteiro mora no <main>, que contém este sheet.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  function toggle(id: Ulid) {
    setProblem(null);
    setUnpicked((currentSet) => {
      const next = new Set(currentSet);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function apply() {
    if (selected.length === 0 || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await onApply(
        selected.map((item) => item.id),
        query.categoryId,
      );
      onClose();
    } catch (cause) {
      // Lote tudo ou nada: nada foi alterado, a seleção fica para tentar de novo.
      setProblem(
        cause instanceof StaleRowsError
          ? "Nada foi alterado. Algum lançamento mudou em outra aba ou na sincronização. Volte e confira a lista."
          : `Nada foi alterado. ${describeError(cause)}`,
      );
    } finally {
      setBusy(false);
    }
  }

  const allPicked = items.length > 0 && selected.length === items.length;
  const count = (n: number) => `${n} ${n === 1 ? "lançamento" : "lançamentos"}`;

  return (
    <div class="flex flex-col">
      <SheetHeader title="Aplicar às semelhantes" onClose={onClose} />
      <p class="-mt-1 truncate text-sm text-muted">Parecidos com “{query.description}”</p>

      {items.length === 0 || category === null ? (
        <div class="mt-6">
          <h3 class="text-lg font-medium">Nada a alterar</h3>
          <p class={HINT}>Nenhum outro lançamento da mesma loja precisa mudar de categoria.</p>
          <div class="mt-5">
            <Button onClick={onClose}>Fechar</Button>
          </div>
        </div>
      ) : (
        <>
          <div class="mt-3">
            <Progress
              steps={STEPS}
              current={current}
              maxReachable={maxReachable}
              onGo={goToIndex}
            />
          </div>

          <div
            class="touch-pan-y"
            onPointerDown={stop(swipe.onPointerDown)}
            onPointerMove={stop(swipe.onPointerMove)}
            onPointerUp={stop(swipe.onPointerUp)}
            onPointerCancel={stop(swipe.onPointerCancel)}
            data-swiping={swipe["data-swiping"]}
            style={swipe.style}
          >
            <div key={current} data-dir={dir} class="hf-step mt-5">
              {current === 0 && (
                <>
                  <p class="flex items-center gap-2.5 rounded-2xl bg-warning/12 px-3.5 py-3 text-sm">
                    <Icon name="warning" size={18} class="shrink-0 text-warning" />
                    <span class="flex-1">
                      {items.length === 1 ? (
                        <>Outro lançamento</>
                      ) : (
                        <>Outros {count(items.length)}</>
                      )}{" "}
                      de <b>{query.description}</b> {items.length === 1 ? "não está" : "não estão"} em{" "}
                      <b>{category.name}</b>.
                    </span>
                  </p>
                  <div class="mt-3 flex items-center justify-between gap-3">
                    <p class="text-sm text-muted">
                      {selected.length} de {items.length} marcados
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setUnpicked(allPicked ? new Set(items.map((item) => item.id)) : new Set())
                      }
                      class="hf-press inline-flex min-h-11 items-center text-sm font-semibold text-accent-300"
                    >
                      {allPicked ? "Desmarcar todos" : "Marcar todos"}
                    </button>
                  </div>

                  <ul class="mt-1">
                    {items.map((item) => {
                      const income = item.kind === "income";
                      const was =
                        item.categoryId === null ? null : state.categories[item.categoryId];
                      return (
                        <li key={item.id} class="border-b border-divider last:border-b-0">
                          <label class="flex min-h-[60px] cursor-pointer items-center gap-3 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
                            <input
                              type="checkbox"
                              checked={!unpicked.has(item.id)}
                              onChange={() => toggle(item.id)}
                              aria-label={`Selecionar ${item.description} de ${dayMonth(item.occurredOn)}`}
                              class="sr-only"
                            />
                            <CheckMark checked={!unpicked.has(item.id)} />
                            <Lead state={state} item={item} />
                            <span class="min-w-0 flex-1">
                              <span class="block truncate text-[15px] font-medium">
                                {item.description}
                              </span>
                              <span class="mt-0.5 block truncate text-[13px] text-muted">
                                <span class="font-semibold text-warning-fg">
                                  {was?.name ?? "Sem categoria"}
                                </span>{" "}
                                · {dayMonth(item.occurredOn)}
                              </span>
                            </span>
                            <span
                              class={`hf-num shrink-0 text-[15px] font-semibold ${income ? "text-income-fg" : ""}`}
                            >
                              {signedBRL(income ? item.amountMinor : -item.amountMinor, "always")}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              {current === 1 && (
                <>
                  <div class="flex items-center gap-3 rounded-2xl bg-surface-2 p-3.5">
                    <CircleTile icon={category.icon} color={category.color} />
                    <p class="min-w-0 flex-1 text-sm">
                      {selected.length === 1
                        ? "1 lançamento passa para "
                        : `${selected.length} lançamentos passam para `}
                      <span class="font-medium text-fg">{category.name}</span>
                    </p>
                  </div>

                  <ul aria-label="Prévia" class="mt-3">
                    {selected.map((item) => {
                      const income = item.kind === "income";
                      return (
                        <li
                          key={item.id}
                          class="flex min-h-[60px] items-center gap-3 border-b border-divider py-3 last:border-b-0"
                        >
                          <span class="min-w-0 flex-1">
                            <span class="block truncate text-[15px] font-medium">
                              {item.description}
                            </span>
                            <span class="mt-0.5 block truncate text-[13px] text-muted">
                              {dayMonth(item.occurredOn)} · → {category.name}
                            </span>
                          </span>
                          <span
                            class={`hf-num shrink-0 text-[15px] font-semibold ${income ? "text-income-fg" : ""}`}
                          >
                            {signedBRL(income ? item.amountMinor : -item.amountMinor, "always")}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {problem !== null && (
                    <p role="alert" class="mt-4 text-sm text-danger-fg">
                      {problem}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          <SheetFooter>
            {current === 0 ? (
              <Button variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
            ) : (
              <FooterBack
                compact={current === STEPS.length - 1}
                onClick={() => goToIndex(current - 1)}
              />
            )}
            {current < STEPS.length - 1 ? (
              <Button
                key="avancar"
                class="flex-1"
                disabled={current >= maxReachable}
                onClick={() => goToIndex(current + 1)}
              >
                Continuar
              </Button>
            ) : (
              <Button
                key="aplicar"
                icon="check"
                iconSide="left"
                class="flex-1"
                disabled={busy}
                onClick={apply}
              >
                Aplicar categoria
              </Button>
            )}
          </SheetFooter>
        </>
      )}
    </div>
  );
}
