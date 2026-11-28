import { useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import { describeError } from "../session/session";
import { Button } from "../ui/button";
import { FIELD_DANGER, LABEL } from "../ui/field";

export interface ResetSectionProps {
  /**
   * Resolve com o reload já pedido; rejeita se o banco não apagou. A falha
   * aparece aqui, no próprio bloco: é o único lugar da tela em que ela faz
   * sentido, e sem o catch a rejeição escaparia sem aviso nenhum.
   */
  onReset: () => Promise<void>;
  /** Fecha o sheet: o Cancelar do rodapé. */
  onClose: () => void;
}

/** Comparação exata, sem `trim` nem `toUpperCase`: o ponto é a deliberação. */
const CONFIRMATION = "APAGAR";

/**
 * Confirmação por digitação, não por `confirm()`.
 *
 * Duas razões, e nenhuma é estética: um diálogo nativo do navegador bloqueia a
 * thread e não é estilizável dentro do tema, e esta é a ação mais destrutiva do
 * app — a única sem desfazer, porque o banco apagado não volta de lugar nenhum.
 */
export function ResetSection({ onReset, onClose }: ResetSectionProps) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const armed = typed === CONFIRMATION;

  async function handleReset() {
    setProblem(null);
    try {
      await onReset();
    } catch (cause) {
      setProblem(describeError(cause));
    }
  }

  return (
    <div class="mt-4">
      <span
        aria-hidden="true"
        class="grid size-14 place-items-center rounded-full bg-danger/16 text-danger"
      >
        <Icon name="warning" size={28} />
      </span>

      <p class="mt-5 text-[15px] leading-normal text-pretty">
        Apaga o perfil, os lançamentos, as categorias e as formas de pagamento deste aparelho. Não
        há como desfazer.
      </p>

      <label class={`${LABEL} mt-5`} for="reset-confirm">
        Para confirmar, digite {CONFIRMATION}
      </label>
      <input
        id="reset-confirm"
        name="reset-confirm"
        type="text"
        autocomplete="off"
        autocapitalize="characters"
        class={`${FIELD_DANGER} mt-2`}
        value={typed}
        onInput={(event) => setTyped(event.currentTarget.value)}
      />

      {problem !== null && (
        <p role="alert" class="mt-4 rounded-2xl bg-danger/10 p-3 text-sm text-danger-fg">
          Não foi possível apagar os dados: {problem}
        </p>
      )}
      <div class="sticky bottom-0 -mx-5 mt-6 flex gap-2.5 border-t border-divider bg-surface px-5 pt-3">
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="danger" disabled={!armed} onClick={handleReset} class="flex-1">
          Resetar conta
        </Button>
      </div>
    </div>
  );
}
