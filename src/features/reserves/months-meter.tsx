import { goalMarkerAt, METER_SEGMENTS, meterFractions } from "../../domain/reserves/goals";
import { GrowFill } from "../ui/grow-fill";

export interface MonthsMeterProps {
  /** Meses cobertos agora (já sem a parte removida). */
  months: number;
  /** Meses que uma retirada em edição tiraria; desenhados na cor de despesa. */
  removedMonths?: number;
  height: 8 | 10 | 14;
  /** Estado vazio (2f): só o contorno, sem preenchimento. */
  dashed?: boolean;
}

const pct = (fraction: number) => `${Math.round(fraction * 100)}%`;

/**
 * Oito segmentos, um por mês de cobertura. Decorativo: o texto de cobertura (ex.: "3,9 meses")
 * ao lado (ou o `role="img"` do cartão) é o que o leitor de tela lê, então a grade inteira sai da árvore.
 */
export function MonthsMeter({ months, removedMonths, height, dashed = false }: MonthsMeterProps) {
  // Com `removedMonths` é a simulação da retirada, que muda a cada tecla: aí nada cresce.
  const live = removedMonths === undefined;
  const kept = meterFractions(months);
  // O removido de cada segmento é a diferença entre cobrir (meses + removido) e cobrir
  // meses; calcular por segmento evita a parte removida vazar para o vizinho.
  const total = meterFractions(months + (removedMonths ?? 0));

  return (
    <div class={`grid grid-cols-8 ${dashed ? "gap-1.5" : "gap-[3px]"}`} aria-hidden="true">
      {kept.map((fraction, i) => {
        const removed = Math.max(0, (total[i] ?? 0) - fraction);
        return (
          <span
            key={i}
            data-segment
            class={
              dashed
                ? "relative overflow-hidden rounded-[4px] border border-dashed border-divider"
                : "relative overflow-hidden rounded-[4px] bg-surface-3"
            }
            style={{ height: `${height}px` }}
          >
            {dashed ? null : (
              <>
                <span data-fill class="absolute inset-0">
                  <GrowFill
                    share={Math.round(fraction * 100) / 100}
                    class="rounded-none bg-accent"
                    live={live}
                  />
                </span>
                {removed > 0 ? (
                  <span
                    data-removed
                    class="absolute inset-y-0 bg-danger"
                    style={{ left: pct(fraction), width: pct(removed) }}
                  />
                ) : null}
              </>
            )}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Rótulo e traço da meta sobre o medidor (dentro de um pai `relative` com
 * `pt-[22px]`). A meta acima de 8 meses fica presa na ponta: o medidor só tem
 * 8 segmentos, e o número exato vai no `aria-label` do pai (`goalAriaLabel`).
 */
export function MeterGoal({ multiple, compact = false }: { multiple: number; compact?: boolean }) {
  const left = `${goalMarkerAt(multiple) * 100}%`;
  return (
    <>
      <span
        aria-hidden="true"
        data-goal-label
        class={`absolute top-0 text-[11px] font-bold whitespace-nowrap text-accent-300 ${
          multiple > METER_SEGMENTS ? "-translate-x-full" : "-translate-x-1/2"
        }`}
        style={{ left }}
      >
        meta {multiple}
      </span>
      <span
        aria-hidden="true"
        data-goal-line
        class={`absolute top-4 w-0.5 -translate-x-1/2 rounded-[1px] bg-fg ${
          compact ? "bottom-0" : "bottom-[18px]"
        }`}
        style={{ left }}
      />
    </>
  );
}

/** Texto acessível do medidor: a meta de 12 meses não cabe na régua, então o número vai por extenso. */
export function goalAriaLabel(coveredText: string, multiple: number): string {
  return `${coveredText} meses guardados, meta: ${multiple} meses`;
}
