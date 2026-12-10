import { useState } from "preact/hooks";
import type { ColorToken } from "../../domain/model/tokens";
import type { UserDraft } from "../../domain/model/user";
import { BrandMark } from "../brand/brand-mark";
import { cssVarForToken, onTokenColor, tileStyle } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { Avatar, initialsFor } from "../profile/avatar-view";
import { describeError } from "../session/session";
import { AuthorBadge } from "../transactions/pick-parts";
import { Button } from "../ui/button";
import { StatusChip } from "../ui/chip";
import { Field } from "../ui/form-field";
import { signedBRL } from "../ui/money";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { Swatches } from "../ui/swatches";
import { useFieldFocus } from "../ui/use-field-focus";
import { useSwipeNav } from "../ui/use-swipe-nav";

export interface OnboardingWizardProps {
  onComplete: (draft: UserDraft) => Promise<void> | void;
  /** Pipeline da foto, injetado: `happy-dom` não tem canvas. */
  processFile: (file: Blob) => Promise<string>;
}

const STEPS = ["Nome", "Foto", "Cor", "Prévia"] as const;

/** Título e apoio por etapa, na ordem das pranchas (Nome, Foto, Cor e Prévia). */
const TITLES = [
  "Como quer ser chamado?",
  "Foto ou inicial?",
  "Escolha sua cor",
  "Assim seus lançamentos vão aparecer",
] as const;

const SUPPORT = [
  "É assim que o app fala com você e mostra quem lançou cada coisa.",
  "Aparece no Início e ao lado do que você lança.",
  "Ajuda a ver de longe quem lançou o quê.",
  "Uma prévia com o seu nome e a sua cor.",
] as const;

/** Linhas de exemplo da Prévia: valores fixos, só para mostrar a forma da linha. */
const SAMPLES = [
  {
    title: "Supermercado",
    sub: "Alimentação · Pix",
    minor: 41238,
    icon: "shopping-cart",
    tag: "sky",
  },
  { title: "Combustível", sub: "Transporte · Dinheiro", minor: 25000, icon: "car", tag: "fuchsia" },
] as const;

const NOTE =
  "flex items-start gap-3 rounded-[18px] bg-surface px-4 py-3.5 text-sm text-muted " +
  "shadow-[var(--hf-card-ring)]";
const OPTION = "flex items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-left";
const OPTION_ON = "bg-accent-900 shadow-[inset_0_0_0_2px_var(--color-accent)]";
const OPTION_OFF = "bg-surface shadow-[var(--hf-card-ring)]";
const OPTION_TILE = "grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2";
const OPTION_FOCUS =
  "cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent";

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

/** Bolinha de autor da Prévia: a cor é da pessoa; `ink` é a letra medida para essa cor. */
function Dot({
  color,
  ink,
  size,
  children,
}: {
  color: string;
  ink: string;
  size: number;
  children: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: color,
        color: ink,
        fontSize: `${size === 18 ? 10 : 12}px`,
      }}
      class="inline-grid shrink-0 place-items-center rounded-full leading-none font-bold"
    >
      {children}
    </span>
  );
}

/**
 * Boas-vindas em quatro etapas: nome, foto, cor e prévia.
 *
 * Bloqueia o app enquanto não concluído — não há tela por trás dele que faça
 * sentido sem um autor. **Só a Prévia grava** ("Começar"): é a última chance de
 * ver o resultado antes de virar perfil. A foto é pulável: exigi-la contraria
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
  // Galeria e câmera caem no mesmo pipeline; a origem só decide qual opção fica marcada.
  const [source, setSource] = useState<"gallery" | "camera">("gallery");
  // Falha de foto ou de gravação: fica no pé. O erro do nome mora sob o campo.
  const [problem, setProblem] = useState<string | null>(null);
  // Tocou "Continuar" sem nome: o erro acompanha o campo e some quando ele é preenchido.
  const [nameBlocked, setNameBlocked] = useState(false);
  const requestFocus = useFieldFocus();
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const nameValid = trimmed !== "";
  // Foto e cor já nascem com um padrão, então só o nome bloqueia.
  const maxReachable = nameValid ? STEPS.length - 1 : 0;
  const isLast = step === STEPS.length - 1;
  const initial = initialsFor(trimmed).slice(0, 1);
  // A legenda da etapa Foto diz o que o avatar mostra (as mesmas letras de `initialsFor`); a
  // bolinha da Prévia, ao lado do lançamento, é uma letra só de propósito.
  const initials = initialsFor(trimmed);
  const fromGallery = avatar !== null && source === "gallery";
  const fromCamera = avatar !== null && source === "camera";

  function validateName(): boolean {
    if (!nameValid) {
      setNameBlocked(true);
      setProblem(null);
      requestFocus("onboarding-name");
      return false;
    }
    setNameBlocked(false);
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

  async function handleFile(event: Event, from: "gallery" | "camera") {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file === undefined) return;

    try {
      setAvatar(await processFile(file));
      setSource(from);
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
    // é "continuar", e só a Prévia conclui o cadastro.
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
      {/* Em todas as etapas: a logo só na primeira fazia a barra de progresso saltar ~66px
          entre a 1 e a 2, e o conteúdo pulava junto. */}
      <div class="mb-[22px] flex items-center gap-2.5">
        <BrandMark size={44} />
        <span class="text-[22px] tracking-[-0.015em]">
          <b class="font-bold">Home</b>
          <span class="font-normal">Finance</span>
        </span>
      </div>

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
              <Field
                id="onboarding-name"
                label="Seu nome ou apelido"
                error={nameBlocked && !nameValid ? "Informe seu nome." : null}
                class="mt-[22px]"
              >
                {(control) => (
                  <div
                    class="flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-surface-2 px-4
                      shadow-[inset_0_0_0_1px_var(--color-divider)] transition-shadow duration-150
                      focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]
                      has-[[aria-invalid=true]]:shadow-[inset_0_0_0_2px_var(--color-danger)]
                      has-[[aria-invalid=true]]:focus-within:shadow-[inset_0_0_0_2px_var(--color-danger)]"
                  >
                    <Icon name="pencil-simple" size={20} class="shrink-0 text-muted" />
                    <input
                      {...control}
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
                )}
              </Field>

              <div class={`${NOTE} mt-[22px]`}>
                <Icon name="lock-simple" size={20} class="mt-0.5 shrink-0 text-accent" />
                <p>
                  <b class="font-semibold text-fg">Fica só neste aparelho.</b> Sem cadastro, sem
                  e-mail e sem senha. Você pode mudar depois.
                </p>
              </div>
            </>
          )}

          {step === 1 && (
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
                      {initials.length === 1 ? "A letra" : "As letras"} {initials} na sua cor
                    </span>
                  </span>
                  <Radio on={avatar === null} />
                </button>

                <label
                  class={`hf-press ${OPTION} ${fromGallery ? OPTION_ON : OPTION_OFF} ${OPTION_FOCUS}`}
                >
                  <span class={OPTION_TILE}>
                    <Icon name="image" size={20} />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[15px] font-semibold">
                      {fromGallery ? "Trocar a foto" : "Escolher uma foto"}
                    </span>
                    <span class="block text-[13px] text-muted">Da galeria do celular</span>
                  </span>
                  <Radio on={fromGallery} />
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Escolher foto"
                    onChange={(event) => handleFile(event, "gallery")}
                    class="sr-only"
                  />
                </label>

                <label
                  class={`hf-press ${OPTION} ${fromCamera ? OPTION_ON : OPTION_OFF} ${OPTION_FOCUS}`}
                >
                  <span class={OPTION_TILE}>
                    <Icon name="camera" size={20} />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[15px] font-semibold">
                      {fromCamera ? "Tirar outra foto" : "Tirar uma foto"}
                    </span>
                    <span class="block text-[13px] text-muted">Com a câmera agora</span>
                  </span>
                  <Radio on={fromCamera} />
                  {/* `capture="user"` abre a câmera frontal; sem câmera o navegador cai na galeria. */}
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    aria-label="Tirar foto"
                    onChange={(event) => handleFile(event, "camera")}
                    class="sr-only"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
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

              {/* Sem a frase "se já estiver em uso…": o pareamento não pergunta cor. */}
              <div class={`${NOTE} mt-[22px]`}>
                <Icon name="users" size={20} class="mt-0.5 shrink-0 text-accent" />
                <p>Cada pessoa da casa tem a sua cor.</p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div class="mt-[22px] flex flex-col gap-[22px]">
              <div class="flex flex-col gap-2">
                <div class="flex items-center justify-between px-1">
                  <h2 class="text-[13px] font-semibold text-muted">Hoje</h2>
                  <StatusChip tone="outline">Exemplo</StatusChip>
                </div>
                <div class="rounded-[20px] bg-surface px-3.5 shadow-[var(--hf-card-ring)]">
                  {SAMPLES.map((row, index) => (
                    <div
                      key={row.title}
                      class={`flex min-h-16 items-center gap-2.5 py-3 ${
                        index === 0 ? "border-b border-divider" : ""
                      }`}
                    >
                      <span class="relative block shrink-0">
                        <span
                          class="grid size-10 place-items-center rounded-full"
                          style={tileStyle(row.tag)}
                        >
                          <Icon name={row.icon} size={18} />
                        </span>
                        {index === 0 ? (
                          <AuthorBadge name={trimmed} color={color} avatar={avatar} />
                        ) : (
                          <span class="absolute -right-[3px] -bottom-[3px] grid rounded-full shadow-[0_0_0_2px_var(--color-surface)]">
                            <Dot
                              color="var(--color-neutral-500)"
                              ink="var(--color-on-neutral)"
                              size={18}
                            >
                              ?
                            </Dot>
                          </span>
                        )}
                      </span>
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-[15px] font-medium">{row.title}</div>
                        <div class="mt-0.5 truncate text-[13px] text-muted">{row.sub}</div>
                      </div>
                      <span class="hf-num shrink-0 text-[15px] font-semibold whitespace-nowrap">
                        {signedBRL(-row.minor)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <ul class="flex flex-col gap-3 text-sm">
                <li class="flex items-center gap-3">
                  <Dot color={cssVarForToken(color)} ink={onTokenColor(color)} size={24}>
                    {initial}
                  </Dot>
                  <span>
                    A bolinha com a sua inicial e a sua cor marca o que <b>você</b> lançou.
                  </span>
                </li>
                <li class="flex items-center gap-3">
                  <Dot color="var(--color-neutral-500)" ink="var(--color-on-neutral)" size={24}>
                    ?
                  </Dot>
                  <span>
                    Os lançamentos de quem mora com você chegam com a cor da pessoa, se vocês
                    sincronizarem.
                  </span>
                </li>
                <li class="flex items-center gap-3">
                  <span
                    class="grid size-6 shrink-0 place-items-center rounded-full"
                    style={tileStyle("sky")}
                  >
                    <Icon name="shopping-cart" size={13} />
                  </span>
                  <span>O círculo maior mostra a categoria.</span>
                </li>
              </ul>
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
        `transaction-wizard.tsx`. Sem elas, ir da cor para a prévia concluía o
        cadastro na hora: a etapa da prévia nunca chegava a aparecer.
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
            // Sem nome continua clicável, e o toque é o que mostra o motivo (um botão morto não
            // explica nada). Decisão revista na #179 (ONB-1): ele não imita mais um botão
            // desligado, porque a 45% de opacidade o rótulo ficava em 2,24:1 no claro e 3,05:1
            // no escuro e a pessoa nem tentava tocar. Cor cheia sempre; `aria-disabled` segue
            // dizendo ao leitor de tela que falta o nome.
            aria-disabled={step === 0 && !nameValid}
            class="flex-1"
            onClick={() => goTo(step + 1)}
          >
            Continuar
          </Button>
        )}
      </div>
    </form>
  );
}
