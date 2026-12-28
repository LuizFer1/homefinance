/**
 * O histórico do navegador espelhando a *profundidade* do app: uma entrada por nível aberto, para
 * o voltar do sistema desfazer um passo do app em vez de fechá-lo.
 *
 * Cada entrada leva a marca do seu nível (`{ hfDepth }`), e é a marca que diz o que um `popstate`
 * foi: desceu é um voltar, subiu é um avançar, sem marca é um link que acabou de chegar.
 */

interface MirrorHistory {
  readonly state: unknown;
  pushState: (data: unknown, unused: string) => void;
  replaceState: (data: unknown, unused: string) => void;
  go: (delta: number) => void;
}

interface MirrorDeps {
  history: MirrorHistory;
  /** Profundidade de agora. Tem de já valer logo depois de `back`, sem esperar a tela redesenhar. */
  depth: () => number;
  /** Um passo de voltar no app. */
  back: () => void;
}

/** Quanto se espera por um `go` que nunca chega (uma navegação no meio o cancela). */
export const GO_TIMEOUT_MS = 2_000;

function readMark(state: unknown): number | null {
  const mark = (state as { hfDepth?: unknown } | null)?.hfDepth;
  return typeof mark === "number" && Number.isInteger(mark) && mark >= 0 ? mark : null;
}

export function createHistoryMirror({ history, depth, back }: MirrorDeps) {
  // Recarregar mantém o histórico e o app recomeça em Início: a marca diz quanto sobrou.
  let position = readMark(history.state) ?? 0;
  /** Entrada mais funda que ainda existe à frente. */
  let top = position;
  /** Marca em que o nosso `go` vai parar, ou `null` se nenhum está a caminho. */
  let target: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Um voltar foi atendido e a pessoa ainda não tocou na tela. Empilhar agora criaria uma entrada
   * que o Chrome pula no botão voltar, e o gesto seguinte sairia do app.
   */
  let answering = false;
  let scheduled = false;
  let stopped = false;

  stamp();

  function stamp() {
    history.replaceState({ hfDepth: position }, "");
  }

  function settle() {
    target = null;
    clearTimeout(timer);
  }

  function go(to: number) {
    // Antes do `go`, que em alguns ambientes responde na mesma chamada.
    target = to;
    timer = setTimeout(() => {
      // Sem repetir o `go`: se ele só atrasou, dois sairiam do app. A próxima mudança acerta.
      settle();
      position = readMark(history.state) ?? position;
    }, GO_TIMEOUT_MS);
    history.go(to - position);
  }

  function sync() {
    // Um `go` por vez: o que mudar no caminho se acerta quando ele chegar.
    if (stopped || target !== null) return;
    const wanted = depth();
    if (wanted < position) {
      go(wanted);
    } else if (wanted > position && answering) {
      // O app não subiu (outro sheet abriu no lugar do que fechou): volta para a entrada que já
      // existe à frente. Sem ela, a dívida espera o próximo toque.
      if (wanted <= top) go(wanted);
    } else {
      while (position < wanted) {
        position += 1;
        history.pushState({ hfDepth: position }, "");
        top = position;
      }
    }
  }

  /** Acerta uma vez só, depois de a tela assentar: fechar um sheet e abrir outro dá zero. */
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      sync();
    });
  }

  /** Entrada nova criada por um link (`#ajuda=`, QR do hub): é um nível, nunca um voltar. */
  function arrive() {
    position += 1;
    top = position;
    if (target !== null) target += 1;
    answering = false;
    stamp();
  }

  let arrivedByPop = false;

  return {
    schedule,

    onPopState(state: unknown) {
      if (stopped) return;
      const mark = readMark(state);
      if (mark === null) {
        arrivedByPop = true;
        arrive();
        schedule();
        return;
      }
      const steps = position - mark;
      position = mark;
      top = Math.max(top, mark);
      if (mark === target) {
        settle();
        schedule();
        return;
      }
      // Gesto da pessoa com um `go` a caminho: ele anda a partir de onde ela parou.
      if (target !== null) target -= steps;
      if (steps > 0) {
        answering = true;
        for (let i = 0; i < steps; i += 1) back();
      }
      schedule();
    },

    /**
     * Depois do `popstate` nos navegadores atuais, e sozinho nos antigos. Quem consome o link
     * limpa o endereço com `replaceState(null)`, o que apaga a marca recém-posta.
     */
    onHashChange() {
      if (readMark(history.state) === null) {
        if (arrivedByPop) stamp();
        else arrive();
      }
      arrivedByPop = false;
      schedule();
    },

    /** Toque ou tecla: daqui em diante empilhar é resposta à pessoa. */
    onInput() {
      if (!answering) return;
      answering = false;
      schedule();
    },

    /** A página voltou do cache do navegador, talvez noutra entrada. */
    onRestore() {
      settle();
      position = readMark(history.state) ?? 0;
      schedule();
    },

    /**
     * O app saiu da tela sem a página fechar (a tela de erro da raiz). Ninguém mais atende o
     * voltar: as entradas que sobrassem seriam gestos sem efeito antes de sair.
     */
    stop() {
      stopped = true;
      const from = target ?? position;
      settle();
      if (from > 0) history.go(-from);
    },
  };
}
