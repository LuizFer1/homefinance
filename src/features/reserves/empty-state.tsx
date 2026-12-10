import { useState } from "preact/hooks";
import type { EmergencyMultiple } from "../../domain/model/reserve";
import { ESSENTIAL_CATEGORY_NAMES } from "../../domain/model/reserve";
import { minorOf } from "../../domain/money/mask";
import { Button } from "../ui/button";
import { HINT } from "../ui/field";
import { EmergencyGoalCard } from "./emergency-goal-card";
import { MonthsMeter } from "./months-meter";

export interface EmptyStateProps {
  /** Custo essencial pelos lançamentos; null quando o histórico não dá para calcular. */
  costMinor: number | null;
  onCreateEmergency: (multiple: EmergencyMultiple, essentialOverrideMinor: number | null) => void;
  onCreateGoal: () => void;
  /** Conta comercial: o texto e a pergunta do custo são os do negócio, não os da casa. */
  business?: boolean;
  /** Existe um mês fechado com lançamento: sem ele o custo não sai dos lançamentos. */
  hasClosedMonth?: boolean;
  /**
   * Nomes das categorias essenciais que a conta ativa de fato tem. No negócio só
   * parte das cinco padrão existe (a conta comercial não tem Moradia nem Saúde):
   * listar as cinco diria que o custo vem de categorias que ele nem tem.
   */
  essentialNames?: readonly string[];
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

/** "Moradia, Alimentação, Transporte, Contas e Saúde". */
const ESSENTIAL_LIST = `${ESSENTIAL_CATEGORY_NAMES.slice(0, -1).join(", ")} e ${
  ESSENTIAL_CATEGORY_NAMES[ESSENTIAL_CATEGORY_NAMES.length - 1]
}`;

/**
 * De onde vem (ou por que falta) o custo essencial. A conta é a de
 * `domain/reserves/essential.ts`; aqui ela só é dita, para quem vê o campo à mão
 * não achar que o app esqueceu os lançamentos.
 */
export function costBasis(
  costMinor: number | null,
  business: boolean,
  hasClosedMonth: boolean,
  essentialNames: readonly string[] = [],
): string {
  if (business) {
    if (costMinor !== null) {
      return `Calculamos pelo que o negócio gastou em ${joinNames(essentialNames)} nos meses já fechados; o mês atual fica de fora.`;
    }
    const ask =
      "Informe quanto o negócio gasta por mês para funcionar (aluguel, fornecedores, folha).";
    // Os mesmos motivos da casa, só que com as categorias que o negócio realmente tem.
    if (essentialNames.length === 0) {
      return `${ask} O negócio ainda não tem uma categoria de gasto essencial (como Contas), então não dá para calcular pelos lançamentos.`;
    }
    return hasClosedMonth
      ? `${ask} Não há gastos do negócio em ${joinNames(essentialNames)} nos meses já fechados.`
      : `${ask} Só meses fechados entram na conta, e ainda não há um mês fechado com gastos em ${joinNames(essentialNames)}.`;
  }
  if (costMinor !== null) {
    return `Calculamos pelo que você gastou em ${ESSENTIAL_LIST} nos meses já fechados; o mês atual fica de fora.`;
  }
  return hasClosedMonth
    ? `Não há gastos em ${ESSENTIAL_LIST} nos meses já fechados, então digite o valor.`
    : `Só meses fechados entram na conta, e ainda não há um mês fechado com gastos em ${ESSENTIAL_LIST}, então digite o valor.`;
}

/** Estado vazio (2f): convida a criar a emergência antes de qualquer caixinha. */
export function EmptyState({
  costMinor,
  onCreateEmergency,
  onCreateGoal,
  business = false,
  hasClosedMonth = false,
  essentialNames = [],
}: EmptyStateProps) {
  const [multiple, setMultiple] = useState<EmergencyMultiple>(6);
  const [digits, setDigits] = useState("");
  // Com histórico o campo nem existe: assim nunca se grava um override que
  // contradiga os lançamentos. Sem histórico, o custo vem só do campo.
  const cost = costMinor ?? minorOf(digits);
  const ready = cost > 0;
  const basis = costBasis(costMinor, business, hasClosedMonth, essentialNames);

  return (
    <div class="mt-10">
      <MonthsMeter months={0} height={14} dashed />
      {/* A régua sem título parecia enfeite: ela mede quantos meses de gasto essencial estão guardados. */}
      <p class="hf-label mt-2">Meses de gasto essencial guardados</p>
      <div class="mt-1 flex justify-between text-[11px] text-muted">
        <span>0 meses</span>
        <span>6 meses</span>
      </div>

      <h2 class="mt-7 text-xl font-bold tracking-[-0.01em]">Comece pela reserva de emergência</h2>
      <p class="mt-1.5 text-sm leading-normal text-muted text-pretty">
        {business
          ? "É o dinheiro que segura o negócio num imprevisto — equipamento quebrado, imposto atrasado, um mês de vendas fracas. O comum é guardar de 3 a 6 meses do que o negócio gasta para funcionar."
          : "É o dinheiro que segura um imprevisto — conserto, saúde, um mês sem renda. O comum é guardar de 3 a 6 meses do que você gasta com o essencial."}
      </p>

      <EmergencyGoalCard
        costMinor={costMinor}
        digits={digits}
        onDigits={setDigits}
        costLabel={
          business
            ? "Quanto o negócio gasta por mês para funcionar?"
            : "Quanto você gasta com o essencial por mês?"
        }
        costHint={costMinor === null ? basis : undefined}
        multiple={multiple}
        onMultiple={setMultiple}
      />

      {costMinor !== null && <p class={HINT}>{basis}</p>}

      <Button
        icon="lifebuoy"
        iconSide="left"
        class="mt-[18px] w-full"
        disabled={!ready}
        onClick={() => onCreateEmergency(multiple, costMinor === null ? cost : null)}
      >
        Criar reserva de emergência
      </Button>
      <button
        type="button"
        onClick={onCreateGoal}
        class="hf-press mt-1.5 h-11 w-full text-sm font-semibold text-accent-300"
      >
        Criar só uma caixinha
      </button>
    </div>
  );
}
