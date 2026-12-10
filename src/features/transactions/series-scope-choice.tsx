import { useState } from "preact/hooks";
import type { SeriesEditField } from "../../domain/recurrence/edit-plan";
import { Button } from "../ui/button";
import { HINT } from "../ui/field";
import { SheetFooter, SheetHeader } from "../ui/modal";

/** A quem a edição de uma ocorrência vale. */
export type EditScope = "one" | "following";

/** O que a escolha mostra: quais campos da série mudaram e quantas próximas seguem. */
export interface SeriesScopeSummary {
  fields: SeriesEditField[];
  /** Ocorrências já lançadas depois desta que também mudam. */
  following: number;
}

const FIELD_LABELS: Record<SeriesEditField, string> = {
  kind: "o tipo",
  description: "a descrição",
  categoryId: "a categoria",
  paymentMethodId: "a forma de pagamento",
  amountMinor: "o valor",
  scheduleN: "o dia do vencimento",
  endOn: "o fim da repetição",
  variable: "se o valor varia",
};

/** "a categoria e o valor"; "a descrição, a categoria e o valor". */
function listOf(fields: SeriesEditField[]): string {
  const labels = fields.map((field) => FIELD_LABELS[field]);
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} e ${labels[labels.length - 1]}`;
}

export interface SeriesScopeChoiceProps {
  summary: SeriesScopeSummary;
  onChoose: (scope: EditScope) => void;
  /** Volta ao formulário com o rascunho intacto. */
  onBack: () => void;
}

/**
 * "Só este" ou "Este e os próximos", no lugar do formulário e dentro do mesmo
 * sheet: voltar devolve o rascunho como estava. É uma escolha, não um
 * formulário — sem etapas.
 *
 * "Só este" nasce marcado: a opção de maior alcance nunca é o padrão silencioso, porque
 * "Este e os próximos" reescreve lançamentos já feitos. Marcar não grava nada; só o "Salvar".
 */
export function SeriesScopeChoice({ summary, onChoose, onBack }: SeriesScopeChoiceProps) {
  const [scope, setScope] = useState<EditScope>("one");
  const n = summary.following;
  const followingHint =
    n === 0
      ? "Os próximos nascem com a mudança."
      : `${n === 1 ? "1 já lançado depois deste também muda" : `${n} já lançados depois deste também mudam`}, e os próximos nascem com a mudança.`;
  return (
    <div class="flex flex-col">
      <SheetHeader title="Mudar a repetição também?" onClose={onBack} />

      <p class="mt-5 text-[15px]">
        Você mudou {listOf(summary.fields)} de um lançamento que se repete.
      </p>

      <fieldset class="mt-3">
        <legend class="sr-only">A quem a mudança vale</legend>
        <ScopeOption
          checked={scope === "one"}
          onSelect={() => setScope("one")}
          title="Só este"
          hint="Os outros lançamentos da repetição ficam como estão."
        />
        <ScopeOption
          checked={scope === "following"}
          onSelect={() => setScope("following")}
          title="Este e os próximos"
          hint={followingHint}
        />
      </fieldset>
      <p class={HINT}>Os anteriores não mudam em nenhuma das duas.</p>

      <SheetFooter>
        <Button key="voltar" variant="secondary" onClick={onBack}>
          Voltar
        </Button>
        <Button
          key="salvar"
          icon="check"
          iconSide="left"
          class="flex-1"
          onClick={() => onChoose(scope)}
        >
          Salvar
        </Button>
      </SheetFooter>
    </div>
  );
}

/** Linha de rádio com o anel do projeto; o rádio nativo fica escondido. */
function ScopeOption({
  checked,
  onSelect,
  title,
  hint,
}: {
  checked: boolean;
  onSelect: () => void;
  title: string;
  hint: string;
}) {
  return (
    <label
      class="flex min-h-14 cursor-pointer items-center gap-3 py-1.5 has-[:focus-visible]:outline-2
        has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
    >
      <input
        type="radio"
        name="series-scope"
        value={title}
        checked={checked}
        onChange={onSelect}
        class="sr-only"
      />
      <span
        aria-hidden="true"
        class="size-[22px] shrink-0 rounded-full"
        style={{
          boxShadow: checked
            ? "inset 0 0 0 2px var(--color-accent), inset 0 0 0 6px var(--color-surface), inset 0 0 0 11px var(--color-accent)"
            : "inset 0 0 0 2px var(--color-muted)",
        }}
      />
      <span class="min-w-0 flex-1">
        <span class="block text-[15px] font-semibold">{title}</span>
        <span class="block text-[13px] text-muted">{hint}</span>
      </span>
    </label>
  );
}
