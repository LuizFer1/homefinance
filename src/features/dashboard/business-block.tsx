import type { CapitalByKind } from "../../domain/projections/business";
import type { Totals } from "../../domain/projections/selectors";
import { brl, FitAmount, MINUS, Money } from "../ui/money";
import { Block } from "./parts";

export interface BusinessBlockProps {
  /** Receitas, despesas e resultado do mês: o mesmo `monthComparison` do card do saldo. */
  month: Totals;
  capital: CapitalByKind;
  /** Saldo devedor total das dívidas vivas. */
  debtMinor: number;
  /** Nome do mês do seletor ("novembro"), para o título "Resultado de novembro". */
  monthName?: string;
  /** Variação do resultado contra o mês anterior no mesmo dia; `null` sem base. */
  changePercent?: number | null;
  /** Mês anterior abreviado ("out"), para "+12% vs. out". */
  previousMonthShort?: string;
  /** Abre a tela Negócio, onde se cadastram bens e dívidas. Sem ele, sem botão. */
  onOpen?: () => void;
}

function Row({
  label,
  minor,
  testId,
  strong = false,
}: {
  label: string;
  minor: number;
  testId: string;
  strong?: boolean;
}) {
  return (
    <div class="flex items-baseline justify-between gap-3">
      <dt class={strong ? "font-medium" : "text-on-highlight-muted"}>{label}</dt>
      <dd data-testid={testId} class="hf-num font-medium">
        {brl(minor)}
      </dd>
    </div>
  );
}

/**
 * Chip "hoje" do título dos quadros de patrimônio: capital e dívidas são o saldo de agora, não
 * do mês do seletor. Sem ele, sob "agosto" eles pareciam valores de agosto (indicadores §4
 * problema 6). Um só, no título: um por quadro estourava a metade de 360 px e o segundo
 * "hoje" invadia o vizinho.
 */
function TodayChip({ testId }: { testId: string }) {
  return (
    <span
      data-testid={testId}
      class="shrink-0 rounded-full bg-white/34 px-2 py-0.5 text-[11px] font-medium"
    >
      hoje
    </span>
  );
}

/**
 * Bloco "Negócio" do Resumo da conta comercial: o resultado do mês e o patrimônio do
 * negócio num card só. O resultado vem só de lançamentos; o capital e as dívidas vêm
 * de bens e dívidas, que nunca entram em receita nem em despesa — por isso as duas
 * metades são rotuladas à parte, e as de patrimônio dizem "hoje". Mesmos números do
 * painel do hub.
 */
export function BusinessBlock({
  month,
  capital,
  debtMinor,
  monthName,
  changePercent = null,
  previousMonthShort = "",
  onOpen,
}: BusinessBlockProps) {
  return (
    <Block title="Negócio">
      <section
        aria-label="Resultado e patrimônio do negócio"
        class="rounded-[24px] bg-highlight p-5 text-on-highlight"
      >
        <h3 class="text-sm font-medium text-on-highlight-muted">
          {monthName === undefined ? "Resultado do mês" : `Resultado de ${monthName}`}
        </h3>
        <p class="mt-2 flex flex-wrap items-center gap-2.5">
          <Money
            minor={month.balanceMinor}
            size={32}
            testId="business-result"
            unitClass="text-on-highlight-muted"
          />
          {changePercent !== null && previousMonthShort !== "" && (
            <span
              data-testid="business-change"
              class="inline-flex h-7 items-center rounded-full bg-white/45 px-2.5 text-xs font-semibold whitespace-nowrap"
            >
              {changePercent > 0 ? "+" : changePercent < 0 ? MINUS : ""}
              {Math.abs(changePercent)}% vs. {previousMonthShort}
            </span>
          )}
        </p>
        <h3 class="mt-4 flex items-center gap-1.5 text-xs font-medium text-on-highlight-muted">
          Patrimônio <TodayChip testId="business-today" />
        </h3>
        <div class="mt-2 grid grid-cols-2 gap-2.5">
          <div class="min-w-0 rounded-2xl bg-white/34 px-3.5 py-3">
            <p class="min-w-0 text-xs leading-snug text-on-highlight-muted">O que o negócio tem</p>
            <FitAmount
              minor={capital.totalMinor}
              size={18}
              testId="business-capital"
              class="mt-1 font-semibold"
            />
          </div>
          <div class="min-w-0 rounded-2xl bg-white/34 px-3.5 py-3">
            <p class="min-w-0 text-xs leading-snug text-on-highlight-muted">O que deve</p>
            <FitAmount
              minor={debtMinor}
              size={18}
              testId="business-debt"
              class="mt-1 font-semibold"
            />
          </div>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-3">
          <div>
            <p class="flex items-center gap-2 text-xs text-on-highlight-muted">
              <span aria-hidden="true" class="size-2 rounded-full bg-on-highlight/60" />
              Receitas
            </p>
            <p data-testid="business-income" class="hf-num mt-1 text-base font-medium">
              {brl(month.incomeMinor)}
            </p>
          </div>
          <div>
            <p class="flex items-center gap-2 text-xs text-on-highlight-muted">
              <span aria-hidden="true" class="size-2 rounded-full bg-on-highlight" />
              Despesas
            </p>
            <p data-testid="business-expense" class="hf-num mt-1 text-base font-medium">
              {brl(month.expenseMinor)}
            </p>
          </div>
        </div>

        <div aria-hidden="true" class="mt-4 h-px bg-on-highlight/15" />
        <dl class="mt-3 space-y-2 text-sm">
          <Row label="Investimentos" minor={capital.investmentMinor} testId="business-investment" />
          <Row label="Estoque" minor={capital.inventoryMinor} testId="business-inventory" />
          <Row label="Equipamentos" minor={capital.equipmentMinor} testId="business-equipment" />
        </dl>
        <p class="mt-3 text-xs leading-normal text-on-highlight-muted text-pretty">
          Investimentos, estoque, equipamentos e dívidas não contam como receita nem despesa.
        </p>
        {onOpen !== undefined && (
          <button
            type="button"
            onClick={onOpen}
            class="hf-press mt-4 inline-flex h-11 items-center justify-center rounded-full
              bg-on-highlight px-5 text-sm font-semibold text-highlight"
          >
            Ver bens e dívidas
          </button>
        )}
      </section>
    </Block>
  );
}
