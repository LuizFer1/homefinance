import { useState } from "preact/hooks";
import { cardCycleText } from "../../domain/cards/card";
import type { PaymentMethod, PaymentMethodDraft } from "../../domain/model/payment-method";
import type { ColorToken } from "../../domain/model/tokens";
import { Icon } from "../icons/icon";
import { describeError } from "../session/session";
import { Button } from "../ui/button";
import { HINT, LABEL } from "../ui/field";
import { Field } from "../ui/form-field";
import { IconField } from "../ui/icon-field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { Swatches } from "../ui/swatches";
import { type FieldProblem, useFieldFocus } from "../ui/use-field-focus";
import { useSwipeNav } from "../ui/use-swipe-nav";
import { CardFields, type CardFieldsValue, cardFieldsIssue, parseCardDay } from "./card-fields";
import { CardMark } from "./card-mark";
import { cardDraft } from "./plan";

export interface QuickCardSheetProps {
  /** Nomes de formas de pagamento já usados, para o aviso de duplicata. */
  existingNames: string[];
  /**
   * A mesma escrita do cadastro normal (`registry.addPaymentMethod`). Rejeita se
   * não gravou: o sheet fica aberto, com o erro, e nada fica pela metade.
   */
  onCreate: (draft: PaymentMethodDraft) => Promise<PaymentMethod>;
  /** O cartão já gravado: quem abriu o sheet o seleciona no seu lugar. */
  onCreated: (card: PaymentMethod) => void;
  onCancel: () => void;
  /** Nome já digitado antes de abrir o sheet (a forma de pagamento nova que virou cartão). */
  initialName?: string;
}

const STEPS = ["Cartão", "Nome e cor", "Prévia"] as const;

function normalize(name: string): string {
  return name.trim().toLocaleLowerCase("pt-BR");
}

/**
 * Cadastro rápido de cartão de crédito: só o essencial (banco, fechamento,
 * vencimento, nome e cor), em três etapas, para quem está no meio de um
 * lançamento ou de uma importação.
 *
 * Os campos e a validação do passo "Cartão" são os do `RegistryWizard`
 * (`CardFields`/`cardFieldsProblem`), e o rascunho é o `cardDraft` da migração:
 * os três caminhos de criar cartão gravam a mesma forma de linha. Nada é gravado
 * antes do botão final, em uma única escrita — cancelar não deixa cartão pela
 * metade. O nome em branco vale o banco.
 */
export function QuickCardSheet({
  existingNames,
  onCreate,
  onCreated,
  onCancel,
  initialName = "",
}: QuickCardSheetProps) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [card, setCard] = useState<CardFieldsValue>({ bank: "", closingDay: "", dueDay: "" });
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState<ColorToken>("violet");
  // Falha ao gravar (rede/IndexedDB): fica no pé. Erro de campo mora sob o campo.
  const [problem, setProblem] = useState<string | null>(null);
  // Tocou "Continuar" com a etapa inválida: guarda o campo culpado. O erro acompanha esse
  // campo e some quando ele é corrigido, sem acusar o seguinte antes de outro toque.
  const [blocked, setBlocked] = useState<string | null>(null);
  const requestFocus = useFieldFocus();
  const [saving, setSaving] = useState(false);

  const bank = card.bank.trim();
  const effectiveName = name.trim() !== "" ? name.trim() : bank;
  const duplicate =
    effectiveName !== "" && existingNames.some((n) => normalize(n) === normalize(effectiveName));
  const cardIssue = cardFieldsIssue(card, "quick-card");
  const nameIssue: FieldProblem | null = duplicate
    ? { field: "quick-card-name", message: "Já existe uma forma de pagamento com esse nome." }
    : null;
  const maxReachable = cardIssue !== null ? 0 : nameIssue !== null ? 1 : STEPS.length - 1;
  const current = STEPS[step] ?? STEPS[0];
  const isLast = step === STEPS.length - 1;

  /** O problema que impede sair da etapa `index`, ou nulo. */
  function issueAt(index: number): FieldProblem | null {
    return index === 0 ? cardIssue : index === 1 ? nameIssue : null;
  }

  /** Marca a etapa culpada, leva o foco ao campo e devolve `true` se barrou. */
  function block(upTo: number): boolean {
    for (let at = 0; at < upTo; at++) {
      const issue = issueAt(at);
      if (issue === null) continue;
      setBlocked(issue.field ?? null);
      setProblem(null);
      setStep(at);
      requestFocus(issue.field);
      return true;
    }
    return false;
  }

  function goTo(index: number) {
    const target = Math.max(0, Math.min(index, STEPS.length - 1));
    if (target > step && block(target)) return;
    setProblem(null);
    setBlocked(null);
    setDir(target < step ? "back" : "next");
    setStep(target);
  }

  const swipe = useSwipeNav({
    screens: STEPS,
    screen: current,
    enabled: true,
    onChange: (label) => goTo(STEPS.indexOf(label)),
  });
  // O arraste do app inteiro mora no <main>: sem parar a propagação, arrastar o
  // sheet trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  async function handleSubmit(event: Event) {
    event.preventDefault();
    if (saving || !isLast) return;
    if (block(STEPS.length - 1)) return;
    setSaving(true);
    setProblem(null);
    try {
      const created = await onCreate(
        cardDraft({
          bank: card.bank,
          name,
          closingDay: parseCardDay(card.closingDay) as number,
          dueDay: parseCardDay(card.dueDay) as number,
          color,
        }),
      );
      onCreated(created);
    } catch (cause) {
      setProblem(`Não foi possível salvar o cartão. ${describeError(cause)}`);
      setSaving(false);
    }
  }

  const cycle =
    cardCycleText({
      kind: "credit",
      bank,
      closingDay: parseCardDay(card.closingDay),
      dueDay: parseCardDay(card.dueDay),
    } as PaymentMethod) ?? "";

  return (
    <form onSubmit={(event) => void handleSubmit(event)} class="flex flex-col">
      <SheetHeader title="Novo cartão de crédito" subtitle={current} onClose={onCancel} />

      <div class="mt-2.5">
        <Progress
          steps={STEPS}
          current={step}
          maxReachable={maxReachable}
          onGo={goTo}
          aside={<StepCarets current={step} maxReachable={maxReachable} onGo={goTo} />}
        />
      </div>

      <div
        class="touch-pan-y"
        onPointerDown={stop(swipe.onPointerDown)}
        onPointerMove={stop(swipe.onPointerMove)}
        onPointerUp={stop(swipe.onPointerUp)}
        onPointerCancel={stop(swipe.onPointerCancel)}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        <div key={step} data-dir={dir} class="hf-step mt-4">
          {step === 0 && (
            <CardFields
              idPrefix="quick-card"
              value={card}
              onChange={setCard}
              error={blocked !== null && cardIssue?.field === blocked ? cardIssue : null}
            />
          )}

          {step === 1 && (
            <>
              <Field
                id="quick-card-name"
                label="Nome"
                error={blocked !== null ? (nameIssue?.message ?? null) : null}
              >
                {(control) => (
                  <IconField
                    {...control}
                    icon="credit-card"
                    type="text"
                    autocomplete="off"
                    placeholder={bank}
                    value={name}
                    onInput={(event) => setName(event.currentTarget.value)}
                  />
                )}
              </Field>
              <p class={HINT}>Em branco, vale o banco ({bank}).</p>
              <p class={`${LABEL} mt-4`}>Cor do cartão</p>
              <Swatches
                name="quick-card-color"
                legend="Cor do cartão"
                value={color}
                onChange={setColor}
                class="mt-3"
                surface="surface"
              />
            </>
          )}

          {step === 2 && (
            <div class="flex min-h-16 items-center gap-3 rounded-[18px] bg-surface-2 px-3.5">
              <CardMark color={color} size={40} />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[15px] font-medium">{effectiveName}</span>
                <span
                  data-testid="quick-card-preview"
                  class="mt-0.5 block truncate text-[13px] text-muted"
                >
                  {bank !== effectiveName ? `${bank} · ` : ""}
                  {cycle}
                </span>
              </span>
            </div>
          )}
        </div>
      </div>

      {problem !== null && (
        <p role="alert" class="mt-4 text-sm text-danger-fg">
          {problem}
        </p>
      )}

      {/* `key` distintas: ver o comentário do RegistryWizard sobre o clique que submetia cedo. */}
      <SheetFooter>
        {step === 0 ? (
          <Button key="voltar" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        ) : (
          <FooterBack key="voltar" compact={isLast} onClick={() => goTo(step - 1)} />
        )}
        {isLast ? (
          <Button key="salvar" type="submit" class="flex-1" disabled={saving}>
            Salvar cartão
          </Button>
        ) : (
          <Button key="avancar" class="flex-1" onClick={() => goTo(step + 1)}>
            Continuar
          </Button>
        )}
      </SheetFooter>
    </form>
  );
}

/**
 * Atalho para o sheet, no mesmo lugar onde se escolhe a forma de pagamento.
 *
 * `row` é a linha ao fim da lista de cartões (quadrado tracejado de 36px e rótulo em
 * `accent`); o padrão é o botão tracejado dos seletores de lançamento e importação.
 */
export function NewCardButton({
  onClick,
  variant = "button",
  class: className = "",
}: {
  onClick: () => void;
  variant?: "button" | "row";
  class?: string;
}) {
  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={onClick}
        class={`hf-press flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px]
          font-semibold text-accent ${className}`.trim()}
      >
        <span
          aria-hidden="true"
          class="grid size-9 shrink-0 place-items-center rounded-xl border-[1.5px] border-dashed
            border-accent"
        >
          <Icon name="plus" size={18} />
        </span>
        Novo cartão de crédito
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      class={`hf-press flex h-11 w-full items-center justify-center gap-2 rounded-lg border
        border-dashed border-accent/60 text-sm font-medium text-accent-300 hover:bg-accent/10 ${className}`.trim()}
    >
      <Icon name="plus" size={16} />
      Novo cartão de crédito
    </button>
  );
}
