import type { ComponentChildren } from "preact";

export interface ProgressProps {
  steps: readonly string[];
  current: number;
  /** Maior etapa alcançável. Bloqueia avanço enquanto a etapa 1 não é válida. */
  maxReachable: number;
  onGo: (index: number) => void;
  /** Texto à direita de "N de M" (a edição mostra quem criou). */
  aside?: ComponentChildren;
  /**
   * @deprecated sem efeito desde a prancha: as duas variantes são iguais
   * (segmentos e "N de M"). Mantida só para os chamadores antigos compilarem.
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
  variant: _variant,
}: ProgressProps) {
  const total = steps.length;

  const bar = (
    <ol aria-label="Etapas" class="flex shrink-0 items-center gap-1.5">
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

  // Prancha: só os segmentos e "N de M" colado a eles, nas duas variantes. A
  // etapa e a próxima seguem acessíveis pelo nome de cada botão.
  return (
    <div class="flex items-center gap-1.5">
      {bar}
      {/* Contador nunca quebra: sem `whitespace-nowrap` o "1 de 3" virava "1 / de / 3" em 345 px. */}
      <span class="hf-num ml-1.5 shrink-0 text-xs font-semibold whitespace-nowrap text-muted">
        {current + 1} de {total}
      </span>
      {/* Só texto corta, e fora daqui: as setas moram aqui e não podem sair da linha. */}
      {aside ? (
        <span class="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-muted">{aside}</span>
      ) : null}
    </div>
  );
}
