import { useState } from "preact/hooks";
import { cardDebtMinor } from "../../domain/cards/open-bills";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { isAlive } from "../../domain/model/base";
import { MAX_MINOR, minorOf } from "../../domain/money/mask";
import { dayMonth } from "../../domain/projections/periods";
import { findUser } from "../../domain/projections/selectors";
import { adjustmentDate, availableBalance, listAdjustments } from "../../domain/reserves/balances";
import { Icon } from "../icons/icon";
import { describeError } from "../session/session";
import { authorLabel } from "../transactions/transaction-list";
import { AmountField } from "../ui/amount-field";
import { chipClass } from "../ui/chip";
import { LABEL } from "../ui/field";
import { HoldToDelete } from "../ui/hold-button";
import { signedBRL } from "../ui/money";
import { Segmented } from "../ui/segmented";
import { type StepContext, type StepProblem, StepSheet } from "../ui/step-sheet";
import { TenfoldNotice } from "../ui/tenfold-notice";
import { Toggle } from "../ui/toggle";

export interface AdjustBalanceSheetProps {
  /** Hoje em 'YYYY-MM-DD': o saldo conta só até aqui. */
  today: string;
  /** Visão da conta ativa: o saldo e os ajustes listados são os dela. */
  state: AppState;
  /** Grava o ajuste até este saldo (com sinal). Rejeitar mantém o sheet aberto. */
  onAdjust: (targetMinor: number) => Promise<unknown>;
  /** Exclui um ajuste feito antes; o saldo volta ao de antes dele. */
  onRemove: (id: Ulid) => Promise<void>;
  /** Perfil deste aparelho: o autor dele aparece como "Você". */
  currentUserId?: Ulid | null;
  onClose: () => void;
}

const STEPS = ["Saldo", "Prévia"] as const;

type Sign = "positive" | "negative";

const SIGN_OPTIONS = [
  { value: "positive", label: "Positivo" },
  { value: "negative", label: "Negativo" },
] as const;

/**
 * "Ajustar saldo": a pessoa digita quanto tem de verdade hoje e o app grava só a
 * diferença, como ajuste de saldo (nunca como receita ou despesa).
 *
 * O sinal é um segmentado e não um "−" no campo: o campo de dinheiro só aceita
 * dígitos. Pelo mesmo motivo ele não distingue "vazio" de "zero" (zeros à esquerda
 * somem), e quem tem saldo zero no banco precisa de um caminho explícito
 * ("Saldo zerado"), senão não teria como ajustar até zero.
 *
 * Os ajustes anteriores ficam na primeira etapa, cada um com a lixeira que exige
 * segurar: é o jeito de desfazer um ajuste errado sem sair do sheet.
 */
export function AdjustBalanceSheet({
  state,
  today,
  onAdjust,
  onRemove,
  currentUserId = null,
  onClose,
}: AdjustBalanceSheetProps) {
  const [digits, setDigits] = useState("");
  const [zeroed, setZeroed] = useState(false);
  const [sign, setSign] = useState<Sign>("positive");
  const [removeProblem, setRemoveProblem] = useState<string | null>(null);

  // Ligado de saída: o saldo que o banco mostra ainda não descontou o cartão, e gravá-lo
  // como disponível faria as compras do mês deixarem de pesar.
  const [discountCard, setDiscountCard] = useState(true);

  const current = availableBalance(state, today);
  const cardDebt = cardDebtMinor(state, today);
  const amount = minorOf(digits);
  const inAccount = amount === 0 ? 0 : sign === "negative" ? -amount : amount;
  const discount = discountCard ? cardDebt : 0;
  const target = inAccount - discount;
  const difference = target - current;
  const past = listAdjustments(state);
  // O autor só ajuda a entender a lista quando há mais de uma pessoa na casa: dois ajustes
  // para o mesmo alvo, feitos offline em aparelhos diferentes, somam as duas diferenças.
  // Autor nulo ou desconhecido não mostra nada.
  const shared = Object.values(state.users).filter((user) => isAlive(user)).length > 1;

  function typed(next: string) {
    setDigits(next);
    if (next !== "") setZeroed(false);
  }

  function zero() {
    setDigits("");
    setZeroed(!zeroed);
  }

  async function remove(id: Ulid) {
    setRemoveProblem(null);
    try {
      await onRemove(id);
    } catch (cause) {
      setRemoveProblem(`Não foi excluído. ${describeError(cause)}`);
    }
  }

  function validate(index: number): StepProblem | null {
    if (index === 0) {
      if (digits === "" && !zeroed) {
        return { field: "balance-amount", message: "Digite o saldo que você tem hoje" };
      }
      if (amount > MAX_MINOR) return { field: "balance-amount", message: "Valor acima do limite" };
    }
    return null;
  }

  function renderStep(step: string, { error }: StepContext) {
    if (step === "Saldo") {
      return (
        <>
          <p class="text-sm text-muted text-pretty">
            Quanto há na conta hoje, sem o que está nas reservas? O app guarda só a diferença como
            ajuste: ela não conta como receita nem despesa.
          </p>
          <div class="mt-4">
            <Segmented
              name="balance-sign"
              legend="Sinal do saldo"
              options={SIGN_OPTIONS}
              value={sign}
              onChange={setSign}
            />
          </div>
          <div class="mt-3">
            <AmountField
              id="balance-amount"
              digits={digits}
              onDigits={typed}
              error={error("balance-amount")}
            />
          </div>
          <div class="mt-3 flex justify-center">
            <label class={chipClass(zeroed)}>
              <input
                type="checkbox"
                checked={zeroed}
                onChange={zero}
                class="sr-only"
                aria-label="Saldo zerado"
              />
              Saldo zerado
            </label>
          </div>
          {cardDebt > 0 && (
            <div class="mt-4 rounded-2xl bg-surface-2 px-4 py-3">
              <Toggle
                label="Descontar o cartão a pagar"
                hint={`${signedBRL(cardDebt)} em compras que o banco ainda não cobrou`}
                checked={discountCard}
                onChange={setDiscountCard}
              />
            </div>
          )}
          <p class="hf-num mt-4 text-center text-[13px] text-muted">
            Saldo atual no app: {signedBRL(current)}
          </p>

          {past.length > 0 && (
            <div class="mt-5">
              <h3 class={LABEL}>Ajustes anteriores</h3>
              <ul aria-label="Ajustes anteriores" class="mt-1">
                {past.map((item) => {
                  const day = adjustmentDate(item);
                  const author = shared ? findUser(state, item.userId) : null;
                  return (
                    <li
                      key={item.id}
                      class="flex min-h-[56px] items-center gap-3 border-b border-divider py-2 last:border-b-0"
                    >
                      <span class="min-w-0 flex-1">
                        <span class="hf-num block text-[15px] font-semibold">
                          {signedBRL(item.amountMinor, "always")}
                        </span>
                        <span class="block text-[13px] text-muted">
                          {day === null ? "Sem data" : dayMonth(day)}
                          {author !== null && ` · ${authorLabel(author, currentUserId)}`}
                        </span>
                      </span>
                      <HoldToDelete
                        label={`Excluir ajuste de ${signedBRL(item.amountMinor, "always")}`}
                        onConfirm={() => void remove(item.id)}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      );
    }

    return (
      <>
        <div class="rounded-2xl bg-surface-2 px-3.5 py-3.5">
          <p class="text-[15px] font-medium text-pretty">
            Seu saldo vai de <span class="hf-num font-semibold">{signedBRL(current)}</span> para{" "}
            <span class="hf-num font-semibold">{signedBRL(target)}</span>
          </p>
          {discount > 0 && (
            <p data-testid="card-discount" class="hf-num mt-1 text-[13px] text-muted">
              {signedBRL(inAccount)} na conta, menos {signedBRL(discount)} do cartão
            </p>
          )}
        </div>
        <TenfoldNotice previousMinor={current} nextMinor={target} />
        <p class="mt-4 flex items-start gap-2.5 rounded-2xl bg-accent-900 px-3.5 py-3 text-sm text-accent-200 text-pretty">
          <Icon name="info" size={18} class="mt-px shrink-0" />
          <span>
            {difference === 0 ? (
              "Seu saldo já é esse. Nada será gravado."
            ) : (
              <>
                Será gravado um ajuste de{" "}
                <span class="hf-num font-medium">{signedBRL(difference, "always")}</span>. Não conta
                como receita nem despesa de nenhum mês.
              </>
            )}
          </span>
        </p>
      </>
    );
  }

  return (
    <StepSheet
      title="Ajustar saldo"
      steps={STEPS}
      validate={validate}
      liveProblem={removeProblem}
      renderStep={renderStep}
      finishLabel="Ajustar saldo"
      onFinish={async () => {
        // Diferença zero nem chega à store: não há o que gravar, e fechar é o desfecho.
        if (difference !== 0) await onAdjust(target);
      }}
      onClose={onClose}
    />
  );
}
