import type { BudgetLevel } from "../../domain/budgets/status";
import { Icon } from "../icons/icon";
import { GrowFill } from "./grow-fill";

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
      ? `Passou do limite: ${percent}% usado`
      : level === "warning"
        ? `Perto do limite: ${percent}% usado`
        : `${percent}% do limite usada`;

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
      <GrowFill share={Math.min(1, Math.max(0, ratio))} class={FILL[level]} />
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

  // Sinal que não depende de cor: o ícone acompanha a barra no nível de atenção. O invólucro é o
  // mesmo em todo nível: trocá-lo remontaria a barra, e ela pularia para o tamanho novo.
  return (
    <div class="flex items-center gap-1.5">
      <div class="min-w-0 flex-1">{bar}</div>
      {level === "warning" && (
        <span class="text-warning-fg">
          <Icon name="warning-circle" size={14} />
        </span>
      )}
    </div>
  );
}
