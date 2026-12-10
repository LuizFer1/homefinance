import { useState } from "preact/hooks";
import { debtAmountsProblem, isPositiveMinor, MAX_NAME } from "../../domain/business/rules";
import type { Debt } from "../../domain/model/debt";
import { minorOf } from "../../domain/money/mask";
import { dayLabel } from "../../domain/projections/periods";
import { MoneyField, TextField } from "../business/fields";
import { RowTile } from "../business/row-tile";
import { DateButton } from "../ui/date-field";
import { HINT } from "../ui/field";
import { brl } from "../ui/money";
import { type StepProblem, StepSheet } from "../ui/step-sheet";
import { SummaryChip } from "../ui/summary-chip";
import { Toggle } from "../ui/toggle";
import type { DebtInput } from "./store";

const STEPS = ["Dívida", "Valores", "Prévia"] as const;

export interface DebtSheetProps {
  /** Dívida em edição, ou nula para uma nova. */
  editing: Debt | null;
  today: string;
  /** Grava; rejeitar mantém o sheet aberto com o motivo. */
  onSubmit: (input: DebtInput) => Promise<unknown>;
  /** Só na edição. */
  onDelete?: () => Promise<unknown>;
  onClose: () => void;
}

/**
 * Cadastro e edição de uma dívida do negócio em três etapas: nome e credor, valores
 * (original, saldo atual e vencimento opcional) e a prévia. O saldo não pode passar
 * do valor original — não há juros calculados aqui, então um saldo maior quase
 * sempre é erro de digitação. Zero vale: a dívida quitada fica no cadastro, e a pessoa a
 * marca em "Já quitada" em vez de saber que campo vazio quer dizer quitada.
 */
export function DebtSheet({ editing, today, onSubmit, onDelete, onClose }: DebtSheetProps) {
  const [name, setName] = useState(editing?.name ?? "");
  const [creditor, setCreditor] = useState(editing?.creditor ?? "");
  const [principalDigits, setPrincipalDigits] = useState(
    editing === null ? "" : String(editing.principalMinor),
  );
  // `null`: dívida nova cujo saldo ainda acompanha o valor original (quem acaba de
  // contrair a dívida deve tudo). Mexer no campo solta o acompanhamento; campo vazio
  // depois disso é saldo zero (quitada) — o campo de dinheiro não digita "0", ele
  // normaliza para vazio, então campo vazio segue sendo lido como quitada (dívida gravada
  // assim por uma versão anterior, ou apagada à mão); o interruptor "Já quitada" é o caminho
  // à vista para dizer isso.
  const [balanceTyped, setBalanceTyped] = useState<string | null>(
    editing === null ? null : editing.balanceMinor === 0 ? "" : String(editing.balanceMinor),
  );
  const [paid, setPaid] = useState(editing !== null && editing.balanceMinor === 0);
  const [hasDue, setHasDue] = useState(editing?.dueOn != null);
  const [dueOn, setDueOn] = useState(editing?.dueOn ?? today);

  const trimmed = name.trim();
  const trimmedCreditor = creditor.trim();
  const balanceDigits = paid ? "" : (balanceTyped ?? principalDigits);
  const principalMinor = minorOf(principalDigits);
  const balanceMinor = minorOf(balanceDigits);
  const amountsProblem = debtAmountsProblem(principalMinor, balanceMinor);
  // Aviso enquanto digita só para o erro de ordem: valor original ainda vazio não é erro ainda.
  const orderProblem = principalMinor > 0 && balanceMinor > principalMinor ? amountsProblem : null;

  function validate(index: number): StepProblem | null {
    if (index === 0 && trimmed === "") {
      return { field: "debt-name", message: "Informe o nome da dívida." };
    }
    if (index === 1 && amountsProblem !== null) {
      // Valor original inválido é o campo de cima; o resto (saldo) é o de baixo.
      const field = isPositiveMinor(principalMinor) ? "debt-balance" : "debt-principal";
      return { field, message: amountsProblem };
    }
    return null;
  }

  const input: DebtInput = {
    name: trimmed,
    creditor: trimmedCreditor === "" ? null : trimmedCreditor,
    principalMinor,
    balanceMinor,
    dueOn: hasDue ? dueOn : null,
  };

  return (
    <StepSheet
      title={editing === null ? "Nova dívida" : "Editar dívida"}
      steps={STEPS}
      validate={validate}
      finishLabel="Salvar dívida"
      onFinish={() => onSubmit(input)}
      onDelete={onDelete}
      deleteLabel="Excluir dívida"
      onClose={onClose}
      renderStep={(step, { error }) => (
        <>
          {step === "Dívida" && (
            <div class="space-y-5">
              <TextField
                id="debt-name"
                label="Nome da dívida"
                icon="pencil-simple"
                value={name}
                onValue={setName}
                error={error("debt-name")}
                maxLength={MAX_NAME}
                placeholder="Financiamento do forno, Empréstimo…"
              />
              <TextField
                id="debt-creditor"
                label="Com quem"
                icon="storefront"
                value={creditor}
                onValue={setCreditor}
                maxLength={MAX_NAME}
                placeholder="Banco, fornecedor, pessoa…"
              />
              <p class={HINT}>
                Dívidas ficam à parte: pagar uma não é despesa do mês, a menos que você lance o
                pagamento como despesa.
              </p>
            </div>
          )}

          {step === "Valores" && (
            <div class="space-y-5">
              <MoneyField
                id="debt-principal"
                label="Valor original"
                digits={principalDigits}
                onDigits={setPrincipalDigits}
                error={error("debt-principal")}
              />
              <Toggle
                checked={paid}
                onChange={(checked) => {
                  setPaid(checked);
                  // Desmarcar volta o saldo a acompanhar o valor original: sem isto, a dívida
                  // gravada com saldo zero continuaria zerada com o interruptor desligado.
                  if (!checked) setBalanceTyped(null);
                }}
                label="Já quitada"
                hint="O saldo fica em zero e a dívida continua no cadastro."
              />
              {!paid && (
                <>
                  <MoneyField
                    id="debt-balance"
                    label="Saldo atual"
                    digits={balanceDigits}
                    onDigits={setBalanceTyped}
                    // Saldo maior que o original avisa enquanto digita, sob o próprio campo.
                    error={orderProblem ?? error("debt-balance")}
                  />
                  <p class={HINT}>
                    O saldo é o que ainda falta pagar e começa igual ao valor original.
                  </p>
                </>
              )}
              <Toggle
                checked={hasDue}
                onChange={setHasDue}
                label="Tem data de vencimento"
                hint="Opcional: sem data, a dívida aparece no fim da lista."
              />
              {hasDue && (
                <DateButton
                  id="debt-due"
                  label="Vencimento"
                  value={dueOn}
                  today={today}
                  onChange={setDueOn}
                />
              )}
            </div>
          )}

          {step === "Prévia" && (
            <>
              <SummaryChip
                leading={<RowTile icon="bank" size={32} />}
                title={trimmed}
                context={trimmedCreditor === "" ? undefined : trimmedCreditor}
                trailing={brl(balanceMinor)}
                wrap
              />
              <p class={HINT}>
                {balanceMinor === 0 ? "Já quitada. " : ""}Saldo de {brl(balanceMinor)} sobre{" "}
                {brl(principalMinor)} originais.{" "}
                {hasDue ? `Vence: ${dayLabel(dueOn, today)}.` : "Sem vencimento."} Entra nas dívidas
                totais do negócio e não muda receitas, despesas nem o resultado do mês.
              </p>
            </>
          )}
        </>
      )}
    />
  );
}
