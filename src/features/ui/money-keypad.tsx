import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";
import { appendKey, MAX_DIGITS, onlyDigits } from "../../domain/money/mask";
import { Icon } from "../icons/icon";

export interface MoneyKeypadProps {
  /** Dígitos do valor em centavos, como o campo de dinheiro os guarda. */
  digits: string;
  onDigits: (next: string) => void;
  /**
   * Teclas de 44 px já a partir de 830 px de altura (o normal só desce a 44 nos 760). A edição
   * acrescenta a linha do autor e de "Mais campos" acima do teclado, e sem isto a última fileira
   * descia sob o rodapé fixo em 360x776 e 360x800 (#142).
   */
  compact?: boolean;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"] as const;

const KEY_BASE = "hf-key grid place-items-center rounded-2xl text-2xl font-medium text-fg";
const KEY_CLASS = `${KEY_BASE} h-[54px] short:h-[48px] shorter:h-[44px]`;
// 44 px é o piso de toque do app: em telas de até 830 px já é a tecla.
const KEY_COMPACT = `${KEY_BASE} h-[54px] short:h-[44px]`;

/** Curta o bastante para parecer um clique, e não um aviso do celular. */
const TICK_MS = 10;

/**
 * Vibração de "entrou". Só quando o valor muda: com o dedo sobre a tecla e o olho longe do
 * número, a tecla recusada pelo teto não pode parecer aceita. O iPhone não tem `vibrate`.
 */
function tick() {
  navigator.vibrate?.(TICK_MS);
}

/** O `click` do próprio toque vem logo depois do `pointerup`; mais tarde que isto é outro toque. */
const OWN_CLICK_MS = 700;

/** O dedo ainda está sobre a tecla? O toque fica preso a ela mesmo depois de escorregar para fora. */
function isOver({ clientX, clientY }: PointerEvent, key: HTMLElement): boolean {
  const { left, right, top, bottom } = key.getBoundingClientRect();
  return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
}

/**
 * Uma tecla: acende quando o dedo encosta e vale quando ele sobe, ou quando outro dedo desce em
 * outra tecla. Sem isto a ordem seria a de quem sobe primeiro, e "16" depressa viraria "61".
 *
 * O valor entra no `pointerup`, e não no `click`: com dois dedos digitando depressa o segundo
 * desce antes de o primeiro subir, e o navegador não gera `click` para nenhum dos dois. As teclas
 * acendiam e os dois números se perdiam. O `click` fica para o teclado físico e o leitor de tela.
 *
 * Acende pelo evento, e não só por `:active`: o Safari do iPhone não aplica `:active` num botão
 * sem ouvinte de toque. E direto no elemento, no mesmo quadro, sem renderizar o formulário.
 */
function Key({
  label,
  held,
  onPress,
  class: className,
  children,
}: {
  label?: string;
  /** A tecla do teclado que está sob o dedo e ainda não valeu. */
  held: { current: (() => void) | null };
  onPress: () => void;
  class: string;
  children: ComponentChildren;
}) {
  /** Hora do último toque que já valeu, para o `click` dele não contar de novo. */
  const taken = useRef<number | null>(null);
  /** O que este toque ainda tem a fazer; `null` se já valeu ou foi desfeito. */
  const waiting = useRef<(() => void) | null>(null);
  const drop = () => {
    if (held.current === waiting.current) held.current = null;
    waiting.current = null;
  };
  const dim = (event: PointerEvent) => {
    delete (event.currentTarget as HTMLElement).dataset.pressed;
  };
  const cancel = (event: PointerEvent) => {
    dim(event);
    drop();
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        taken.current = null;
        // Só o botão principal do mouse; o dedo é sempre 0.
        if (event.button !== 0) return;
        held.current?.();
        event.currentTarget.dataset.pressed = "";
        waiting.current = () => {
          drop();
          onPress();
        };
        held.current = waiting.current;
      }}
      onPointerUp={(event) => {
        const key = event.currentTarget;
        const lit = key.dataset.pressed !== undefined;
        dim(event);
        if (lit && isOver(event, key)) {
          taken.current = event.timeStamp;
          waiting.current?.();
        }
        drop();
      }}
      // O toque virou rolagem da folha: não era para digitar.
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onClick={(event) => {
        const at = taken.current;
        taken.current = null;
        if (at !== null && event.timeStamp - at < OWN_CLICK_MS) return;
        onPress();
      }}
      class={className}
    >
      {children}
    </button>
  );
}

/**
 * Teclado numérico do valor. Cada tecla acrescenta dígitos e passa pelo mesmo
 * `onlyDigits` do campo (zeros à esquerda somem); respeita `MAX_MINOR`.
 */
export function MoneyKeypad({ digits, onDigits, compact = false }: MoneyKeypadProps) {
  const keyClass = compact ? KEY_COMPACT : KEY_CLASS;
  // Dois dedos sobem no mesmo quadro, antes de a tela redesenhar: o segundo tem de somar ao que o
  // primeiro acabou de digitar, e não ao valor do último render.
  const live = useRef(digits);
  live.current = digits;
  const held = useRef<(() => void) | null>(null);

  function change(next: string) {
    if (next !== live.current) tick();
    live.current = next;
    onDigits(next);
  }
  function press(key: string) {
    // Tecla recusada pelo teto: nada muda, e a tela não recebe um onDigits à toa.
    if (live.current.length + key.length > MAX_DIGITS) return;
    change(appendKey(live.current, key));
  }
  function erase() {
    if (live.current !== "") change(onlyDigits(live.current.slice(0, -1)));
  }

  return (
    <fieldset
      aria-label="Teclado de valor"
      class={`m-0 grid min-w-0 grid-cols-3 gap-2 border-0 p-0 shorter:gap-1 ${compact ? "short:gap-1" : ""}`}
    >
      {KEYS.map((key) => (
        <Key
          key={key}
          label={key === "00" ? "Dois zeros" : undefined}
          held={held}
          onPress={() => press(key)}
          class={keyClass}
        >
          {key}
        </Key>
      ))}
      <Key label="Apagar" held={held} onPress={erase} class={keyClass}>
        <Icon name="backspace" size={24} />
      </Key>
    </fieldset>
  );
}
