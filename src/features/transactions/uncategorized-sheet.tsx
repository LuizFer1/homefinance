import { useMemo, useState } from "preact/hooks";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { Transaction } from "../../domain/model/transaction";
import { dayMonth } from "../../domain/projections/periods";
import { listCategories, listTransactions } from "../../domain/projections/selectors";
import { suggestionsFor, uncategorized } from "../../domain/projections/uncategorized";
import { describeError } from "../session/session";
import { Button } from "../ui/button";
import { HINT, LABEL } from "../ui/field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { signedBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { SummaryChip } from "../ui/summary-chip";
import { CategoryChip, CheckMark, CircleTile, DashedTile } from "./pick-parts";

const STEPS = ["Lançamentos", "Categoria", "Prévia"] as const;

export interface UncategorizedSheetProps {
  state: AppState;
  /** Grava a categoria nos lançamentos de uma vez; rejeita se nada foi gravado. */
  onApply: (ids: Ulid[], categoryId: Ulid) => Promise<number>;
  onClose: () => void;
  /**
   * Restringe a fila a estes lançamentos (o Classificar do resumo da importação
   * só mostra o que acabou de entrar). Ausente, vale a fila inteira.
   */
  ids?: readonly Ulid[];
}

/**
 * Fila do que ficou sem categoria, em três etapas: marcar, escolher a categoria e
 * conferir a prévia antes de gravar.
 *
 * A sugestão (a mesma da importação de PDF, pelo histórico) só **pré-seleciona**
 * o campo de categoria quando todos os marcados concordam. Nunca é aplicada
 * sozinha: o usuário confirma com "Aplicar categoria".
 */
export function UncategorizedSheet({ state, onApply, onClose, ids }: UncategorizedSheetProps) {
  const items = useMemo(() => {
    const queue = uncategorized(listTransactions(state), state);
    if (ids === undefined) return queue;
    const only = new Set<Ulid>(ids);
    return queue.filter((item) => only.has(item.id));
  }, [state, ids]);
  const suggestions = useMemo(() => suggestionsFor(items, state), [items, state]);
  const [picked, setPicked] = useState<ReadonlySet<Ulid>>(new Set());
  const [chosen, setChosen] = useState<Ulid | null>(null);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const selected = items.filter((item) => picked.has(item.id));
  // Os marcados podem misturar receita e despesa: só vale a categoria que serve
  // aos dois lados (as `both`), senão o app gravaria "Salário" numa despesa.
  const kinds = new Set(selected.map((item) => item.kind));
  const categories = listCategories(state).filter((category) =>
    [...kinds].every((kind) => category.kind === kind || category.kind === "both"),
  );

  const suggested = new Set(selected.map((item) => suggestions.get(item.id) ?? null));
  const common = suggested.size === 1 ? ([...suggested][0] ?? null) : null;
  const value =
    chosen !== null && categories.some((category) => category.id === chosen)
      ? chosen
      : common !== null && categories.some((category) => category.id === common)
        ? common
        : "";

  function toggle(item: Transaction) {
    setProblem(null);
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  async function apply() {
    if (value === "" || selected.length === 0 || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await onApply(
        selected.map((item) => item.id),
        value,
      );
      // Quem foi classificado sai da fila sozinho (o `state` muda); só se limpa
      // a seleção e a categoria escolhida.
      setPicked(new Set());
      setChosen(null);
      setStep(0);
    } catch (cause) {
      // Nada foi gravado (o lote é tudo ou nada): a seleção fica para tentar de novo.
      setProblem(`Nada foi alterado. ${describeError(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  const allPicked = items.length > 0 && selected.length === items.length;
  const chosenCategory = value === "" ? null : (state.categories[value] ?? null);

  // Desmarcar tudo (ou a categoria deixar de servir) rebaixa a etapa em vez de
  // deixar a prévia mostrando o que não vale mais.
  const maxReachable = selected.length === 0 ? 0 : chosenCategory === null ? 1 : 2;
  const current = Math.min(step, maxReachable);

  function goTo(index: number) {
    const next = Math.max(0, Math.min(index, maxReachable));
    setDir(next < current ? "back" : "next");
    setStep(next);
  }

  return (
    <div class="flex flex-col">
      <SheetHeader title="Classificar" onClose={onClose} />
      <p class="-mt-1 text-sm text-muted">Lançamentos sem categoria</p>

      {items.length === 0 ? (
        <>
          <div class="mt-6">
            <h3 class="text-lg font-medium">Tudo classificado</h3>
            <p class={HINT}>Nenhum lançamento está sem categoria.</p>
          </div>
          {/* No rodapé, como em toda etapa: um "Fechar" solto no corpo deixava o sheet meio vazio. */}
          <SheetFooter>
            <Button class="flex-1" onClick={onClose}>
              Fechar
            </Button>
          </SheetFooter>
        </>
      ) : (
        <>
          <div class="mt-3">
            <Progress steps={STEPS} current={current} maxReachable={maxReachable} onGo={goTo} />
          </div>

          <div key={current} data-dir={dir} class="hf-step mt-5">
            {current === 0 && (
              <>
                <div class="flex items-center justify-between gap-3">
                  <p class="text-sm text-muted">
                    {items.length} {items.length === 1 ? "lançamento" : "lançamentos"}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setPicked(allPicked ? new Set() : new Set(items.map((item) => item.id)))
                    }
                    class="hf-press inline-flex min-h-11 items-center text-sm font-semibold text-accent-300"
                  >
                    {allPicked ? "Desmarcar todos" : "Marcar todos"}
                  </button>
                </div>

                <ul class="mt-1">
                  {items.map((item) => {
                    const suggestion = suggestions.get(item.id);
                    const suggestionName =
                      suggestion === undefined ? null : state.categories[suggestion]?.name;
                    const income = item.kind === "income";
                    return (
                      <li key={item.id} class="border-b border-divider last:border-b-0">
                        <label class="flex min-h-[60px] cursor-pointer items-center gap-3 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
                          <input
                            type="checkbox"
                            checked={picked.has(item.id)}
                            onChange={() => toggle(item)}
                            aria-label={`Selecionar ${item.description}`}
                            class="sr-only"
                          />
                          <CheckMark checked={picked.has(item.id)} />
                          <DashedTile />
                          <span class="min-w-0 flex-1">
                            {/* Duas linhas: "Uber viagem …" três vezes não diz qual é qual. */}
                            <span class="line-clamp-2 text-[15px] font-medium break-words">
                              {item.description}
                            </span>
                            <span class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-muted">
                              <span class="shrink-0 whitespace-nowrap">
                                {dayMonth(item.occurredOn)}
                              </span>
                              {suggestionName != null && (
                                <span
                                  data-testid="suggestion-chip"
                                  title={`Sugestão: ${suggestionName}`}
                                  class="max-w-full truncate rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium text-fg"
                                >
                                  → {suggestionName}
                                </span>
                              )}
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
                <SummaryChip
                  title={`${selected.length} ${selected.length === 1 ? "lançamento marcado" : "lançamentos marcados"}`}
                />
                <fieldset class="mt-4">
                  <legend class={LABEL}>Categoria para os marcados</legend>
                  {categories.length === 0 ? (
                    <p class="mt-2 rounded-2xl bg-surface-2 px-3.5 py-3 text-sm text-muted">
                      Nenhuma categoria serve a receitas e despesas juntas. Volte e marque só um
                      tipo.
                    </p>
                  ) : (
                    <>
                      {/* Sem a dica, a lista curta (só "Ambos") parecia categorias sumidas. */}
                      {kinds.size > 1 && (
                        <p data-testid="mixed-kinds-hint" class={HINT}>
                          Você marcou receita e despesa: só aparecem categorias que servem aos dois.
                        </p>
                      )}
                      <div class="mt-2 flex flex-wrap gap-2">
                        {categories.map((category) => (
                          <CategoryChip
                            key={category.id}
                            group="uncategorized-category"
                            name={category.name}
                            icon={category.icon}
                            color={category.color}
                            checked={value === category.id}
                            onSelect={() => setChosen(category.id)}
                          />
                        ))}
                      </div>
                    </>
                  )}
                  {common !== null && value === common && chosen === null && (
                    <p class={HINT}>Sugerida pelo seu histórico. Confirme para aplicar.</p>
                  )}
                </fieldset>
              </>
            )}

            {current === 2 && chosenCategory !== null && (
              <>
                <div class="flex items-center gap-3 rounded-2xl bg-surface-2 p-3.5">
                  <CircleTile icon={chosenCategory.icon} color={chosenCategory.color} />
                  <p class="min-w-0 flex-1 text-sm">
                    {selected.length === 1
                      ? "1 lançamento passa para "
                      : `${selected.length} lançamentos passam para `}
                    <span class="font-medium text-fg">{chosenCategory.name}</span>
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
                          <span class="line-clamp-2 text-[15px] font-medium break-words">
                            {item.description}
                          </span>
                          <span class="mt-0.5 line-clamp-2 text-[13px] text-muted break-words">
                            {dayMonth(item.occurredOn)} · → {chosenCategory.name}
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

          <SheetFooter>
            {current === 0 ? (
              <Button variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
            ) : (
              <FooterBack compact={current === 2} onClick={() => goTo(current - 1)} />
            )}
            {current < 2 ? (
              <Button
                key="avancar"
                class="flex-1"
                disabled={current >= maxReachable}
                onClick={() => goTo(current + 1)}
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
