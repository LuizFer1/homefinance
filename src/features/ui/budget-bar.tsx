import type { BudgetLevel } from "../../domain/budgets/status";
import { Icon } from "../icons/icon";

export interface BudgetBarProps {
  /** `gasto / meta`, sem teto: acima de 1 é meta estourada. */
  ratio: number;
  level: BudgetLevel;
  /** Nome acessível: "Meta de Alimentação". */
  label: string;
  /** `lg` para a meta em destaque; marca onde ficava o limite quando estourou. */
  size?: "sm" | "lg";
}

const FILL: Record<BudgetLevel, string> = {
  ok: "bg-accent",
  warning: "bg-accent",
  over: "bg-warning",
};

/**
 * Barra de uso de uma meta.
 *
 * Passar de 100% é informação, não erro: a barra enche e muda para a cor de
 * despesa, e o texto ao lado diz quanto passou — nada aqui bloqueia o gasto. O
 * `aria-valuetext` carrega só a porcentagem, nunca o valor em reais, para o
 * leitor de tela não ler o que "Ocultar valores" esconde.
 */
export function BudgetBar({ ratio, level, label, size = "sm" }: BudgetBarProps) {
  // `floor`, e não `round`: 99,6% não pode ser lido como "100%" enquanto a meta
  // ainda não foi atingida.
  const percent = Math.floor(ratio * 100);
  const text =
    level === "over"
      ? `Meta estourada: ${percent}% usado`
      : level === "warning"
        ? `Perto da meta: ${percent}% usado`
        : `${percent}% da meta usada`;

  const bar = (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, percent)}
      aria-valuetext={text}
      class={`relative w-full overflow-hidden rounded-full bg-surface-2 ${
        size === "lg" ? "h-2.5" : "h-1.5"
      }`}
    >
      <div
        class={`h-full rounded-full transition-[width] duration-300 ${FILL[level]}`}
        style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
      />
      {/*
        Estourou: a barra já está cheia e não mostraria onde o limite passou. O traço
        fica na fração `1/ratio` do total gasto, que é onde a meta terminava.
      */}
      {size === "lg" && level === "over" && ratio > 1 && (
        <div
          aria-hidden="true"
          data-testid="limit-marker"
          class="absolute inset-y-0 w-0.5 bg-fg"
          style={{ left: `${100 / ratio}%` }}
        />
      )}
    </div>
  );

  if (level !== "warning") return bar;
  // Sinal que não depende de cor: o ícone acompanha a barra no nível de atenção.
  return (
    <div class="flex items-center gap-1.5">
      <div class="min-w-0 flex-1">{bar}</div>
      <span class="text-warning-fg" data-testid="budget-warning-icon">
        <Icon name="warning-circle" size={12} />
      </span>
    </div>
  );
}
