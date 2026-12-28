import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { shiftMonth } from "../../domain/dates/calendar";
import type { AppState } from "../../domain/model/app-state";
import {
  EMERGENCY_COLOR,
  EMERGENCY_ICON,
  type EmergencyMultiple,
  type Reserve,
  type ReserveKind,
} from "../../domain/model/reserve";
import type { ColorToken, IconKey } from "../../domain/model/tokens";
import { minorOf } from "../../domain/money/mask";
import { monthOf } from "../../domain/projections/periods";
import { emergencyOf, isDuplicateEmergency, reserveBalance } from "../../domain/reserves/balances";
import { essentialCost, findEssentialCategoryIds } from "../../domain/reserves/essential";
import { suggestedMonthly } from "../../domain/reserves/goals";
import { Icon } from "../icons/icon";
import { PICKABLE_ICONS } from "../icons/icon-set";
import { AmountField } from "../ui/amount-field";
import { Button } from "../ui/button";
import { FIELD_ERROR, HINT, LABEL } from "../ui/field";
import { HoldToDelete } from "../ui/hold-button";
import { IconField } from "../ui/icon-field";
import { IconPicker } from "../ui/icon-picker";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { brl, compactBRL, wholeBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { SummaryChip } from "../ui/summary-chip";
import { Swatches } from "../ui/swatches";
import { IconTile } from "../ui/tile";
import { Toggle } from "../ui/toggle";
import { useSwipeNav } from "../ui/use-swipe-nav";
import { AccentIconBox } from "./accent-icon-box";
import { EmergencyGoalCard } from "./emergency-goal-card";
import { dayOfDate, deadlineLabel, EMERGENCY_LABEL, monthName } from "./format";
import type { ReserveInput } from "./store";

export interface ReserveFormProps {
  state: AppState;
  today: string;
  /** null = criar. Montado com `key` pelo app, então as props só são lidas na montagem. */
  editing: Reserve | null;
  initialKind: ReserveKind;
  /**
   * Etapa em que a edição abre (o "Alterar" do plano mensal abre direto na Meta).
   * Só vale ao editar: ao criar, o formulário sempre começa pela primeira etapa.
   * Voltar e a barra de progresso funcionam a partir dela, como em qualquer etapa.
   */
  initialStep?: ReserveFormStep;
  onSubmit: (input: ReserveInput) => void;
  onDelete: () => void;
  onCancel: () => void;
}

export type ReserveFormStep = StepId;

type StepId = "Nome" | "Tipo" | "Ícone" | "Cor" | "Meta" | "Prévia" | "Meses" | "Depósito";

const GOAL_STEPS: readonly StepId[] = ["Nome", "Ícone", "Cor", "Meta", "Prévia"];
const EMERGENCY_CREATE_STEPS: readonly StepId[] = ["Tipo", "Meses", "Depósito"];
const EMERGENCY_EDIT_STEPS: readonly StepId[] = ["Meses", "Depósito"];

/**
 * Invólucro de um campo com algo antes do `<input>` ("R$", ícone de calendário).
 * A borda de foco fica aqui e não no input: o input é transparente e o prefixo
 * faz parte do campo aos olhos de quem digita. Fundo `surface-2` e anel `divider`, como os campos de página.
 */
function FieldShell({ children }: { children: ComponentChildren }) {
  return (
    <div
      class="mt-2 flex min-h-[52px] items-center gap-2 rounded-2xl bg-surface-2 px-4 text-base
        font-medium shadow-[inset_0_0_0_1px_var(--color-divider)] transition-shadow duration-150
        focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]"
    >
      {children}
    </div>
  );
}

function MoneyField({
  id,
  label,
  digits,
  onDigits,
  hint,
}: {
  id: string;
  label: string;
  digits: string;
  onDigits: (digits: string) => void;
  hint?: string;
}) {
  return (
    <div class="text-center">
      <p aria-hidden="true" class={LABEL}>
        {label}
      </p>
      <AmountField
        id={id}
        label={label}
        digits={digits}
        onDigits={onDigits}
        describedBy={hint === undefined ? undefined : `${id}-hint`}
      />
      {hint !== undefined && (
        <p id={`${id}-hint`} class={HINT}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** Um dos dois cards do seletor de tipo; o rádio é nativo e o card é o `<label>`. */
function KindCard({
  kind,
  selected,
  disabled,
  title,
  sub,
  icon,
  onSelect,
}: {
  kind: ReserveKind;
  selected: boolean;
  disabled: boolean;
  title: string;
  sub: string;
  icon: string;
  onSelect: () => void;
}) {
  return (
    <label
      // Indisponível: contorno tracejado e texto `muted` cheio. `opacity-50` sobre o cinza
      // levava o motivo ("Você já tem uma") a 1,9:1 no claro; `muted` dá 5,3:1.
      class={`hf-press block rounded-2xl border p-3.5 has-[:focus-visible]:outline-2
        has-[:focus-visible]:outline-accent ${
          disabled
            ? "pointer-events-none border-dashed border-muted bg-transparent"
            : "cursor-pointer border-transparent"
        } ${
          disabled
            ? ""
            : selected
              ? "bg-accent-900 shadow-[inset_0_0_0_1px_var(--color-accent)]"
              : "bg-surface-2"
        }`}
    >
      <input
        type="radio"
        name="kind"
        value={kind}
        checked={selected}
        disabled={disabled}
        onChange={onSelect}
        class="sr-only"
      />
      <Icon name={icon} size={20} class={selected ? "text-accent-200" : undefined} />
      <span
        class={`mt-2 block text-sm font-medium ${
          disabled ? "text-muted" : selected ? "text-accent-200" : ""
        }`}
      >
        {title}
      </span>
      <span class={`block text-[13px] ${selected ? "text-accent-300" : "text-muted"}`}>{sub}</span>
    </label>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div class="flex min-h-11 items-center justify-between gap-3 py-2">
      <dt class="text-muted">{label}</dt>
      <dd class="hf-num min-w-0 text-right font-medium">{value}</dd>
    </div>
  );
}

/**
 * 2e: criar uma caixinha (ou a emergência), ou editar qualquer reserva, num
 * sheet em etapas como o cadastro de categoria.
 *
 * A caixinha segue a mesma divisão do cadastro — identidade (tipo e nome),
 * depois aparência (ícone, cor) — e ganha uma última etapa para o dinheiro:
 * meta, prazo e o depósito sugerido. O dinheiro vem por último porque a
 * sugestão depende dos dois campos juntos, e numa etapa só ela aparece à vista
 * de quem acabou de digitá-los. A última etapa é a prévia (nome, meta, prazo, depósito
 * mensal e dia): é ali, e não na Meta, que o botão grava, e o depósito automático nasce
 * desligado para que ninguém assuma um compromisso mensal sem tê-lo visto.
 *
 * A emergência não tem nome, ícone nem cor (são fixos), então suas etapas são
 * outras: quantos meses guardar e quanto depositar. Separadas porque o
 * depósito só faz sentido com a meta já decidida. A lista de etapas muda com o
 * tipo escolhido na primeira, e por isso o tipo só é escolhido lá.
 */
export function ReserveForm({
  state,
  today,
  editing,
  initialKind,
  initialStep,
  onSubmit,
  onDelete,
  onCancel,
}: ReserveFormProps) {
  const [pickedKind, setPickedKind] = useState<ReserveKind>(initialKind);
  // O tipo não muda depois de criado: trocar caixinha em emergência
  // reescreveria o que a meta significa, e o saldo ficaria sem explicação.
  const existing = emergencyOf(state);
  const emergencyTaken = existing !== null && existing.id !== editing?.id;
  // `initialKind` pode chegar "emergency" com uma já existente: a store recusaria
  // a segunda, então o formulário cai para caixinha em vez de abrir inválido.
  const kind =
    editing?.kind ?? (pickedKind === "emergency" && emergencyTaken ? "goal" : pickedKind);
  const emergency = kind === "emergency";

  const [step, setStep] = useState(() => {
    if (initialStep === undefined || editing === null) return 0;
    const own = editing.kind === "emergency" ? EMERGENCY_EDIT_STEPS : GOAL_STEPS;
    return Math.max(0, own.indexOf(initialStep));
  });
  const [dir, setDir] = useState<"next" | "back">("next");
  const [problem, setProblem] = useState<string | null>(null);

  const [name, setName] = useState(editing?.name ?? "");
  const [icon, setIcon] = useState<IconKey>(editing?.icon ?? "laptop");
  // "sky" é só o ponto de partida da caixinha; "violet" é o token da emergência, não um padrão.
  const [color, setColor] = useState<ColorToken>(editing?.color ?? "sky");
  const [targetDigits, setTargetDigits] = useState(
    editing?.targetMinor ? String(editing.targetMinor) : "",
  );
  const [deadline, setDeadline] = useState(editing?.deadline ?? "");

  const [multiple, setMultiple] = useState<EmergencyMultiple>(editing?.multiple ?? 6);
  const [overrideDigits, setOverrideDigits] = useState(
    editing?.essentialOverrideMinor ? String(editing.essentialOverrideMinor) : "",
  );
  const [monthlyDigits, setMonthlyDigits] = useState(
    editing?.recurring ? String(editing.recurring.amountMinor) : "",
  );

  // O depósito automático nasce desligado, na caixinha e na emergência: ele tira dinheiro do
  // mês todo mês, e ligá-lo sem a pessoa ter pedido era o que o "Criar" gravava sem prévia.
  // Ligar é um toque no toggle, com o valor e o dia à vista na prévia final.
  const [recurringOn, setRecurringOn] = useState(editing !== null && editing.recurring !== null);
  const [recurringTouched, setRecurringTouched] = useState(false);

  const trimmed = name.trim();
  const target = minorOf(targetDigits);
  const balance = editing === null ? 0 : reserveBalance(state, editing.id);
  const suggestion =
    !emergency && target > 0 && deadline !== ""
      ? suggestedMonthly(target, balance, deadline, today)
      : null;

  // Mesma regra do estado vazio: com custo pelos lançamentos o campo nem existe;
  // sem ele (ou com um custo digitado antes) o campo é obrigatório, senão a meta
  // fica sem conta. Na edição, o custo vem das categorias gravadas na reserva.
  const computed = essentialCost(
    state,
    editing === null ? findEssentialCategoryIds(state) : (editing.essentialCategoryIds ?? []),
    today,
  );
  const computedCost = computed !== null && computed > 0 ? computed : null;
  const showCost =
    emergency && (computedCost === null || (editing?.essentialOverrideMinor ?? null) !== null);
  const overrideMinor = minorOf(overrideDigits);
  const monthlyMinor = minorOf(monthlyDigits);

  const saved = editing?.recurring?.amountMinor ?? null;
  // Salvar nunca desliga o depósito sozinho: ele pode ter sido ligado no sheet
  // Guardar (sem meta nem prazo) ou a meta já ter sido atingida. O valor gravado
  // só dá lugar à sugestão quando o usuário mexe no toggle com uma sugestão à vista.
  const keepSaved = saved !== null && !(recurringTouched && suggestion !== null);

  let recurringAmountMinor: number | null = null;
  if (emergency) {
    recurringAmountMinor = recurringOn && monthlyMinor > 0 ? monthlyMinor : null;
  } else if (recurringOn) {
    recurringAmountMinor = keepSaved ? saved : (suggestion?.monthlyMinor ?? null);
  }

  const steps = !emergency
    ? GOAL_STEPS
    : editing === null
      ? EMERGENCY_CREATE_STEPS
      : EMERGENCY_EDIT_STEPS;
  const current = steps[step] ?? steps[0];
  const isLast = step === steps.length - 1;

  /** O problema que impede sair da etapa, ou null. Ícone, cor, tipo e meta nunca bloqueiam. */
  function problemOf(id: StepId | undefined): string | null {
    if (id === "Nome" && trimmed === "") return "Informe um nome.";
    if (id === "Meses" && showCost && computedCost === null && overrideMinor <= 0) {
      return "Informe o custo essencial por mês.";
    }
    if (id === "Depósito" && recurringOn && monthlyMinor <= 0) return "Informe o valor por mês.";
    return null;
  }

  /** Primeira etapa (até `until`, exclusiva) com problema; -1 quando todas passam. */
  function firstBlocked(until: number): number {
    for (let index = 0; index < until; index++) {
      if (problemOf(steps[index]) !== null) return index;
    }
    return -1;
  }

  // A barra só deixa pular até a primeira etapa que ainda bloqueia.
  const blocked = firstBlocked(steps.length - 1);
  const maxReachable = blocked === -1 ? steps.length - 1 : blocked;

  function goTo(index: number) {
    // Avançar valida no caminho, com o erro junto do campo que o causa; voltar nunca.
    if (index > step) {
      for (let at = step; at < index; at++) {
        const reason = problemOf(steps[at]);
        if (reason !== null) {
          setProblem(reason);
          if (at !== step) {
            setDir("back");
            setStep(at);
          }
          return;
        }
      }
    }
    setProblem(null);
    setDir(index < step ? "back" : "next");
    setStep(index);
  }

  function submit() {
    if (emergency) {
      onSubmit({
        kind: "emergency",
        name: "",
        icon: EMERGENCY_ICON,
        color: EMERGENCY_COLOR,
        targetMinor: null,
        multiple,
        essentialOverrideMinor: showCost && overrideMinor > 0 ? overrideMinor : null,
        deadline: null,
        recurringAmountMinor,
      });
      return;
    }
    onSubmit({
      kind: "goal",
      name: trimmed,
      icon,
      color,
      targetMinor: target > 0 ? target : null,
      multiple: null,
      essentialOverrideMinor: null,
      deadline: deadline === "" ? null : deadline,
      recurringAmountMinor,
    });
  }

  function handleSubmit(event: Event) {
    event.preventDefault();
    // Enter num campo de etapa intermediária envia o form implicitamente: vale
    // como "Continuar", não como criar a reserva pela metade.
    if (!isLast) {
      goTo(step + 1);
      return;
    }
    const at = firstBlocked(steps.length);
    if (at !== -1) {
      setProblem(problemOf(steps[at]));
      if (at !== step) {
        setDir("back");
        setStep(at);
      }
      return;
    }
    submit();
  }

  const nextMonth = monthName(shiftMonth(monthOf(today), 1));
  const emergencyHint =
    editing?.recurring && editing.recurring.amountMinor === monthlyMinor
      ? `Todo dia ${editing.recurring.day}`
      : `Começa em ${nextMonth}, todo dia ${dayOfDate(today)}`;
  const deadlineText = deadline === "" ? "" : deadlineLabel(deadline, "0000-01-01");
  const suggestionHint =
    suggestion === null
      ? ""
      : `${
          suggestion.deposits === 1 ? "1 depósito chega" : `${suggestion.deposits} depósitos chegam`
        } lá em ${deadlineText}`;

  const finishLabel =
    editing === null
      ? emergency
        ? "Criar reserva"
        : "Criar caixinha"
      : emergency
        ? "Salvar reserva"
        : "Salvar caixinha";
  // "Reserva de emergência" não cabe no título ao lado do fechar e do excluir.
  const title = emergency
    ? EMERGENCY_LABEL
    : editing === null
      ? "Nova caixinha"
      : "Editar caixinha";

  const swipe = useSwipeNav({
    screens: steps,
    screen: current ?? "Nome",
    enabled: true,
    onChange: (label) => goTo(steps.indexOf(label)),
  });
  // O arraste do app inteiro mora no <main>: sem parar a propagação, arrastar o
  // sheet trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  // Emergência duplicada (dois aparelhos offline criaram uma cada): o form de
  // emergência editaria uma segunda meta da casa, e o de caixinha mudaria o que
  // a linha é. O único conserto coerente é excluir uma delas — sem etapas.
  if (editing !== null && isDuplicateEmergency(state, editing)) {
    return (
      <div class="flex flex-col">
        <SheetHeader
          title={title}
          onClose={onCancel}
          // A emergência não tem nome (é ""): o rótulo nomeia o tipo.
          actions={<HoldToDelete label="Excluir reserva de emergência" onConfirm={onDelete} />}
        />
        <p class="mt-5 flex gap-2 text-sm leading-normal text-fg/75 text-pretty">
          <Icon name="info" size={16} class="mt-0.5 shrink-0 text-warning" />
          Reserva de emergência duplicada (criada em outro aparelho). Exclua uma delas.
        </p>
        <p class={HINT}>Segure a lixeira para excluir. O saldo volta para o mês atual.</p>
      </div>
    );
  }

  const goalContext =
    target > 0
      ? `meta ${wholeBRL(target)}${deadline === "" ? "" : ` até ${deadlineText}`}`
      : "caixinha";
  // O mesmo custo que o card usa: campo vazio cai no custo pelos lançamentos.
  const emergencyCost = overrideMinor > 0 && showCost ? overrideMinor : (computedCost ?? 0);
  const summary = emergency ? (
    <SummaryChip
      wrap
      leading={<IconTile icon={EMERGENCY_ICON} color={EMERGENCY_COLOR} size={26} iconSize={14} />}
      title="Reserva de emergência"
      context={`${multiple} meses do custo essencial`}
      trailing={emergencyCost > 0 ? wholeBRL(emergencyCost * multiple) : undefined}
    />
  ) : (
    <SummaryChip
      wrap
      leading={<IconTile icon={icon} color={color} size={26} iconSize={14} />}
      title={trimmed}
      context={goalContext}
    />
  );

  // O dia do depósito é o que a store grava: o já gravado se o valor não mudou, senão o de hoje.
  const depositDay =
    recurringAmountMinor !== null && editing?.recurring?.amountMinor === recurringAmountMinor
      ? editing.recurring.day
      : dayOfDate(today);

  return (
    <form
      // O próprio `problemOf` decide o envio; a validação nativa (ex.: `min` do
      // mês) bloquearia o Salvar em silêncio, sem mensagem nenhuma na tela.
      noValidate
      onSubmit={handleSubmit}
      class="flex flex-col"
    >
      <SheetHeader
        title={title}
        onClose={onCancel}
        actions={
          editing !== null ? (
            <HoldToDelete
              label={`Excluir ${emergency ? "reserva de emergência" : editing.name}`}
              onConfirm={onDelete}
            />
          ) : undefined
        }
      />

      <div class="mt-5">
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
        {/*
        `key` só pela etapa: trocar o tipo na primeira não pode remontar os cards
        e tirar o foco do rádio que acabou de ser marcado.
      */}
        <div key={step} data-dir={dir} class="hf-step mt-5">
          {/*
          Em Meses o resumo da emergência repetiria o próprio card logo abaixo
          (meses e meta sugerida); ele só aparece em Depósito, na criação e na edição.
        */}
          {step > 0 && current !== "Meses" && current !== "Prévia" && (
            <div class="mb-5">{summary}</div>
          )}

          {(current === "Nome" || current === "Tipo") && (
            <>
              {/* Com a emergência já criada só a caixinha é possível: um tipo único não é escolha. */}
              {editing === null && !emergencyTaken && (
                <fieldset class="grid grid-cols-2 gap-2.5">
                  <legend class="sr-only">Tipo</legend>
                  <KindCard
                    kind="emergency"
                    selected={emergency}
                    disabled={emergencyTaken}
                    title="Emergência"
                    sub={emergencyTaken ? "Você já tem uma" : "Meses do custo essencial"}
                    icon="lifebuoy"
                    onSelect={() => {
                      setPickedKind("emergency");
                      setRecurringOn(false);
                      setProblem(null);
                    }}
                  />
                  <KindCard
                    kind="goal"
                    selected={!emergency}
                    disabled={false}
                    title="Caixinha"
                    sub="Para um objetivo"
                    icon="target"
                    onSelect={() => {
                      setPickedKind("goal");
                      setProblem(null);
                    }}
                  />
                </fieldset>
              )}

              {emergency ? (
                <p class={HINT}>
                  A meta são alguns meses do que você gasta com o essencial; quantos, você escolhe
                  na próxima etapa.
                </p>
              ) : (
                <>
                  <label
                    for="reserve-name"
                    class={`${LABEL} ${editing === null && !emergencyTaken ? "mt-5" : ""}`}
                  >
                    Nome
                  </label>
                  <IconField
                    id="reserve-name"
                    icon="pencil-simple"
                    type="text"
                    autocomplete="off"
                    placeholder="Ex.: Reforma da cozinha"
                    value={name}
                    onInput={(event) => setName(event.currentTarget.value)}
                    class="mt-2"
                  />
                </>
              )}
            </>
          )}

          {current === "Ícone" && (
            <IconPicker
              name="icon"
              legend="Ícone"
              keys={PICKABLE_ICONS}
              value={icon}
              onChange={setIcon}
            />
          )}

          {current === "Cor" && (
            <>
              <Swatches
                name="color"
                legend="Cor"
                value={color}
                onChange={setColor}
                surface="surface"
              />

              {/* Prévia: é a primeira vez que ícone e cor aparecem juntos, onde vão morar. */}
              <p class={`${LABEL} mt-7`}>Prévia</p>
              <div class="mt-2 flex h-16 items-center gap-3 rounded-2xl bg-surface-2 px-3.5">
                <IconTile icon={icon} color={color} size={40} iconSize={20} shape="circle" />
                <span class="min-w-0 flex-1">
                  <span class="line-clamp-2 break-words text-[15px] font-medium">{trimmed}</span>
                  <span class="mt-0.5 block truncate text-[13px] text-muted">caixinha</span>
                </span>
                <span class="hf-num text-[15px] font-semibold">{brl(balance)}</span>
              </div>
            </>
          )}

          {current === "Meta" && (
            <>
              {/* Uma coluna: em duas, o campo de mês ficava com ~97 px e o marcador "mês de ano" era cortado. */}
              <div class="flex flex-col gap-2.5">
                <MoneyField
                  id="reserve-target"
                  label="Meta"
                  digits={targetDigits}
                  onDigits={setTargetDigits}
                />
                <div>
                  <label for="reserve-deadline" class={LABEL}>
                    Até quando
                  </label>
                  {/* Sem o ícone do app: o campo de mês já traz o do calendário do navegador. */}
                  <FieldShell>
                    <input
                      id="reserve-deadline"
                      type="month"
                      // Só ao criar: um prazo que já chegou é estado válido, e na edição o
                      // `min` travaria o Salvar de quem só quer renomear a caixinha.
                      min={editing === null ? shiftMonth(monthOf(today), 1) : undefined}
                      value={deadline}
                      onInput={(event) => setDeadline(event.currentTarget.value)}
                      class="min-w-0 flex-1 bg-transparent text-base outline-none"
                    />
                  </FieldShell>
                </div>
              </div>
              <p class={HINT}>Os dois são opcionais: sem eles a caixinha só guarda.</p>

              {(suggestion !== null || saved !== null) && (
                <div class="mt-4 flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-2">
                  <AccentIconBox size={32} iconSize={16} icon="calculator" />
                  <Toggle
                    class="hf-num min-w-0 flex-1"
                    checked={recurringOn}
                    onChange={(on) => {
                      setRecurringOn(on);
                      setRecurringTouched(true);
                    }}
                    label={
                      keepSaved
                        ? `Guardando ${compactBRL(saved)} todo mês`
                        : `Guardar ${wholeBRL(suggestion?.monthlyMinor ?? 0)} todo mês`
                    }
                    hint={
                      keepSaved
                        ? `Todo dia ${editing?.recurring?.day}${
                            suggestion === null
                              ? ""
                              : `. Para chegar em ${deadlineText} bastam ${wholeBRL(suggestion.monthlyMinor)} por mês`
                          }`
                        : suggestionHint
                    }
                  />
                </div>
              )}
            </>
          )}

          {current === "Prévia" && (
            <section aria-label="Prévia da caixinha">
              <div class="flex h-16 items-center gap-3 rounded-2xl bg-surface-2 px-3.5">
                <IconTile icon={icon} color={color} size={40} iconSize={20} shape="circle" />
                <span class="min-w-0 flex-1 line-clamp-2 break-words text-[15px] font-medium">
                  {trimmed}
                </span>
                <span class="hf-num text-[15px] font-semibold">{brl(balance)}</span>
              </div>
              <dl class="mt-3 divide-y divide-divider rounded-2xl bg-surface-2 px-3.5 text-sm">
                <PreviewRow label="Meta" value={target > 0 ? brl(target) : "Sem meta"} />
                <PreviewRow label="Prazo" value={deadline === "" ? "Sem prazo" : deadlineText} />
                <PreviewRow
                  label="Depósito mensal"
                  value={recurringAmountMinor === null ? "Desligado" : brl(recurringAmountMinor)}
                />
                {recurringAmountMinor !== null && (
                  <PreviewRow label="Dia" value={`Todo dia ${depositDay}`} />
                )}
              </dl>
              {recurringAmountMinor === null ? (
                <p class={HINT}>
                  {suggestion === null
                    ? "Sem depósito automático: você guarda quando quiser, pelo botão Guardar."
                    : `Sem depósito automático. Para guardar ${wholeBRL(suggestion.monthlyMinor)} todo mês, volte à Meta e ligue o depósito.`}
                </p>
              ) : (
                <p class={HINT}>
                  {editing !== null && editing.recurring?.amountMinor === recurringAmountMinor
                    ? "O depósito continua como está."
                    : `Começa em ${nextMonth}, todo dia ${depositDay}. Dá para desligar depois.`}
                </p>
              )}
            </section>
          )}

          {current === "Meses" && (
            <EmergencyGoalCard
              flat
              costMinor={showCost ? null : computedCost}
              fallbackMinor={showCost ? computedCost : null}
              costHint={
                showCost && computedCost !== null
                  ? "Vazio usa o custo pelos lançamentos"
                  : undefined
              }
              digits={overrideDigits}
              onDigits={setOverrideDigits}
              costLabel="Custo essencial por mês"
              multiple={multiple}
              onMultiple={setMultiple}
            />
          )}

          {current === "Depósito" && (
            <>
              <div class="rounded-2xl bg-surface-2 px-3.5 py-2">
                <Toggle
                  checked={recurringOn}
                  onChange={setRecurringOn}
                  label="Guardar todo mês"
                  hint={emergencyHint}
                />
              </div>
              {recurringOn && (
                <div class="mt-3">
                  <MoneyField
                    id="reserve-monthly"
                    label="Valor por mês"
                    digits={monthlyDigits}
                    onDigits={setMonthlyDigits}
                    hint={monthlyMinor <= 0 ? "Digite o valor por mês" : undefined}
                  />
                </div>
              )}
            </>
          )}

          {/* A lixeira mora no cabeçalho; o que ela faz com o dinheiro fica dito perto do Salvar. */}
          {editing !== null && isLast && (
            <p class={`${HINT} mt-5`}>Excluir pela lixeira: o saldo volta para o mês atual.</p>
          )}
        </div>
      </div>

      {problem !== null && (
        <p role="alert" class={`${FIELD_ERROR} mt-4`}>
          {problem}
        </p>
      )}

      {/*
        As `key` distintas não são decoração: sem elas os dois botões ocupam a
        mesma posição no JSX, o Preact reaproveita o nó e só troca o atributo
        `type`. O navegador executa a activation behavior do botão **depois**
        do handler — então o clique em "Continuar" avançava a etapa, o nó virava
        `submit`, e o formulário era submetido, criando a reserva antes da hora.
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
          <Button key="enviar" type="submit" icon="check" iconSide="left" class="flex-1">
            {finishLabel}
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
