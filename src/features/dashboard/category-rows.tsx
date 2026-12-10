import type { BudgetLevel, BudgetStatus } from "../../domain/budgets/status";
import type { CategoryNormal } from "../../domain/projections/category-normal";
import type { CategoryShare } from "../../domain/projections/insights";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { brl } from "../ui/money";
import { IconTile } from "../ui/tile";

/** Uma categoria do mês com a meta dela, quando existe. */
export interface CategoryRow extends CategoryShare {
  budget: BudgetStatus | null;
  /** Passou do "seu normal" (+25% e R$ 50); `null` quando não. */
  aboveNormal: CategoryNormal | null;
}

/**
 * "N% do limite": a estourada vira "N% · passou do limite" com ícone e warning (o mesmo
 * verbo do Início e do Orçamento, para o estado ter um nome só); perto do limite (nível
 * `warning`) vira "N% · perto do limite" em `warning-fg`; abaixo disso é só informação. Só a porcentagem, para "Ocultar valores" não ter o que esconder.
 */
function MetaText({ level, used }: { level: BudgetLevel; used: number }) {
  const over = level === "over";
  // Perto da meta (nível `warning`) leva o texto de aviso em `warning-fg`, sem ícone.
  const near = level === "warning";
  return (
    <span
      class={`inline-flex items-center gap-1 ${
        over
          ? "font-semibold text-warning"
          : near
            ? "font-medium text-warning-fg"
            : "font-normal text-muted"
      }`}
    >
      {over && <Icon name="warning" size={12} />}
      {over
        ? `${used}% · passou do limite`
        : near
          ? `${used}% · perto do limite`
          : `${used}% do limite`}
    </span>
  );
}

/** Linhas sempre visíveis no bloco; o resto fica atrás de "Ver todas". */
export const TOP_CATEGORIES = 5;

/**
 * Junta o gasto por categoria com as metas. As duas projeções somam do mesmo
 * jeito (ver `budgetReport`), então o valor da linha e o uso da meta não
 * discordam. "Sem categoria" (`id` nulo) nunca tem meta. `aboveNormal` vem de
 * `categoriesAboveNormal`, com a mesma chave da linha.
 */
export function withBudgets(
  categories: CategoryShare[],
  budgets: BudgetStatus[],
  aboveNormal: ReadonlyMap<string | null, CategoryNormal> = new Map(),
): CategoryRow[] {
  const byCategory = new Map(budgets.map((row) => [row.category.id, row]));
  return categories.map((row) => ({
    ...row,
    budget: row.id === null ? null : (byCategory.get(row.id) ?? null),
    aboveNormal: aboveNormal.get(row.id) ?? null,
  }));
}

/**
 * As maiores, mais as que estão fora delas com meta em atenção ou estourada:
 * uma categoria pequena que passou do limite é justamente o que a tela não
 * pode esconder atrás de um toque.
 */
export function visibleRows(rows: CategoryRow[]): CategoryRow[] {
  return rows.filter(
    (row, index) => index < TOP_CATEGORIES || (row.budget !== null && row.budget.level !== "ok"),
  );
}

const PERCENT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Uma cor só para todas: o tile já identifica a categoria; a cor da barra é estado. */
const FILL: Record<BudgetLevel, string> = {
  ok: "bg-chart-neutral",
  warning: "bg-warning",
  over: "bg-expense",
};

/**
 * Categorias do mês, com a meta fundida na linha.
 *
 * Todas as barras dividem **uma** escala, senão o traço do limite de uma linha
 * não seria comparável ao da outra e a barra viraria só um enfeite de
 * porcentagem. A escala é `scaleMinor`, as entradas recorrentes do mês: assim a
 * barra responde "quanto da minha renda fixa foi para isto", e não só "quanto
 * isto pesa perto da maior categoria" — medida que mudava de linha para linha
 * e do bloco para o sheet, conforme o que estivesse na lista.
 *
 * Sem entrada recorrente no mês (`scaleMinor` zero) não há renda para servir de
 * régua; a escala volta a ser o maior gasto ou o maior limite entre as linhas
 * mostradas, para a tela não ficar sem barra. Gasto ou limite acima da renda
 * trava em 100%: o trilho é a renda inteira, e nada vaza dele.
 *
 * Com meta, a barra é um `progressbar` com o mesmo texto da `BudgetBar`: só a
 * porcentagem, nunca reais, para o leitor de tela não ler o que "Ocultar
 * valores" esconde.
 */
export function CategoryRows({
  rows,
  scaleMinor,
  variant = "card",
}: {
  rows: CategoryRow[];
  scaleMinor: number;
  /** `list` é a lista inteira do sheet: sem barra, com a fatia e a meta na linha de baixo. */
  variant?: "card" | "list";
}) {
  const scale =
    scaleMinor > 0
      ? scaleMinor
      : Math.max(1, ...rows.map((row) => Math.max(row.amountMinor, row.budget?.limitMinor ?? 0)));
  // Multiplica antes de dividir: 7000 / 100000 * 100 dá 7,000000000000001 em ponto flutuante.
  const percentOf = (amountMinor: number) => Math.min(100, (amountMinor * 100) / scale);

  const hasLimit = variant === "card" && rows.some((row) => row.budget !== null);

  return (
    <>
      <ul>
        {rows.map((row, index) => {
          const budget = row.budget;
          // `floor`, como na `BudgetBar`: 99,6% não pode ser lido como meta atingida.
          const used = budget === null ? 0 : Math.floor(budget.usedRatio * 100);
          return (
            <li
              key={row.id ?? "sem-categoria"}
              data-testid={`category-row-${row.id ?? "none"}`}
              class={`min-h-[60px] py-3 ${index > 0 ? "border-t border-divider" : ""}`}
            >
              <div class="flex items-center gap-3">
                <IconTile
                  icon={row.icon}
                  color={row.color}
                  size={36}
                  iconSize={18}
                  shape="circle"
                />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[15px] font-medium">{row.name}</span>
                  {row.aboveNormal !== null && (
                    <span data-testid="above-normal" class="block text-xs text-warning">
                      ↑ {row.aboveNormal.changePercent}% do normal
                    </span>
                  )}
                  {variant === "list" && (
                    <span class="hf-num block text-xs text-muted">
                      {PERCENT.format(row.share * 100)}% do mês
                      {budget !== null && (
                        <>
                          {" · "}
                          <MetaText level={budget.level} used={used} />
                        </>
                      )}
                    </span>
                  )}
                  {variant === "card" && budget !== null && (
                    <span class="hf-num block text-xs">
                      <MetaText level={budget.level} used={used} />
                    </span>
                  )}
                </span>
                {/*
                Só o valor à direita. A fatia do mês ("34%") convivia com o uso do limite
                ("94% · perto do limite") e eram duas porcentagens sem dizer de quê; a fatia
                fica no sheet "Todas as categorias" (variante `list`).
              */}
                <span class="hf-num text-right text-[15px] font-semibold">
                  {brl(row.amountMinor)}
                </span>
              </div>
              {variant === "card" && (
                <div
                  class="relative mt-1 ml-12 h-3"
                  {...(budget === null
                    ? { "aria-hidden": true }
                    : {
                        role: "progressbar",
                        "aria-label": `Limite de ${row.name}`,
                        "aria-valuemin": 0,
                        "aria-valuemax": 100,
                        "aria-valuenow": Math.min(100, used),
                        "aria-valuetext":
                          budget.level === "over"
                            ? `Passou do limite: ${used}% usado`
                            : `${used}% do limite usada`,
                      })}
                >
                  <div class="absolute inset-x-0 top-1 h-1 overflow-hidden rounded-full bg-surface-2">
                    <div
                      data-testid="category-fill"
                      class={`h-full rounded-full ${FILL[budget?.level ?? "ok"]}`}
                      // Piso de 2%: uma categoria pequena ao lado de uma grande sumiria da barra.
                      style={{ width: `${Math.max(2, percentOf(row.amountMinor))}%` }}
                    />
                  </div>
                  {budget !== null && (
                    <span
                      data-testid="category-limit"
                      aria-hidden="true"
                      class="absolute inset-y-0 -translate-x-1/2 border-l-2 border-dotted border-fg/80"
                      style={{ left: `${percentOf(budget.limitMinor)}%` }}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {/* O traço pontilhado na barra é o limite da categoria; sem a legenda ninguém adivinha. */}
      {hasLimit && (
        <p data-testid="limit-legend" class="mt-1 text-xs text-muted">
          O traço na barra marca o limite da categoria
        </p>
      )}
    </>
  );
}

/**
 * Barra empilhada de 12px com a fatia de cada categoria na cor `tag-*` dela. Decorativa:
 * os valores estão nas linhas logo abaixo, então fica fora da árvore de acessibilidade.
 */
export function CategoryStack({ rows }: { rows: CategoryShare[] }) {
  const total = rows.reduce((sum, row) => sum + row.amountMinor, 0);
  if (total <= 0) return null;
  // As maiores têm cor própria; o resto vira um segmento neutro só, para a barra não
  // virar uma fila de fatias minúsculas.
  const top = rows.slice(0, TOP_CATEGORIES);
  const restMinor = rows.slice(TOP_CATEGORIES).reduce((sum, row) => sum + row.amountMinor, 0);
  const segments = [
    ...top.map((row) => ({
      key: row.id ?? "sem-categoria",
      minor: row.amountMinor,
      color: cssVarForToken(row.color),
    })),
    ...(restMinor > 0
      ? [{ key: "outras", minor: restMinor, color: "var(--color-chart-neutral)" }]
      : []),
  ];
  return (
    <div aria-hidden="true" class="flex h-3 w-full gap-0.5 overflow-hidden rounded-full">
      {segments.map((segment) => (
        <span
          key={segment.key}
          style={{ width: `${(segment.minor * 100) / total}%`, backgroundColor: segment.color }}
        />
      ))}
    </div>
  );
}
