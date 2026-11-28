import type { ComponentChildren } from "preact";

export interface ProgressProps {
  steps: readonly string[];
  current: number;
  /** Maior etapa alcançável. Bloqueia avanço enquanto a etapa 1 não é válida. */
  maxReachable: number;
  onGo: (index: number) => void;
  /** Substitui o "Próximo: …" da direita (a edição mostra quem criou). */
  aside?: ComponentChildren;
  /**
   * `detail` mostra a linha "Etapa · passo X de N"; `count` só "X de N" à
   * direita dos segmentos (onboarding).
   */
  variant?: "detail" | "count";
}

/**
 * Barra de progresso do assistente: N cápsulas de 6px.
 *
 * Largura 20px; a atual alarga para 32px em `accent`, sem brilho. Concluídas em
 * `accent-700`, futuras em `surface-3`. Cada segmento é um botão com o nome da
 * etapa: dá para voltar direto a "Dados" do passo 4, e o alvo de toque tem 44px
 * de altura mesmo com o risco de 6px — a altura mora no botão, não no desenho.
 */
export function Progress({
  steps,
  current,
  maxReachable,
  onGo,
  aside,
  variant = "detail",
}: ProgressProps) {
  const total = steps.length;
  const next = steps[current + 1];

  const bar = (
    <ol aria-label="Etapas" class="flex flex-1 items-center gap-1.5">
      {steps.map((label, index) => {
        const reachable = index <= maxReachable;
        const done = index < current;
        const active = index === current;

        return (
          <li key={label} class="flex">
            <button
              type="button"
              aria-label={label}
              aria-current={active ? "step" : undefined}
              disabled={!reachable}
              onClick={() => onGo(index)}
              class="-my-3 flex h-11 cursor-pointer items-center disabled:cursor-not-allowed"
            >
              <span
                class={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                  active ? "w-8 bg-accent" : `w-5 ${done ? "bg-accent-700" : "bg-surface-3"}`
                }`}
              />
            </button>
          </li>
        );
      })}
    </ol>
  );

  if (variant === "count") {
    return (
      <div class="flex items-center gap-3">
        {bar}
        <span class="hf-num text-xs text-fg/60">
          {current + 1} de {total}
        </span>
      </div>
    );
  }

  return (
    <div>
      <div class="flex">{bar}</div>
      <div class="mt-3 flex items-center justify-between gap-3 text-xs text-fg/60">
        <span class="min-w-0 truncate">
          <span class="font-medium text-fg">{steps[current]}</span> · passo {current + 1} de {total}
        </span>
        <span class="flex min-w-0 shrink-0 items-center gap-1.5">
          {aside ?? (next === undefined ? "Último passo" : `Próximo: ${next}`)}
        </span>
      </div>
    </div>
  );
}
