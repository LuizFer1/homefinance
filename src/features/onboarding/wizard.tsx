import { useState } from "preact/hooks";
import type { ColorToken } from "../../domain/model/tokens";
import type { UserDraft } from "../../domain/model/user";
import { BrandMark } from "../brand/brand-mark";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { Avatar, initialsFor } from "../profile/avatar-view";
import { describeError } from "../session/session";
import { Button } from "../ui/button";
import { LABEL } from "../ui/field";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { Swatches } from "../ui/swatches";
import { useSwipeNav } from "../ui/use-swipe-nav";

export interface OnboardingWizardProps {
  onComplete: (draft: UserDraft) => Promise<void> | void;
  /** Pipeline da foto, injetado: `happy-dom` não tem canvas. */
  processFile: (file: Blob) => Promise<string>;
}

const STEPS = ["Nome", "Cor", "Foto"] as const;

/** Título e apoio por etapa, como nas pranchas (Nome, Cor e Foto). */
const TITLES = ["Como quer ser chamado?", "Escolha sua cor", "Foto ou inicial?"] as const;

const SUPPORT = [
  "É assim que o app fala com você e mostra quem lançou cada coisa.",
  "Ajuda a ver de longe quem lançou o quê.",
  "Aparece no Início e ao lado do que você lança.",
] as const;

const NOTE =
  "flex items-start gap-3 rounded-[18px] bg-surface px-4 py-3.5 text-sm text-muted " +
  "shadow-[var(--hf-card-ring)]";
const OPTION = "flex items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-left";
const OPTION_ON = "bg-accent-900 shadow-[inset_0_0_0_2px_var(--color-accent)]";
const OPTION_OFF = "bg-surface shadow-[var(--hf-card-ring)]";
const OPTION_TILE = "grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2";

/** Bolinha de seleção da prancha: anel de 2px, miolo de acento quando marcada. */
function Radio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`grid size-[22px] shrink-0 place-items-center rounded-full border-2 ${
        on ? "border-accent" : "border-muted"
      }`}
    >
      {on && <span class="size-2.5 rounded-full bg-accent" />}
    </span>
  );
}

/**
 * Boas-vindas em três decisões: nome, cor, foto.
 *
 * Bloqueia o app enquanto não concluído — não há tela por trás dele que faça
 * sentido sem um autor. A **foto é a única etapa pulável**: exigi-la contraria
 * "nenhuma conta obrigatória" do README. Sem foto, o avatar é a inicial sobre a
 * cor escolhida, e isso é um estado final legítimo, não degradação.
 *
 * As ações ficam presas embaixo, ao alcance do polegar: a coluna ocupa a altura
 * da tela e o rodapé é empurrado para o fim dela.
 */
export function OnboardingWizard({ onComplete, processFile }: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [name, setName] = useState("");
  const [color, setColor] = useState<ColorToken>("slate");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const nameValid = trimmed !== "";
  // Cor já nasce com um padrão e a foto é opcional, então só o nome bloqueia.
  const maxReachable = nameValid ? STEPS.length - 1 : 0;
  const isLast = step === STEPS.length - 1;

  function validateName(): boolean {
    if (!nameValid) {
      setProblem("Informe seu nome.");
      return false;
    }
    setProblem(null);
    return true;
  }

  function goTo(index: number) {
    if (index < 0 || index >= STEPS.length) return;
    if (step === 0 && index > 0 && !validateName()) return;
    setProblem(null);
    setDir(index < step ? "back" : "next");
    setStep(index);
  }

  async function handleFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file === undefined) return;

    try {
      setAvatar(await processFile(file));
      setProblem(null);
    } catch (cause) {
      // A foto anterior fica: uma tentativa falha não pode apagar o que já valia.
      setProblem(describeError(cause));
    } finally {
      // Sem isto, escolher o mesmo arquivo de novo não dispara `change`.
      input.value = "";
    }
  }

  async function handleSubmit(event: Event) {
    event.preventDefault();
    // Enter no campo do nome submete o form: nas etapas de antes da última isso
    // é "continuar", e só a última conclui o cadastro.
    if (!isLast) {
      goTo(step + 1);
      return;
    }
    if (!validateName()) {
      setStep(0);
      return;
    }

    setSaving(true);
    try {
      await onComplete({ name: trimmed, color, avatar });
    } catch (cause) {
      // Erro mantém o wizard na tela: avançar deixaria o usuário num app sem
      // perfil, e o lote atômico garante que nada foi gravado pela metade.
      setProblem(describeError(cause));
    } finally {
      setSaving(false);
    }
  }

  const swipe = useSwipeNav({
    screens: STEPS,
    screen: STEPS[step] ?? STEPS[0],
    enabled: true,
    onChange: (id) => goTo(STEPS.indexOf(id)),
  });

  return (
    <form
      onSubmit={handleSubmit}
      class="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6
        pt-[max(4rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
    >
      {step === 0 && (
        <div class="mb-[22px] flex items-center gap-2.5">
          <BrandMark size={44} />
          <span class="text-[22px] tracking-[-0.015em]">
            <b class="font-bold">Home</b>
            <span class="font-normal">Finance</span>
          </span>
        </div>
      )}

      {/* Os carets de 36px engordariam a linha de 18px: a margem negativa devolve o recuo da prancha. */}
      <div class="-my-[15px]">
        <Progress
          steps={STEPS}
          current={step}
          maxReachable={maxReachable}
          onGo={goTo}
          aside={<StepCarets current={step} maxReachable={maxReachable} onGo={goTo} />}
        />
      </div>

      <div
        class="flex-1 touch-pan-y"
        onPointerDown={swipe.onPointerDown}
        onPointerMove={swipe.onPointerMove}
        onPointerUp={swipe.onPointerUp}
        onPointerCancel={swipe.onPointerCancel}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        <div key={step} data-dir={dir} class="hf-step">
          <h1 class="mt-[22px] text-[28px] leading-[1.15] font-bold tracking-[-0.02em]">
            {TITLES[step]}
          </h1>
          <p class="mt-2 text-[15px] text-muted text-pretty">{SUPPORT[step]}</p>

          {step === 0 && (
            <>
              <div class="mt-[22px]">
                <label class={LABEL} for="onboarding-name">
                  Seu nome ou apelido
                </label>
                <div
                  class="mt-2 flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-surface-2 px-4
                    shadow-[inset_0_0_0_1px_var(--color-divider)] transition-shadow duration-150
                    focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]"
                >
                  <Icon name="pencil-simple" size={20} class="shrink-0 text-muted" />
                  <input
                    id="onboarding-name"
                    name="name"
                    type="text"
                    autocomplete="off"
                    placeholder="Como te chamamos?"
                    class="min-w-0 flex-1 bg-transparent p-0 text-base font-medium text-fg
                      outline-none placeholder:text-muted focus-visible:outline-none"
                    value={name}
                    onInput={(event) => setName(event.currentTarget.value)}
                  />
                </div>
              </div>

              <div class={`${NOTE} mt-[22px]`}>
                <Icon name="lock-simple" size={20} class="mt-0.5 shrink-0 text-accent" />
                <p>
                  <b class="font-semibold text-fg">Fica só neste aparelho.</b> Sem conta, sem e-mail
                  e sem senha. Você pode mudar depois.
                </p>
              </div>
            </>
          )}

          {step === 1 && (
            <div class="mt-[22px]">
              <div class="grid place-items-center py-1.5">
                <span
                  class="rounded-full"
                  style={{
                    boxShadow: `0 0 0 2px var(--color-bg), 0 0 0 4px ${cssVarForToken(color)}`,
                  }}
                >
                  <Avatar name={trimmed} color={color} avatar={null} size={128} />
                </span>
              </div>

              <Swatches
                name="color"
                legend="Sua cor"
                value={color}
                onChange={setColor}
                surface="bg"
                labels
                class="mt-[22px]"
              />

              <div class={`${NOTE} mt-[22px]`}>
                <Icon name="users" size={20} class="mt-0.5 shrink-0 text-accent" />
                <p>
                  Cada pessoa da casa tem a sua cor. Se ela já estiver em uso, você escolhe outra ao
                  parear com o hub.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div class="mt-[22px]">
              <div class="grid place-items-center py-1.5">
                <Avatar name={trimmed} color={color} avatar={avatar} size={128} />
              </div>

              <div class="mt-[22px] flex flex-col gap-2.5">
                <button
                  type="button"
                  aria-pressed={avatar === null}
                  onClick={() => setAvatar(null)}
                  class={`hf-press ${OPTION} ${avatar === null ? OPTION_ON : OPTION_OFF}`}
                >
                  <span class={OPTION_TILE}>
                    <Avatar name={trimmed} color={color} avatar={null} size={24} />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[15px] font-semibold">Usar a inicial</span>
                    <span class="block text-[13px] text-muted">
                      A letra {initialsFor(trimmed).slice(0, 1)} na sua cor
                    </span>
                  </span>
                  <Radio on={avatar === null} />
                </button>

                <label
                  class={`hf-press ${OPTION} ${avatar !== null ? OPTION_ON : OPTION_OFF} cursor-pointer
                    has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent`}
                >
                  <span class={OPTION_TILE}>
                    <Icon name="image" size={20} />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[15px] font-semibold">
                      {avatar === null ? "Escolher uma foto" : "Trocar a foto"}
                    </span>
                    <span class="block text-[13px] text-muted">Da galeria do celular</span>
                  </span>
                  <Radio on={avatar !== null} />
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Escolher foto"
                    onChange={handleFile}
                    class="sr-only"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {problem !== null && (
        <p role="alert" class="mt-5 text-[15px] text-danger-fg">
          {problem}
        </p>
      )}

      {/*
        As `key` distintas não são decoração — ver o comentário gêmeo em
        `transaction-wizard.tsx`. Sem elas, ir da cor para a foto concluía o
        cadastro na hora: a etapa da foto nunca chegava a aparecer.
      */}
      <div class="mt-auto flex gap-2.5 pt-8">
        {step > 0 && (
          <Button key="voltar" variant="secondary" onClick={() => goTo(step - 1)}>
            Voltar
          </Button>
        )}
        {isLast ? (
          <Button key="enviar" type="submit" disabled={saving} class="flex-1">
            {saving ? "Salvando..." : "Começar"}
          </Button>
        ) : (
          <Button
            key="avancar"
            // Parece desabilitado sem nome, mas continua clicável: o toque é o
            // que mostra o motivo, e um botão morto não explica nada.
            aria-disabled={step === 0 && !nameValid}
            class={`flex-1 ${step === 0 && !nameValid ? "opacity-45" : ""}`}
            onClick={() => goTo(step + 1)}
          >
            Continuar
          </Button>
        )}
      </div>
    </form>
  );
}
