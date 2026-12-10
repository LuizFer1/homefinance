import { useState } from "preact/hooks";
import { isPositiveMinor, MAX_NAME } from "../../domain/business/rules";
import { ASSET_KINDS, type Asset, type AssetKind } from "../../domain/model/asset";
import { minorOf } from "../../domain/money/mask";
import { dayLabel } from "../../domain/projections/periods";
import { MoneyField, TextField } from "../business/fields";
import { assetKindMeta, isAssetKind } from "../business/kinds";
import { RowTile } from "../business/row-tile";
import { RadioChip } from "../ui/chip";
import { DateChips } from "../ui/date-field";
import { FIELD_ERROR, HINT, LABEL } from "../ui/field";
import { fieldErrorId } from "../ui/form-field";
import { brl } from "../ui/money";
import { type StepProblem, StepSheet } from "../ui/step-sheet";
import { SummaryChip } from "../ui/summary-chip";
import type { AssetInput } from "./store";

const STEPS = ["Nome", "Tipo e valor", "Prévia"] as const;

export interface AssetSheetProps {
  /** Bem em edição, ou nulo para um novo. */
  editing: Asset | null;
  today: string;
  /** Grava; rejeitar mantém o sheet aberto com o motivo. */
  onSubmit: (input: AssetInput) => Promise<unknown>;
  /** Só na edição. */
  onDelete?: () => Promise<unknown>;
  onClose: () => void;
}

const KIND_OPTIONS = ASSET_KINDS.map((kind) => ({
  value: kind,
  label: assetKindMeta(kind).label,
  icon: assetKindMeta(kind).icon,
}));

/**
 * Cadastro e edição de um bem do negócio em três etapas: nome, tipo, valor e data (a data
 * serve só para ordenar a lista, então não ganha uma etapa inteira) e a prévia do que será
 * salvo. A edição reaproveita o mesmo sheet, com a lixeira que exige segurar.
 */
export function AssetSheet({ editing, today, onSubmit, onDelete, onClose }: AssetSheetProps) {
  const [name, setName] = useState(editing?.name ?? "");
  // Bem novo nasce sem tipo marcado: um padrão ("Investimento") era salvo sem a pessoa
  // escolher, e o notebook do teste virou investimento. Tipo gravado por uma versão futura não
  // existe nas opções: na edição cai no primeiro em vez de deixar o campo sem seleção.
  const [kind, setKind] = useState<AssetKind | null>(
    editing === null
      ? null
      : isAssetKind(editing.kind)
        ? editing.kind
        : (ASSET_KINDS[0] ?? "investment"),
  );
  const [digits, setDigits] = useState(editing === null ? "" : String(editing.valueMinor));
  const [acquiredOn, setAcquiredOn] = useState(editing?.acquiredOn ?? today);

  const trimmed = name.trim();
  const valueMinor = minorOf(digits);
  const meta = assetKindMeta(kind ?? ASSET_KINDS[0]);

  function validate(index: number): StepProblem | null {
    if (index === 0 && trimmed === "") {
      return { field: "asset-name", message: "Informe o nome do bem." };
    }
    if (index === 1 && kind === null) {
      return { field: "asset-kind", message: "Escolha o tipo do bem." };
    }
    if (index === 1 && !isPositiveMinor(valueMinor)) {
      return { field: "asset-value", message: "Informe o valor do bem." };
    }
    return null;
  }

  return (
    <StepSheet
      title={editing === null ? "Novo bem" : "Editar bem"}
      steps={STEPS}
      validate={validate}
      finishLabel="Salvar bem"
      onFinish={() =>
        onSubmit({ kind: kind ?? ASSET_KINDS[0], name: trimmed, valueMinor, acquiredOn })
      }
      onDelete={onDelete}
      deleteLabel="Excluir bem"
      onClose={onClose}
      renderStep={(step, { error }) => (
        <>
          {step === "Nome" && (
            <>
              <TextField
                id="asset-name"
                label="Nome do bem"
                icon="pencil-simple"
                value={name}
                onValue={setName}
                error={error("asset-name")}
                maxLength={MAX_NAME}
                placeholder="Forno industrial, Farinha, CDB…"
              />
              <p class={HINT}>
                Bens são o que o negócio tem: dinheiro aplicado, mercadoria parada e máquinas. Não
                contam como receita nem como despesa.
              </p>
            </>
          )}

          {step === "Tipo e valor" && (
            <div class="space-y-5">
              <fieldset
                id="asset-kind"
                tabIndex={-1}
                aria-label="Tipo do bem"
                aria-invalid={error("asset-kind") !== null ? "true" : undefined}
                aria-describedby={
                  error("asset-kind") !== null ? fieldErrorId("asset-kind") : undefined
                }
                class="outline-none"
              >
                <legend class={LABEL}>Tipo</legend>
                <div class="mt-2 flex flex-wrap gap-2">
                  {KIND_OPTIONS.map((option) => (
                    <RadioChip
                      key={option.value}
                      name="asset-kind"
                      value={option.value}
                      checked={kind === option.value}
                      onSelect={() => setKind(option.value)}
                    >
                      {option.label}
                    </RadioChip>
                  ))}
                </div>
                {error("asset-kind") !== null && (
                  <p id={fieldErrorId("asset-kind")} role="alert" class={FIELD_ERROR}>
                    {error("asset-kind")}
                  </p>
                )}
              </fieldset>
              <MoneyField
                id="asset-value"
                label="Valor atual"
                digits={digits}
                onDigits={setDigits}
                error={error("asset-value")}
              />
              <div>
                <DateChips value={acquiredOn} today={today} onChange={setAcquiredOn} />
                <p class={HINT}>
                  Quando o negócio adquiriu ou aplicou. Serve só para ordenar a lista.
                </p>
              </div>
            </div>
          )}

          {step === "Prévia" && (
            <>
              <SummaryChip
                leading={<RowTile icon={meta.icon} size={32} />}
                title={trimmed}
                context={meta.label}
                trailing={brl(valueMinor)}
                wrap
              />
              <p class={HINT}>
                Data: {dayLabel(acquiredOn, today)}. Entra em "O que o negócio tem", em{" "}
                {meta.plural.toLocaleLowerCase("pt-BR")}. Não muda receitas, despesas nem o
                resultado do mês.
              </p>
            </>
          )}
        </>
      )}
    />
  );
}
