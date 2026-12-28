import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeHistory } from "./history.fake";
import { createHistoryMirror, GO_TIMEOUT_MS } from "./history-mirror";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const microtasks = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

/** App de mentira: os níveis abertos, do mais raso ao de cima. */
function setup(entries?: unknown[], at?: number) {
  const history = createFakeHistory(entries, at);
  const app = { levels: [] as string[], afterBack: () => {} };
  const mirror = createHistoryMirror({
    history,
    depth: () => app.levels.length,
    back: () => {
      app.levels.pop();
      app.afterBack();
    },
  });
  history.onPop((state) => mirror.onPopState(state));

  /** Tudo o que está a caminho chega, na ordem. */
  async function rest() {
    await microtasks();
    for (let i = 0; i < 20 && history.pending() > 0; i += 1) {
      history.deliver();
      await microtasks();
    }
  }
  async function set(...levels: string[]) {
    mirror.onInput();
    app.levels = levels;
    mirror.schedule();
    await rest();
  }
  async function pressBack() {
    history.go(-1);
    await rest();
  }
  return { history, app, mirror, rest, set, pressBack };
}

describe("espelho do histórico", () => {
  it("abrir em Início não empilha nada, e o voltar sai do app", async () => {
    const { history, mirror, rest, pressBack } = setup();
    mirror.schedule();
    await rest();
    expect(history.entries()).toEqual([{ hfDepth: 0 }]);
    await pressBack();
    expect(history.left()).toBe(true);
  });

  it("cada nível é uma entrada, e cada voltar desfaz um, até sair", async () => {
    const { history, app, set, pressBack } = setup();
    await set("aba", "tela", "artigo", "sheet");
    expect(history.level()).toBe(5);
    for (const left of [["aba", "tela", "artigo"], ["aba", "tela"], ["aba"], []]) {
      await pressBack();
      expect(app.levels).toEqual(left);
      expect(history.level()).toBe(left.length + 1);
    }
    expect(history.left()).toBe(false);
    await pressBack();
    expect(history.left()).toBe(true);
  });

  it("empilhar não muda o endereço", async () => {
    const { history, set } = setup();
    const push = vi.spyOn(history, "pushState") as unknown as ReturnType<typeof vi.fn>;
    await set("aba");
    expect(push.mock.calls).toEqual([[{ hfDepth: 1 }, ""]]);
  });

  it("app fora da tela (erro da raiz): o próximo voltar já sai", async () => {
    const { history, mirror, app, rest, set, pressBack } = setup();
    await set("aba", "tela", "sheet");
    mirror.stop();
    await rest();
    expect(app.levels).toEqual(["aba", "tela", "sheet"]);
    expect(history.level()).toBe(1);
    await pressBack();
    expect(history.left()).toBe(true);
  });

  it("app fora da tela com um go a caminho para no mesmo lugar", async () => {
    const { history, mirror, app, rest, set } = setup();
    await set("aba", "tela", "sheet");
    app.levels = ["aba"];
    mirror.schedule();
    await microtasks();
    mirror.stop();
    await rest();
    expect(history.level()).toBe(1);
  });

  it("fechar pela interface desce o histórico sem contar como gesto", async () => {
    const { history, app, set, pressBack } = setup();
    await set("aba", "tela", "sheet");
    await set("aba");
    expect(app.levels).toEqual(["aba"]);
    expect(history.level()).toBe(2);
    await pressBack();
    expect(app.levels).toEqual([]);
    expect(history.level()).toBe(1);
  });

  it("fechar um sheet e abrir outro no mesmo toque não mexe no histórico", async () => {
    const { history, app, mirror, rest, set } = setup();
    await set("sheet A");
    const go = vi.spyOn(history, "go");
    const push = vi.spyOn(history, "pushState");
    app.levels = [];
    mirror.schedule();
    app.levels = ["sheet B"];
    mirror.schedule();
    await rest();
    expect(go).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("reabrir antes de o go chegar espera e acerta uma vez só", async () => {
    const { history, app, mirror, rest, set } = setup();
    await set("sheet");
    app.levels = [];
    mirror.schedule();
    await microtasks();
    expect(history.pending()).toBe(1);
    app.levels = ["sheet de novo"];
    mirror.schedule();
    await microtasks();
    expect(history.pending()).toBe(1);
    await rest();
    expect(app.levels).toEqual(["sheet de novo"]);
    expect(history.level()).toBe(2);
    expect(history.entries()).toHaveLength(2);
  });

  it("dois voltares seguidos desfazem dois passos", async () => {
    const { history, app, set, rest } = setup();
    await set("aba", "tela", "sheet");
    history.go(-1);
    history.go(-1);
    history.deliver();
    history.deliver();
    await rest();
    expect(app.levels).toEqual(["aba"]);
    expect(history.level()).toBe(2);
  });

  it("um salto de vários níveis desfaz todos", async () => {
    const { history, app, set, rest } = setup();
    await set("aba", "tela", "sheet");
    history.go(-2);
    await rest();
    expect(app.levels).toEqual(["aba"]);
    expect(history.level()).toBe(2);
  });

  it.each([
    ["depois", ["aba", "tela", "sheet"], 1],
    ["depois de um de dois níveis", ["aba", "tela", "artigo", "sheet"], 2],
  ])("voltar com o nosso go a caminho: gesto %s", async (_name, levels, closed) => {
    const { history, app, mirror, rest, set } = setup();
    await set(...levels);
    app.levels = levels.slice(0, -closed);
    mirror.schedule();
    await microtasks();
    history.go(-1);
    await rest();
    expect(app.levels).toEqual(levels.slice(0, -closed - 1));
    expect(history.level()).toBe(app.levels.length + 1);
  });

  it("voltar que chega antes do nosso go conta um passo, e o go acaba no lugar certo", async () => {
    const { history, app, mirror, rest, set } = setup();
    await set("aba", "tela", "artigo", "sheet");
    history.go(-1);
    app.levels = ["aba", "tela"];
    mirror.schedule();
    await microtasks();
    await rest();
    expect(app.levels).toEqual(["aba"]);
    expect(history.level()).toBe(2);
  });

  it("não empilha ao atender um voltar: o sheet que abre no lugar usa a entrada que já existe", async () => {
    const { history, app, set, pressBack } = setup();
    await set("sheet");
    const push = vi.spyOn(history, "pushState");
    app.afterBack = () => {
      app.levels = ["outro"];
      app.afterBack = () => {};
    };
    await pressBack();
    expect(push).not.toHaveBeenCalled();
    expect(history.level()).toBe(2);
    await pressBack();
    expect(app.levels).toEqual([]);
    expect(history.level()).toBe(1);
  });

  it("sem entrada à frente, a dívida espera o próximo toque", async () => {
    const { history, app, mirror, rest, set, pressBack } = setup();
    await set("sheet");
    app.afterBack = () => {
      app.levels = ["um", "dois"];
    };
    const push = vi.spyOn(history, "pushState");
    await pressBack();
    expect(push).not.toHaveBeenCalled();
    mirror.onInput();
    await rest();
    expect(history.level()).toBe(3);
  });

  it("recarregar com o histórico cheio não deixa voltar morto", async () => {
    const { history, app, mirror, rest, pressBack } = setup([
      { hfDepth: 0 },
      { hfDepth: 1 },
      { hfDepth: 2 },
    ]);
    mirror.schedule();
    await rest();
    expect(app.levels).toEqual([]);
    expect(history.level()).toBe(1);
    await pressBack();
    expect(history.left()).toBe(true);
  });

  it("avançar não reabre nada: a conta volta para a de agora", async () => {
    const { history, app, set, pressBack, rest } = setup();
    await set("aba", "sheet");
    await pressBack();
    history.go(1);
    await rest();
    expect(app.levels).toEqual(["aba"]);
    expect(history.level()).toBe(2);
  });

  it.each([
    ["popstate e hashchange", true],
    ["só hashchange", false],
  ])("link com o app aberto é um nível novo, e não um voltar (%s)", async (_name, pops) => {
    const { history, app, mirror, rest, set, pressBack } = setup();
    await set("aba");
    history.navigate();
    if (pops) mirror.onPopState(null);
    // `main.tsx` limpa o endereço antes, e leva a marca junto.
    history.replaceState(null);
    app.levels = ["aba", "ajuda", "artigo"];
    mirror.onHashChange();
    await rest();
    expect(app.levels).toEqual(["aba", "ajuda", "artigo"]);
    expect(history.entries()).toEqual([0, 1, 2, 3].map((hfDepth) => ({ hfDepth })));
    for (let i = 0; i < 3; i += 1) await pressBack();
    expect(app.levels).toEqual([]);
    expect(history.level()).toBe(1);
  });

  it("link que não aprofunda o app devolve a entrada que criou", async () => {
    const { history, app, mirror, rest, set } = setup();
    await set("ajuda");
    history.navigate();
    mirror.onPopState(null);
    history.replaceState(null);
    mirror.onHashChange();
    await rest();
    expect(app.levels).toEqual(["ajuda"]);
    expect(history.level()).toBe(2);
  });

  it("go que nunca chega não engole os voltares seguintes", async () => {
    const { history, app, mirror, set, pressBack } = setup();
    await set("aba", "sheet");
    vi.spyOn(history, "go").mockImplementationOnce(() => {});
    app.levels = ["aba"];
    mirror.schedule();
    await microtasks();
    vi.advanceTimersByTime(GO_TIMEOUT_MS);
    await pressBack();
    expect(app.levels).toEqual([]);
    expect(history.level()).toBe(1);
  });

  it("de volta do cache do navegador, a marca da entrada manda", async () => {
    const { history, app, mirror, rest, set } = setup();
    await set("aba", "sheet");
    history.go(-3);
    history.deliver();
    history.go(1);
    // O navegador congela a página: ela volta sem `popstate`.
    const silent = vi.spyOn(mirror, "onPopState").mockImplementation(() => {});
    history.deliver();
    silent.mockRestore();
    mirror.onRestore();
    await rest();
    expect(app.levels).toEqual(["aba", "sheet"]);
    expect(history.level()).toBe(3);
  });
});
