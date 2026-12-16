import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { describeError } from "../session/session";
import { Button } from "./button";
import { HoldToDelete } from "./hold-button";
import { FooterBack, SheetFooter, SheetHeader } from "./modal";
import { Progress } from "./progress";
import { StepCarets } from "./step-carets";
import { type FieldProblem, useFieldFocus } from "./use-field-focus";
import { useSwipeNav } from "./use-swipe-nav";

/**
 * Por que uma etapa não deixa avançar. `field` é o id do controle culpado: o sheet o foca
 * e entrega a mensagem a quem desenha o campo (`StepContext.error`), para ela ficar logo
 * abaixo dele. Sem `field`, a mensagem cai no pé da etapa.
 */
export type StepProblem = FieldProblem;

/** O que `renderStep` recebe além do nome da etapa. */
export interface StepContext {
  /** Mensagem do toque bloqueado para o campo `id`, ou nulo; some quando o campo é corrigido. */
  error: (id: string) => string | null;
}

export interface StepSheetProps {
  title: string;
  /** Linha sob o título (ex.: "Conta de água · mensal"). */
  subtitle?: string;
  /** Nomes das etapas, na ordem. A última é a prévia, onde mora o botão que grava. */
  steps: readonly string[];
  /** Por que a etapa `index` não deixa avançar, ou nulo. Só olha os campos dela. */
  validate: (index: number) => StepProblem | null;
  /** Aviso ao vivo da etapa atual (ex.: saldo maior que o original); some quando a pessoa corrige. */
  liveProblem?: string | null;
  renderStep: (step: string, context: StepContext) => ComponentChildren;
  /** Rótulo do botão da prévia, que nomeia a ação ("Salvar bem"). */
  finishLabel: string;
  /** Grava; rejeitar mantém o sheet aberto com o motivo e as escolhas intactas. */
  onFinish: () => Promise<unknown>;
  /** Só na edição: a lixeira que exige segurar. */
  onDelete?: () => Promise<unknown>;
  deleteLabel?: string;
  onClose: () => void;
  /** Etapa de abertura (ex.: um link que já trouxe tudo abre na prévia). Padrão: a primeira. */
  initialIndex?: number;
}

/**
 * Esqueleto multi-etapa dos sheets de bens e dívidas (regra do projeto: formulário
 * nunca é uma tela longa só): `Progress`, setas, arraste, e a última etapa mostra o
 * que será gravado. Só ela grava.
 *
 * O avanço é travado pela primeira etapa inválida: dá para voltar e pular para trás
 * à vontade, mas não para a prévia com o nome em branco.
 */
export function StepSheet({
  title,
  subtitle,
  steps,
  validate,
  liveProblem = null,
  renderStep,
  finishLabel,
  onFinish,
  onDelete,
  deleteLabel = "Excluir",
  onClose,
  initialIndex = 0,
}: StepSheetProps) {
  // Fora da faixa cairia numa etapa que não existe e num sheet vazio.
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(Math.trunc(initialIndex) || 0, steps.length - 1)),
  );
  const [dir, setDir] = useState<"next" | "back">("next");
  // Falha ao gravar/excluir: fica até a pessoa navegar ou tentar de novo.
  const [problem, setProblem] = useState<string | null>(null);
  // Tentou avançar com a etapa inválida: guarda o campo culpado ("" se a mensagem não tem
  // campo). O aviso acompanha esse campo e some quando ele é corrigido, em vez de ficar
  // grudado depois do erro já resolvido, e sem acusar o campo seguinte antes do toque.
  const [blocked, setBlocked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requestFocus = useFieldFocus();

  const last = steps.length - 1;
  const step = steps[index] ?? "";
  const firstInvalid = steps.findIndex((_, i) => i < last && validate(i) !== null);
  const maxReachable = firstInvalid === -1 ? last : firstInvalid;

  function goTo(requested: number) {
    const target = Math.max(0, Math.min(requested, maxReachable));
    setProblem(null);
    const culprit = target < requested ? validate(target) : null;
    setBlocked(culprit === null ? null : (culprit.field ?? ""));
    if (culprit !== null) requestFocus(culprit.field);
    if (target === index) return;
    setDir(target < index ? "back" : "next");
    setIndex(target);
  }

  const swipe = useSwipeNav({
    screens: steps,
    screen: step,
    enabled: !busy,
    onChange: (next) => goTo(steps.indexOf(next)),
  });
  // O arraste do app mora no <main>, que contém este sheet: sem parar a propagação,
  // arrastar o formulário trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  async function run(work: () => Promise<unknown>, failure: string) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setBlocked(null);
    try {
      await work();
      onClose();
    } catch (cause) {
      // O sheet fica aberto: as escolhas continuam na tela para tentar de novo.
      setProblem(`${failure} ${describeError(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    if (firstInvalid !== -1) {
      goTo(last);
      return;
    }
    void run(onFinish, "Não foi salvo.");
  }

  // Recalculado a cada render: corrigir o campo apaga o erro sem novo toque.
  const current = blocked !== null ? validate(index) : null;
  const blockedProblem = current !== null && (current.field ?? "") === blocked ? current : null;
  const context: StepContext = {
    error: (id) => (blockedProblem?.field === id ? blockedProblem.message : null),
  };
  // Mensagem sem campo (ou de falha ao gravar) fica no pé; a de campo mora sob ele.
  const shown =
    problem ??
    (blockedProblem !== null && !blockedProblem.field ? blockedProblem.message : null) ??
    liveProblem;

  return (
    <div class="flex flex-col">
      <SheetHeader
        title={title}
        subtitle={subtitle}
        onClose={onClose}
        actions={
          onDelete === undefined ? undefined : (
            <HoldToDelete
              label={deleteLabel}
              onConfirm={() => void run(onDelete, "Não foi excluído.")}
            />
          )
        }
      />

      <div class="mt-5">
        <Progress
          steps={steps}
          current={index}
          maxReachable={maxReachable}
          onGo={(i) => goTo(i)}
          aside={<StepCarets current={index} maxReachable={maxReachable} onGo={goTo} />}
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
        <form
          key={step}
          data-dir={dir}
          class="hf-step mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (index < last) goTo(index + 1);
          }}
        >
          {renderStep(step, context)}
          {/* Enter num campo avança: sem botão de envio, o form nativo não dispararia `submit`. */}
          <button type="submit" class="sr-only" tabIndex={-1} aria-hidden="true" />
        </form>
      </div>

      {shown !== null && (
        <p role="alert" class="mt-4 text-sm text-danger-fg">
          {shown}
        </p>
      )}

      <SheetFooter>
        {index === 0 ? (
          <Button key="cancelar" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        ) : (
          <FooterBack key="voltar" compact={index === last} onClick={() => goTo(index - 1)} />
        )}
        {index === last ? (
          <Button
            key="salvar"
            icon="check"
            iconSide="left"
            class="flex-1"
            disabled={busy}
            onClick={finish}
          >
            {finishLabel}
          </Button>
        ) : (
          <Button key="continuar" class="flex-1" onClick={() => goTo(index + 1)}>
            Continuar
          </Button>
        )}
      </SheetFooter>
    </div>
  );
}
