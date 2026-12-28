import type { ComponentChildren } from "preact";
import { SAVINGS_TARGET_PERCENT, savingsRate } from "../../domain/projections/forecast";
import type { CashbackSummary, MonthComparison } from "../../domain/projections/insights";
import { monthLabelShort } from "../../domain/projections/periods";
import { Icon } from "../icons/icon";
import { brl, MINUS, Money } from "../ui/money";
import { SavedText } from "../ui/saved-line";
import { CARD, monthWord } from "./parts";

export interface SummaryCardProps {
  month: string;
  /** O mês escolhido é o corrente: diz até onde vai e não compara com o normal. */
  isCurrent: boolean;
  comparison: MonthComparison;
  /** Dia até onde o mês já aconteceu. */
  cutoff: number;
  /**
   * Quanto dos totais do mês corrente tem data depois de hoje (`futureDated`).
   * Com valor, a linha avisa em vez de dizer "Parcial · até hoje", que contradiria os totais.
   */
  future: { incomeMinor: number; expenseMinor: number };
  /** Líquido guardado nas reservas no mês (`savedInMonth`); negativo = saiu. */
  savedMinor: number;
  cashback: CashbackSummary;
}

/**
 * Cabeçalho de card: ícone em círculo de 32px, título e um aside à direita.
 *
 * O título encolhe com reticências (`min-w-0 truncate`) e o aside nunca quebra nem
 * encolhe (`shrink-0 whitespace-nowrap`): antes o título era `whitespace-nowrap` sem
 * `truncate` e vazava por cima do aside em 360 px ("Resumo do mês" sob o chip
 * "Parcial"). O `flex-wrap` leva o aside para a linha de baixo quando o título inteiro
 * não deixa lugar para ele; só um título que sozinho passa da largura vira reticências.
 */
export function CardHeader({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children?: ComponentChildren;
}) {
  return (
    <div class="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2">
          <Icon name={icon} size={16} />
        </span>
        <h3 data-testid="card-title" class="min-w-0 truncate text-base font-semibold">
          {title}
        </h3>
      </div>
      {children !== undefined && children !== null && children !== false && (
        <div data-testid="card-aside" class="ml-auto shrink-0 whitespace-nowrap">
          {children}
        </div>
      )}
    </div>
  );
}

/** Porcentagem com o menos tipográfico: "−27%". */
function percentText(value: number): string {
  return value < 0 ? `${MINUS}${Math.abs(value)}%` : `${value}%`;
}

/** Só despesa, a frase é a mesma do Início; com receita, diz qual número é qual. */
function futureText({ incomeMinor, expenseMinor }: SummaryCardProps["future"]): string | null {
  if (incomeMinor === 0 && expenseMinor === 0) return null;
  if (incomeMinor === 0) return `Inclui ${brl(expenseMinor)} com data futura`;
  if (expenseMinor === 0) return `Inclui ${brl(incomeMinor)} a entrar, com data futura`;
  return `Inclui ${brl(incomeMinor)} a entrar e ${brl(expenseMinor)} a sair, com data futura`;
}

/**
 * "Sobra de dezembro": só o que já aconteceu no mês. O valor grande, entrou e saiu, e em
 * linhas miúdas o que dá contexto a ele. A previsão fica fora de propósito (é uma linha de
 * "Ver mais"): presente e futuro no mesmo card se misturavam.
 */
export function SummaryCard({
  month,
  isCurrent,
  comparison,
  cutoff,
  future,
  savedMinor,
  cashback,
}: SummaryCardProps) {
  const summary = comparison.current;
  // Só mês fechado compara: parcial contra mês inteiro enganava.
  const delta = isCurrent ? null : comparison.deltaMinor;
  const up = delta !== null && delta >= 0;
  const rate = savingsRate(summary.incomeMinor, summary.expenseMinor);

  return (
    <section aria-label="Sobra do mês" class={CARD}>
      <h2 class="text-sm text-muted">Sobra de {monthWord(month)}</h2>
      <p class="mt-1">
        <Money
          minor={summary.balanceMinor}
          size={36}
          testId="dashboard-balance"
          class={summary.balanceMinor < 0 ? "text-expense-fg" : ""}
        />
      </p>
      <dl class="mt-3 flex flex-wrap gap-x-7 gap-y-2">
        <div>
          <dt class="text-[13px] text-muted">Entrou</dt>
          <dd data-testid="total-income" class="hf-num text-[15px] font-semibold text-income-fg">
            {brl(summary.incomeMinor)}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted">Saiu</dt>
          <dd data-testid="total-expense" class="hf-num text-[15px] font-semibold">
            {brl(summary.expenseMinor)}
          </dd>
        </div>
      </dl>
      <p class="sr-only">
        {comparison.count} {comparison.count === 1 ? "lançamento" : "lançamentos"} no mês.
      </p>

      <div class="mt-3 space-y-1 text-[13px] text-muted text-pretty empty:hidden">
        {/* Os totais somam o mês inteiro; com data futura dentro deles "até hoje" mentiria. */}
        {isCurrent && (
          <p data-testid="partial-chip" class="hf-num">
            {futureText(future) ?? `Parcial · até ${cutoff} ${monthLabelShort(month)}`}
          </p>
        )}
        {delta !== null && (
          <p
            data-testid="normal-delta"
            class={`flex items-center gap-1.5 ${up ? "text-income-fg" : "text-expense-fg"}`}
          >
            <Icon name={up ? "trend-up" : "trend-down"} size={14} class="shrink-0" />
            {delta === 0
              ? "Igual ao seu normal"
              : `${brl(Math.abs(delta))} a ${up ? "mais" : "menos"} que o seu normal`}
          </p>
        )}
        {/* Sem receita não há "% da renda". */}
        {rate !== null && (
          <p data-testid="savings-rate">
            Taxa de poupança{" "}
            <strong class="hf-num font-semibold text-fg">{percentText(rate)}</strong> no mês · alvo:{" "}
            {SAVINGS_TARGET_PERCENT}% da renda
          </p>
        )}
        {/*
          Guardar não é despesa, então não abate a taxa: ela já é parte do que sobrou. A
          linha só diz para onde foi (ou de onde veio) uma parte; líquido zero some.
        */}
        {savedMinor !== 0 && (
          <p data-testid="reserves-line">
            <SavedText minor={savedMinor} />
          </p>
        )}
        {/* Só com cashback de verdade: "R$ 0,00 de cashback" diria que nada aconteceu. */}
        {cashback.totalMinor > 0 && (
          <p data-testid="cashback-line" class="hf-num">
            {brl(cashback.totalMinor)} de cashback
            {cashback.purchases > 0 &&
              ` · ${cashback.purchases} ${
                cashback.purchases === 1 ? "compra" : "compras"
              } no crédito e débito`}
          </p>
        )}
      </div>
    </section>
  );
}
