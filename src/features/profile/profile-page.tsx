import { useState } from "preact/hooks";
import type { ColorToken } from "../../domain/model/tokens";
import type { User, UserDraft } from "../../domain/model/user";
import { COLOR_TOKENS } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { describeError } from "../session/session";
import { Button, OUTLINE } from "../ui/button";
import { FIELD_PAGE, LABEL } from "../ui/field";
import { Field } from "../ui/form-field";
import { PageHeader } from "../ui/page-header";
import { Swatches } from "../ui/swatches";
import { useFieldFocus } from "../ui/use-field-focus";
import { Avatar } from "./avatar-view";
import type { ProfileStore } from "./store";

export interface ProfilePageProps {
  profile: User;
  store: ProfileStore;
  /** Pipeline da foto, injetado: `happy-dom` não tem canvas. */
  processFile: (file: Blob) => Promise<string>;
  onBack: () => void;
  /** Avisa a cor em escolha, para o brilho do topo acompanhar antes de salvar. */
  onColorPreview?: (token: string) => void;
  /**
   * Limpa o alerta global (`session.error`). A falha de salvar aparece aqui,
   * perto do botão; sem isto o mesmo erro sairia também no topo da tela.
   */
  onDismissGlobalError?: () => void;
}

/**
 * Token da paleta fechada, ou o padrão do wizard.
 *
 * Uma linha vinda do sync com versão mais nova pode trazer um token que esta
 * versão não conhece. No formulário só a paleta conhecida é selecionável; token desconhecido cai no
 * padrão em vez de travar o rádio sem opção marcada.
 */
function asColorToken(value: string): ColorToken {
  return (COLOR_TOKENS as readonly string[]).includes(value) ? (value as ColorToken) : "slate";
}

/**
 * Edição do perfil local: nome, cor e foto numa tela só.
 *
 * Diferente do wizard (três etapas obrigatórias na primeira vez), aqui a pessoa
 * já tem perfil e só quer ajustar um campo. Wizard de novo seria atrito. O
 * draft vai inteiro: o repositório não grava quando nada mudou, então "Salvar"
 * sem mudança só fecha.
 */
export function ProfilePage({
  profile,
  store,
  processFile,
  onBack,
  onColorPreview,
  onDismissGlobalError,
}: ProfilePageProps) {
  const [name, setName] = useState(profile.name);
  const [color, setColor] = useState<ColorToken>(() => asColorToken(profile.color));
  const [avatar, setAvatar] = useState<string | null>(profile.avatar);
  const [problem, setProblem] = useState<string | null>(null);
  // Tocou "Salvar" sem nome: o erro mora sob o campo e some quando ele é preenchido.
  const [nameBlocked, setNameBlocked] = useState(false);
  const requestFocus = useFieldFocus();
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();

  function chooseColor(token: ColorToken) {
    setColor(token);
    onColorPreview?.(token);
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
    if (trimmed === "") {
      setProblem(null);
      setNameBlocked(true);
      requestFocus("profile-name");
      return;
    }

    const next: UserDraft = { name: trimmed, color, avatar };

    setSaving(true);
    setProblem(null);
    try {
      await store.editProfile(profile.id, next);
      onBack();
    } catch (cause) {
      setProblem(describeError(cause));
      onDismissGlobalError?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Seu perfil">
      <PageHeader title="Seu perfil" onBack={onBack} />

      <form onSubmit={handleSubmit} class="mt-6">
        <div class="flex flex-col items-center gap-3.5">
          {/* Um seletor só: o avatar e o botão são dois rótulos dele (`for`), e o selo de câmera
              deixa de parecer um botão que não faz nada. */}
          <input
            id="profile-photo"
            type="file"
            accept="image/*"
            aria-label="Escolher foto"
            onChange={handleFile}
            class="peer sr-only"
          />
          <label
            for="profile-photo"
            class="relative shrink-0 cursor-pointer rounded-full peer-focus-visible:outline-2
              peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent"
          >
            <Avatar name={trimmed || profile.name} color={color} avatar={avatar} size={112} />
            <span
              aria-hidden="true"
              class="absolute -right-0.5 -bottom-0.5 grid size-10 place-items-center rounded-full
                bg-highlight text-on-highlight shadow-[0_0_0_3px_var(--color-bg)]"
            >
              <Icon name="camera" size={18} />
            </span>
          </label>
          <div class="min-w-0 text-center">
            <div class="flex flex-wrap justify-center gap-2">
              <label for="profile-photo" class={`${OUTLINE} cursor-pointer`}>
                <Icon name="image" size={16} />
                {avatar === null ? "Escolher foto" : "Trocar foto"}
              </label>
              {avatar !== null && (
                <Button variant="outline" onClick={() => setAvatar(null)}>
                  Remover foto
                </Button>
              )}
            </div>
            <p class="mt-2 text-[13px] text-muted">Sem foto, usamos a inicial.</p>
          </div>
        </div>

        <Field
          id="profile-name"
          label="Seu nome"
          error={nameBlocked && trimmed === "" ? "Informe seu nome." : null}
          class="mt-8"
        >
          {(control) => (
            <input
              {...control}
              name="name"
              type="text"
              autocomplete="off"
              class={FIELD_PAGE}
              value={name}
              onInput={(event) => setName(event.currentTarget.value)}
            />
          )}
        </Field>

        <div class="mt-7">
          <p class={LABEL}>Sua cor</p>
          <p class="mt-1.5 text-[13px] text-muted">Marca os lançamentos que você criar.</p>
          <Swatches
            name="color"
            legend="Sua cor"
            value={color}
            onChange={chooseColor}
            surface="bg"
            class="mt-4"
          />
        </div>

        {problem !== null && (
          <p role="alert" class="mt-5 text-sm text-danger-fg">
            {problem}
          </p>
        )}

        <div class="mt-8 flex gap-2.5">
          <Button variant="secondary" onClick={onBack}>
            Cancelar
          </Button>
          <Button type="submit" icon="check" iconSide="left" disabled={saving} class="flex-1">
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </section>
  );
}
