import { useState } from "preact/hooks";
import { cardCycleText } from "../../domain/cards/card";
import type { Category, CategoryDraft, CategoryKind } from "../../domain/model/category";
import {
  PAYMENT_KINDS,
  type PaymentKind,
  type PaymentMethod,
  type PaymentMethodDraft,
} from "../../domain/model/payment-method";
import {
  CardFields,
  type CardFieldsValue,
  cardFieldsIssue,
  cardFieldsOf,
  parseCardDay,
} from "../cards/card-fields";
import { CardMark } from "../cards/card-mark";
import { Icon } from "../icons/icon";
import { PICKABLE_ICONS } from "../icons/icon-set";
import { Button } from "../ui/button";
import { RadioChip } from "../ui/chip";
import { HINT, LABEL } from "../ui/field";
import { Field } from "../ui/form-field";
import { HoldToDelete } from "../ui/hold-button";
import { IconField } from "../ui/icon-field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { MINUS } from "../ui/money";
import { Progress } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { StepCarets } from "../ui/step-carets";
import { Swatches } from "../ui/swatches";
import { IconTile } from "../ui/tile";
import { type FieldProblem, useFieldFocus } from "../ui/use-field-focus";
import { useSwipeNav } from "../ui/use-swipe-nav";

export type RegistryEntity = "category" | "paymentMethod";

export interface RegistryWizardProps {
  entity: RegistryEntity;
  /** Registro em edição, ou null para criação. Montado com `key` pela página. */
  editing: Category | PaymentMethod | null;
  /** Nomes já usados, para o aviso de duplicata. Inclui o próprio em edição. */
  existingNames: string[];
  onSubmit: (draft: CategoryDraft | PaymentMethodDraft) => void;
  onCancel: () => void;
  /** Só na edição: segurar a lixeira do cabeçalho exclui o registro. */
  onDelete?: () => void;
}

const STEPS = ["Nome", "Ícone", "Cor"] as const;
/**
 * Cartão de crédito ganha a etapa com os dados que definem a fatura e perde a de
 * ícone: ele se reconhece só pela cor.
 */
const CREDIT_STEPS = ["Nome", "Cartão", "Cor"] as const;

/** Ícone gravado num cartão novo: o campo existe no modelo, mas ninguém o escolhe nem o vê. */
const CARD_ICON = "credit-card";

/** Nome do tipo na lista de Pagamentos (meta da linha). */
export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  credit: "Crédito",
  debit: "Débito",
  cash: "Dinheiro",
  pix: "Pix",
  other: "Outro",
};

const PAYMENT_KIND_ICONS: Record<PaymentKind, string> = {
  credit: "credit-card",
  debit: "credit-card",
  cash: "banknote",
  pix: "zap",
  other: "wallet",
};

/** Ordem do handoff: os que liberam cashback primeiro. */
const PAYMENT_KIND_ORDER: readonly PaymentKind[] = ["credit", "debit", "cash", "pix", "other"];

const WHERE: { value: CategoryKind; label: string }[] = [
  { value: "expense", label: "Despesas" },
  { value: "income", label: "Receitas" },
  { value: "both", label: "Ambos" },
];

const WHERE_CONTEXT: Record<CategoryKind, string> = {
  expense: "aparece em despesas",
  income: "aparece em receitas",
  both: "aparece nos dois",
};

/** Comparação de duplicata: o usuário não distingue "Mercado" de " mercado ". */
const DUPLICATE_MESSAGE = "Já existe um item com esse nome.";

function normalize(name: string): string {
  return name.trim().toLocaleLowerCase("pt-BR");
}

/** Nome da etapa sob o título do sheet, como "Nome e tipo" na prancha. */
const STEP_SUBTITLES: Record<string, string> = {
  Nome: "Nome e tipo",
  Ícone: "Ícone",
  Cartão: "Dados do cartão",
  Cor: "Cor",
};

/**
 * Faixa-resumo do que já foi preenchido (tile, nome e contexto), no alto das etapas
 * de ícone: a escolha só faz sentido com o nome à vista. Disco de 44px, com a cor atual.
 * A etapa de cor não repete a faixa: a prévia dela já mostra tile, nome e valor.
 */
function SummaryCard({
  icon,
  color,
  title,
  context,
}: {
  icon: string;
  color: string;
  title: string;
  context: string;
}) {
  return (
    <div class="flex items-center gap-3 rounded-[18px] bg-surface-2 px-3.5 py-3">
      <IconTile shape="circle" icon={icon} color={color} size={44} iconSize={22} />
      <span class="min-w-0 flex-1">
        <span class="block truncate text-base font-semibold">{title}</span>
        <span class="block truncate text-[13px] text-muted">{context}</span>
      </span>
    </div>
  );
}

/**
 * Cadastro de entidade de referência: Nome → Ícone → Cor. Crédito troca a de
 * ícone por "Cartão" (banco, fechamento, vencimento): Nome → Cartão → Cor.
 *
 * Nome e tipo ficam juntos na primeira: são os dados de identidade — o que a
 * coisa é. Ícone e cor são aparência. Cartão de crédito não tem ícone, só cor:
 * escolher "Crédito" na primeira etapa troca a etapa de ícone pela de dados.
 *
 * Em crédito o nome é opcional: em branco, vale o banco ("Nubank"). Por isso a
 * validação do nome olha o nome **efetivo**, também na checagem de duplicata.
 */
export function RegistryWizard({
  entity,
  editing,
  existingNames,
  onSubmit,
  onCancel,
  onDelete,
}: RegistryWizardProps) {
  const isPayment = entity === "paymentMethod";
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [name, setName] = useState(editing?.name ?? "");
  const [icon, setIcon] = useState(editing?.icon ?? (isPayment ? "wallet" : "tag"));
  const [color, setColor] = useState(editing?.color ?? "slate");
  // 'other' é o único default que não afirma nada errado sobre a forma. Nascer
  // 'credit' faria o formulário de lançamento oferecer cashback sem motivo.
  const [kind, setKind] = useState<PaymentKind>(
    isPayment && (PAYMENT_KINDS as readonly string[]).includes(editing?.kind ?? "")
      ? (editing?.kind as PaymentKind)
      : "other",
  );
  // 'both' pelo mesmo raciocínio, invertido: esconder a categoria de um dos
  // formulários por padrão faria ela parecer apagada. Oferecer demais incomoda;
  // sumir parece bug.
  const [categoryKind, setCategoryKind] = useState<CategoryKind>(
    !isPayment && ["expense", "income", "both"].includes(editing?.kind ?? "")
      ? (editing?.kind as CategoryKind)
      : "both",
  );
  const [card, setCard] = useState<CardFieldsValue>(() =>
    cardFieldsOf(isPayment && editing !== null ? (editing as PaymentMethod) : {}),
  );
  // Tocou "Continuar" com a etapa inválida: guarda o campo culpado. O erro acompanha esse
  // campo e some quando ele é corrigido, sem acusar o seguinte antes de outro toque.
  const [blocked, setBlocked] = useState<string | null>(null);
  const requestFocus = useFieldFocus();

  const isCredit = isPayment && kind === "credit";
  const steps: readonly string[] = isCredit ? CREDIT_STEPS : STEPS;
  const stepName = steps[step] ?? "Nome";
  const typed = name.trim();
  // Nome efetivo: o digitado, ou o banco quando é cartão e o nome ficou em branco.
  const trimmed = typed !== "" ? typed : isCredit ? card.bank.trim() : "";
  const conflicts = existingNames.some((existing) => normalize(existing) === normalize(trimmed));
  const isOwnName = editing !== null && normalize(editing.name) === normalize(trimmed);
  const duplicate = trimmed !== "" && conflicts && !isOwnName;
  // Crédito pode seguir sem nome: o banco, pedido na etapa seguinte, o supre.
  const nameValid = isCredit ? !duplicate : trimmed !== "" && !duplicate;
  const cardProblem = isCredit ? cardFieldsIssue(card) : null;
  // Ícone e cor já nascem com um padrão, então nunca bloqueiam.
  const maxReachable = !nameValid ? 0 : cardProblem !== null ? 1 : steps.length - 1;

  /** Por que a etapa `label` não deixa avançar: o campo culpado e a frase, ou nulo. */
  function issueOf(label: string): FieldProblem | null {
    if (label === "Nome") {
      if (trimmed === "" && !isCredit)
        return { field: "registry-name", message: "Informe um nome." };
      // Duplicata é decisão de produto, validada aqui e não no domínio: depois do
      // sync duas pessoas podem criar "Mercado" ao mesmo tempo legitimamente, e o
      // banco aceita as duas. A tela avisa; o repositório não rejeita.
      if (duplicate) return { field: "registry-name", message: DUPLICATE_MESSAGE };
    }
    if (label === "Cartão") {
      if (cardProblem !== null) return cardProblem;
      // O nome efetivo só fecha aqui: sem nome digitado, é o banco que pode duplicar.
      if (duplicate) return { field: "card-bank", message: DUPLICATE_MESSAGE };
    }
    return null;
  }

  /** Marca o campo culpado da etapa `at`, leva o foco a ele e devolve `true`. */
  function block(at: number, issue: FieldProblem): true {
    setBlocked(issue.field ?? null);
    setStep(at);
    requestFocus(issue.field);
    return true;
  }

  /** Erro da etapa atual para o campo `id`: só o que o toque barrou, e só enquanto vale. */
  function errorOf(id: string): string | null {
    if (blocked !== id) return null;
    const issue = issueOf(stepName);
    return issue?.field === id ? issue.message : null;
  }

  function goTo(index: number) {
    if (index > step) {
      const issue = issueOf(stepName);
      if (issue !== null) {
        block(step, issue);
        return;
      }
    }
    setBlocked(null);
    setDir(index < step ? "back" : "next");
    setStep(index);
  }

  function handleSubmit(event: Event) {
    event.preventDefault();
    const nameIssue = issueOf("Nome");
    if (nameIssue !== null) {
      block(0, nameIssue);
      return;
    }
    const cardIssue = isCredit ? issueOf("Cartão") : null;
    if (cardIssue !== null) {
      block(1, cardIssue);
      return;
    }

    // `sanitizeChanges` do repositório descarta `undefined`, então um cartão
    // editado para outro tipo manteria dia e banco velhos: aí vão `null` de
    // propósito. Só quando a linha tinha algum dado — num cadastro sem eles,
    // `undefined` → `null` seria uma "mudança" que regrava a linha à toa.
    const old = editing as PaymentMethod | null;
    const hadCardData =
      old !== null && (old.bank != null || old.closingDay != null || old.dueDay != null);
    const cardData = isCredit
      ? {
          bank: card.bank.trim(),
          closingDay: parseCardDay(card.closingDay),
          dueDay: parseCardDay(card.dueDay),
        }
      : hadCardData
        ? { bank: null, closingDay: null, dueDay: null }
        : {};

    onSubmit(
      isPayment
        ? ({
            name: trimmed,
            // Cartão novo grava o ícone padrão; um cartão em edição mantém o que tinha
            // (linhas antigas e de outros aparelhos seguem válidas, sem regravar à toa).
            icon: isCredit && editing === null ? CARD_ICON : icon,
            color,
            kind,
            ...cardData,
          } as PaymentMethodDraft)
        : ({ name: trimmed, icon, color, kind: categoryKind } as CategoryDraft),
    );
  }

  const isLast = step === steps.length - 1;
  const swipe = useSwipeNav({
    screens: steps,
    screen: stepName,
    enabled: true,
    onChange: (label) => goTo(steps.indexOf(label)),
  });
  // O arraste do app inteiro mora no <main>: sem parar a propagação, arrastar o
  // sheet trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };
  // Na edição o título divide a linha com a lixeira e o fechar: "Editar forma de pagamento"
  // não cabe nos 390px, então cartão e forma ganham nomes curtos.
  const title = !isPayment
    ? editing === null
      ? "Nova categoria"
      : "Editar categoria"
    : isCredit
      ? editing === null
        ? "Novo cartão"
        : "Editar cartão"
      : editing === null
        ? "Nova forma de pagamento"
        : "Editar forma";
  const context = isPayment ? PAYMENT_KIND_LABELS[kind] : WHERE_CONTEXT[categoryKind];

  return (
    <form onSubmit={handleSubmit} class="flex flex-col">
      <SheetHeader
        title={title}
        subtitle={STEP_SUBTITLES[stepName]}
        onClose={onCancel}
        actions={
          editing !== null && onDelete !== undefined ? (
            <HoldToDelete label={`Excluir ${editing.name}`} onConfirm={onDelete} />
          ) : undefined
        }
      />

      <div class="mt-2.5">
        <Progress
          steps={steps}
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
          {stepName === "Nome" && (
            <>
              <Field id="registry-name" label="Nome" error={errorOf("registry-name")}>
                {(control) => (
                  <IconField
                    {...control}
                    name="name"
                    icon={isCredit ? "credit-card" : "pencil-simple"}
                    type="text"
                    autocomplete="off"
                    placeholder={
                      isCredit
                        ? "Opcional: sem nome, vale o banco"
                        : isPayment
                          ? "Nubank, vale refeição…"
                          : "Mercado, transporte…"
                    }
                    value={name}
                    onInput={(event) => setName(event.currentTarget.value)}
                  />
                )}
              </Field>

              {isPayment ? (
                <div class="mt-4">
                  <fieldset aria-label="Tipo de pagamento">
                    <legend class={LABEL}>Tipo</legend>
                    <div class="mt-2 flex flex-wrap gap-2">
                      {PAYMENT_KIND_ORDER.map((value) => (
                        <RadioChip
                          key={value}
                          name="kind"
                          value={value}
                          icon={PAYMENT_KIND_ICONS[value]}
                          checked={kind === value}
                          onSelect={() => setKind(value)}
                        >
                          {PAYMENT_KIND_LABELS[value]}
                        </RadioChip>
                      ))}
                    </div>
                  </fieldset>
                  <p class={`${HINT} flex items-start gap-2`}>
                    <Icon name="coins" size={16} class="mt-px text-accent-300" />
                    Crédito e débito liberam o campo de cashback no lançamento.
                  </p>
                  {isCredit && (
                    <p class={`${HINT} flex items-start gap-2`}>
                      <Icon name="receipt" size={16} class="mt-px text-accent-300" />
                      Cartão de crédito pede banco, fechamento e vencimento na próxima etapa.
                    </p>
                  )}
                </div>
              ) : (
                <div class="mt-4">
                  <p class={LABEL}>Tipo</p>
                  <Segmented
                    name="categoryKind"
                    legend="Onde aparece"
                    class="mt-2"
                    options={WHERE}
                    value={categoryKind}
                    onChange={setCategoryKind}
                  />
                  <p class={HINT}>
                    Decide em qual formulário a categoria é oferecida. "Ambos" serve aos dois —
                    investimento e transferência costumam ser assim.
                  </p>
                </div>
              )}
            </>
          )}

          {stepName === "Cartão" && (
            <CardFields
              value={card}
              onChange={setCard}
              error={
                blocked !== null && issueOf("Cartão")?.field === blocked ? issueOf("Cartão") : null
              }
            />
          )}

          {stepName === "Ícone" && (
            <fieldset>
              <SummaryCard icon={icon} color={color} title={trimmed} context={context} />
              <legend class="sr-only">Ícone</legend>
              <div class="mt-4 grid grid-cols-6 gap-2">
                {PICKABLE_ICONS.map((key) => {
                  const on = icon === key;
                  return (
                    <label
                      key={key}
                      class={`hf-press grid aspect-square cursor-pointer place-items-center rounded-[14px]
                      has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                        on
                          ? "bg-accent-900 text-accent shadow-[inset_0_0_0_2px_var(--color-accent)]"
                          : "bg-surface-2 text-fg"
                      }`}
                    >
                      <input
                        type="radio"
                        name="icon"
                        value={key}
                        aria-label={key}
                        checked={on}
                        onChange={() => setIcon(key)}
                        class="sr-only"
                      />
                      <Icon name={key} size={22} />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {stepName === "Cor" && (
            <>
              <Swatches
                name="color"
                legend="Cor"
                value={color}
                onChange={setColor}
                surface="surface"
                class="mt-3"
              />

              {/* Prévia: primeira vez que a aparência aparece junta (no cartão, só a cor). */}
              <p class={`${LABEL} mt-6`}>Prévia</p>
              <div class="mt-2 flex h-16 items-center gap-3 rounded-[18px] bg-surface-2 px-3.5">
                {isCredit ? (
                  <CardMark color={color} size={40} />
                ) : (
                  <IconTile shape="circle" icon={icon} color={color} size={40} iconSize={20} />
                )}
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[15px] font-medium">
                    {isPayment ? "Mercado" : "Exemplo"}
                  </span>
                  <span class="mt-0.5 block truncate text-[13px] text-muted">
                    {isPayment ? `Alimentação · ${trimmed}` : `${trimmed} · Pix`}
                  </span>
                </span>
                <span class="hf-num text-[15px] font-semibold">{MINUS}R$ 42,90</span>
              </div>
              {isCredit && (
                <p data-testid="card-preview" class="mt-2 text-[13px] text-muted">
                  {trimmed} ·{" "}
                  {cardCycleText({
                    kind: "credit",
                    bank: card.bank.trim(),
                    closingDay: parseCardDay(card.closingDay),
                    dueDay: parseCardDay(card.dueDay),
                  } as PaymentMethod) ?? ""}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/*
        As `key` distintas não são decoração: sem elas os dois botões ocupam a
        mesma posição no JSX, o Preact reaproveita o nó e só troca o atributo
        `type`. O navegador executa a activation behavior do botão **depois**
        do handler — então o clique em "Continuar" avançava a etapa, o nó virava
        `submit`, e o formulário era submetido, criando o item antes da hora.
      */}
      <SheetFooter>
        {step === 0 ? (
          <Button key="cancelar" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        ) : (
          <FooterBack key="voltar" compact={isLast} onClick={() => goTo(step - 1)} />
        )}
        {isLast ? (
          <Button key="enviar" type="submit" class="flex-1">
            {editing === null ? "Adicionar" : "Salvar"} {isPayment ? "forma" : "categoria"}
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
