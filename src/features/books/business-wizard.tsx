import { useState } from "preact/hooks";
import { BUSINESS_CATEGORIES, BUSINESS_METHODS } from "../../domain/defaults/defaults";
import type { ColorToken } from "../../domain/model/tokens";
import { TextField } from "../business/fields";
import { Icon } from "../icons/icon";
import { BUSINESS_ICONS } from "../icons/icon-set";
import { describeError } from "../session/session";
import { Button } from "../ui/button";
import { HINT, LABEL } from "../ui/field";
import { FooterBack, SheetFooter, SheetHeader } from "../ui/modal";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { Swatches } from "../ui/swatches";
import { useFieldFocus } from "../ui/use-field-focus";
import { useSwipeNav } from "../ui/use-swipe-nav";
import type { BusinessDraft } from "./seed";

const STEPS = ["Negócio", "Aparência", "Prévia"] as const;
type Step = (typeof STEPS)[number];

const MAX_NAME = 40;

/** O que a conta comercial muda no app: só texto, nada daqui grava. */
const CHANGES = [
  { icon: "briefcase", text: "Uma aba Negócio com bens e dívidas aparece na barra de baixo." },
  { icon: "arrows-split", text: "Os lançamentos do negócio ficam separados dos da casa." },
  { icon: "coins", text: "O pró-labore pode ir para a Casa como receita." },
] as const;

export interface BusinessWizardProps {
  /** Cria a conta e a ativa; rejeita sem gravar nada se falhar. */
  onCreate: (draft: BusinessDraft) => Promise<void>;
  onClose: () => void;
}

/**
 * "Criar conta comercial" em três etapas: nome do negócio, cor e ícone, e a prévia
 * do que será criado. Só a última grava, e grava tudo junto (a conta e o catálogo
 * de comércio): falhou, nada ficou pela metade e a pessoa tenta de novo.
 */
export function BusinessWizard({ onCreate, onClose }: BusinessWizardProps) {
  const [step, setStep] = useState<Step>("Negócio");
  const [dir, setDir] = useState<"next" | "back">("next");
  const [name, setName] = useState("");
  const [color, setColor] = useState<ColorToken>("sky");
  const [icon, setIcon] = useState<string>(BUSINESS_ICONS[0] ?? "store");
  // Falha ao criar: fica no pé. O erro do nome mora sob o campo e some quando ele é preenchido.
  const [problem, setProblem] = useState<string | null>(null);
  const [nameBlocked, setNameBlocked] = useState(false);
  const requestFocus = useFieldFocus();
  const [busy, setBusy] = useState(false);

  const trimmed = name.trim();
  const index = STEPS.indexOf(step);
  // Cor e ícone já nascem com um padrão: só o nome pode barrar.
  const maxReachable = trimmed === "" ? 0 : STEPS.length - 1;

  function goTo(next: Step) {
    const target = STEPS.indexOf(next);
    if (target > maxReachable) {
      if (step === "Negócio") {
        setNameBlocked(true);
        requestFocus("business-name");
      }
      return;
    }
    setProblem(null);
    setDir(target < index ? "back" : "next");
    setStep(next);
  }

  const swipe = useSwipeNav({ screens: STEPS, screen: step, enabled: !busy, onChange: goTo });
  // O arraste do app mora no <main>, que contém este sheet: sem parar a propagação,
  // arrastar o assistente trocaria de aba por baixo do modal.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };

  async function create() {
    if (busy) return;
    if (trimmed === "") {
      setStep("Negócio");
      setNameBlocked(true);
      requestFocus("business-name");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await onCreate({ name: trimmed, color, icon });
      onClose();
    } catch (cause) {
      // Nada foi gravado: o lote é tudo ou nada, e as escolhas ficam para tentar de novo.
      setProblem(`Nada foi criado. ${describeError(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  function handleNext() {
    const next = STEPS[index + 1];
    if (next !== undefined) goTo(next);
  }

  return (
    <div class="flex flex-col">
      <SheetHeader title="Criar conta comercial" onClose={onClose} />

      <div class="mt-5">
        <Progress
          steps={STEPS}
          current={index}
          maxReachable={maxReachable}
          onGo={(i) => goTo(STEPS[i] ?? step)}
          aside={
            <StepCarets
              current={index}
              maxReachable={maxReachable}
              onGo={(i) => goTo(STEPS[i] ?? step)}
            />
          }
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
        <div key={step} data-dir={dir} class="hf-step mt-5">
          {step === "Negócio" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleNext();
              }}
            >
              <h4 class="mb-5 text-[26px] leading-[1.2] font-bold tracking-[-0.02em]">
                Como se chama o negócio?
              </h4>
              <TextField
                id="business-name"
                label="Nome do negócio"
                icon="pencil-simple"
                value={name}
                onValue={(value) => {
                  setProblem(null);
                  setName(value);
                }}
                error={nameBlocked && trimmed === "" ? "Informe o nome do negócio." : null}
                maxLength={MAX_NAME}
                placeholder="Padaria, Studio de Beleza…"
              />
              <p class={HINT}>Aparece no seletor de conta e no Início.</p>
              <div class="mt-4 rounded-[20px] bg-surface-2 p-4">
                <h5 class="text-[13px] font-semibold text-muted">O que muda</h5>
                <ul class="mt-3 space-y-3 text-sm">
                  {CHANGES.map((item) => (
                    <li key={item.icon} class="flex items-start gap-3">
                      <Icon name={item.icon} size={18} class="mt-0.5 shrink-0 text-accent" />
                      <span class="text-pretty">{item.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </form>
          )}

          {step === "Aparência" && (
            <>
              <h4 class="text-[26px] leading-[1.2] font-bold tracking-[-0.02em]">
                Escolha a cor e o ícone
              </h4>
              <p class="mt-1.5 mb-5 text-[15px] text-muted">
                Eles ajudam a saber em qual conta você está.
              </p>
              <Swatches
                name="business-color"
                legend="Cor do negócio"
                value={color}
                onChange={setColor}
                surface="surface"
              />
              <fieldset class="mt-6">
                <legend class={LABEL}>Ícone</legend>
                <div class="mt-2 grid grid-cols-4 gap-2.5">
                  {BUSINESS_ICONS.map((key) => {
                    const on = icon === key;
                    return (
                      <label
                        key={key}
                        class={`hf-press grid aspect-square cursor-pointer place-items-center rounded-[18px]
                          has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                            on ? "hf-selected text-accent" : "bg-surface-2 text-fg"
                          }`}
                      >
                        <input
                          type="radio"
                          name="business-icon"
                          value={key}
                          aria-label={key}
                          checked={on}
                          onChange={() => setIcon(key)}
                          class="sr-only"
                        />
                        <Icon name={key} size={24} />
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </>
          )}

          {step === "Prévia" && (
            <>
              <div class="rounded-[20px] bg-surface-2 p-4">
                <h5 class="text-[13px] font-semibold text-muted">Prévia</h5>
                <span class="mt-3 inline-flex h-9 max-w-full items-center gap-2 rounded-full bg-surface pr-3 pl-1.5 text-[13px] font-semibold">
                  <span
                    aria-hidden="true"
                    class="grid size-6 shrink-0 place-items-center rounded-full bg-accent-900 text-accent"
                  >
                    <Icon name={icon} size={14} />
                  </span>
                  <span class="min-w-0 truncate">
                    <span data-testid="business-preview-name">{trimmed}</span>{" "}
                    <span class="font-normal text-muted">· Comercial</span>
                  </span>
                </span>
              </div>
              <ul class="mt-3 space-y-2 text-sm text-fg">
                <li class="flex items-start gap-2">
                  <Icon name="check" size={16} class="mt-0.5 text-accent" />
                  {BUSINESS_CATEGORIES.length} categorias de comércio (Vendas, Fornecedores,
                  Aluguel…)
                </li>
                <li class="flex items-start gap-2">
                  <Icon name="check" size={16} class="mt-0.5 text-accent" />
                  {BUSINESS_METHODS.length} formas de pagamento (Pix, Dinheiro, Boleto…)
                </li>
                <li class="flex items-start gap-2">
                  <Icon name="check" size={16} class="mt-0.5 text-accent" />
                  Sua conta pessoal não muda
                </li>
              </ul>
              <p class={HINT}>
                Com o hub ligado, atualize todos os aparelhos e o hub antes de criar a conta: uma
                versão antiga mistura os lançamentos.
              </p>
            </>
          )}
        </div>
      </div>

      {problem !== null && (
        <p role="alert" class="mt-4 text-sm text-danger-fg">
          {problem}
        </p>
      )}

      <SheetFooter>
        {index > 0 && (
          <FooterBack
            key="voltar"
            compact={step === "Prévia"}
            onClick={() => goTo(STEPS[index - 1] ?? step)}
          />
        )}
        {step === "Prévia" ? (
          <Button
            key="criar"
            icon="check"
            iconSide="left"
            class="flex-1"
            disabled={busy}
            onClick={create}
            aria-label="Criar conta comercial"
          >
            Criar conta
          </Button>
        ) : (
          <Button key="continuar" class="flex-1" onClick={handleNext}>
            Continuar
          </Button>
        )}
      </SheetFooter>
    </div>
  );
}
