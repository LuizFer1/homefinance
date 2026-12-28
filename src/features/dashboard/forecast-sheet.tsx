import { type Forecast, roundToTens, zeroAllowance } from "../../domain/projections/forecast";
import { Icon } from "../icons/icon";
import { wholeBRL } from "../ui/money";
import { ListSheet } from "./list-sheet";

/**
 * "Vão faltar ~R$ 960". O sinal sai do valor já arredondado à dezena, então "~R$ 0" nunca
 * aparece. Faltar é atenção (`warning`), não erro: ainda dá tempo de mudar. A pista da linha
 * de "Ver mais" e a frase do sheet nascem daqui, para as duas nunca discordarem.
 */
function outcome(forecast: Forecast): { short: string; tone: string; down: boolean } {
  const rounded = roundToTens(forecast.expectedSurplusMinor);
  if (rounded < 0) {
    return { short: `Vão faltar ~${wholeBRL(-rounded)}`, tone: "text-warning", down: true };
  }
  if (rounded > 0) {
    return { short: `Vão sobrar ~${wholeBRL(rounded)}`, tone: "text-income-fg", down: false };
  }
  return { short: "Deve fechar perto do zero", tone: "text-muted", down: false };
}

/** Pista na linha de "Ver mais": quem não abre o sheet também fica sabendo que vai faltar. */
export function ForecastHint({ forecast }: { forecast: Forecast }) {
  const { short, tone, down } = outcome(forecast);
  return (
    <span data-testid="forecast-hint" class={down ? tone : "text-muted"}>
      {short}
    </span>
  );
}

/**
 * O que a taxa de poupança projetada quer dizer, em português: o "~−64%" parecia erro de
 * digitação (til e menos empilhados) e não dizia 64% de quê. Negativa = gastaria a mais
 * do que ganha; positiva = guardaria uma parte do que ganha.
 */
function paceSentence(rate: number): string {
  if (rate < 0) return `No ritmo atual você gastaria ${Math.abs(rate)}% a mais do que ganha`;
  if (rate === 0) return "No ritmo atual você gastaria tudo o que ganha";
  return `No ritmo atual você guardaria ${rate}% do que ganha`;
}

/**
 * "Vão faltar ~R$ 960 no fim do mês, se continuar no ritmo atual". Com gasto único fora da
 * média, a frase diz de onde vem a conta: "(sem contar R$ 3.099 de gastos únicos)".
 */
function ForecastLine({ forecast }: { forecast: Forecast }) {
  const { short, tone, down } = outcome(forecast);
  const when = short.startsWith("Vão") ? " no fim do mês" : "";
  const oneOff =
    forecast.oneOffMinor > 0
      ? ` (sem contar ${wholeBRL(forecast.oneOffMinor)} de gastos únicos)`
      : "";
  return (
    <p
      data-testid="forecast-line"
      class={`flex items-start gap-2 text-[17px] leading-snug font-semibold ${tone}`}
    >
      <Icon name={down ? "trend-down" : "trend-up"} size={20} class="mt-0.5 shrink-0" />
      <span class="text-pretty">{`${short}${when}, se continuar no ritmo atual${oneOff}`}</span>
    </p>
  );
}

/**
 * "Para fechar no zero ~R$ 30 por dia até o dia 30" e a média avulsa que a previsão
 * usa. A média diz "do dia a dia (avulso)" e não "variável": a recorrência de valor
 * variável fica fora dela (entra pela estimativa), e o "variável" de "Para onde foi"
 * a inclui — o mesmo nome para dois números diferentes confundiria.
 */
function ZeroBox({ forecast }: { forecast: Forecast }) {
  const allowance = zeroAllowance(forecast);
  return (
    <div data-testid="zero-box" class="mt-4 rounded-2xl bg-surface-2 px-3.5 py-3 text-sm">
      {allowance !== null && (
        <p class="text-pretty">
          {allowance > 0
            ? `Para fechar no zero: ~${wholeBRL(allowance)} por dia até o dia ${forecast.daysInMonth}`
            : "As contas que ainda vêm já passam do saldo do mês"}
        </p>
      )}
      <p class={`text-muted text-pretty ${allowance !== null ? "mt-1" : ""}`}>
        Sua média até aqui: ~{wholeBRL(forecast.casualDailyMinor)} por dia no gasto do dia a dia
        (avulso{forecast.oneOffMinor > 0 ? ", sem os gastos únicos" : ""})
      </p>
    </div>
  );
}

export interface ForecastSheetProps {
  open: boolean;
  /** `null` fora do mês corrente e até o dia 5: aí nem a linha que abre o sheet existe. */
  forecast: Forecast | null;
  /** O mês já tem receita: sem ela não há "% do que ganha". */
  hasIncome: boolean;
  note: string;
  onClose: () => void;
}

/** "Previsão do mês": como o mês fecha se continuar assim, e quanto dá para gastar por dia. */
export function ForecastSheet({ open, forecast, hasIncome, note, onClose }: ForecastSheetProps) {
  return (
    <ListSheet
      open={open && forecast !== null}
      title="Previsão do mês"
      note={note}
      onClose={onClose}
    >
      {forecast !== null && (
        <>
          <ForecastLine forecast={forecast} />
          {hasIncome && forecast.expectedSavingsRate !== null && (
            <p data-testid="savings-pace" class="mt-2 text-sm text-muted text-pretty">
              {paceSentence(forecast.expectedSavingsRate)}
            </p>
          )}
          <ZeroBox forecast={forecast} />
        </>
      )}
    </ListSheet>
  );
}
