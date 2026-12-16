import { signal } from "@preact/signals";
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/preact";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { HubLink } from "../../data/hub-link";
import type { SyncSummary } from "../../sync/engine";
import type { HubDeepLink } from "./deep-link";
import { HubPage, SLOW_SYNC_MS, SYNCED_NOTICE_MS } from "./hub-page";
import { BROWSER_DEPS, type QrScannerDeps } from "./qr-scanner";
import type { SyncFailure, SyncStatus } from "./status";
import type { SyncStore } from "./store";

afterEach(cleanup);

const LINK: HubLink = {
  address: "192.168.0.5:7777",
  name: "HubFinance",
  key: "k",
  epoch: "E",
  deviceName: "Pixel",
  cursor: 3,
  tables: "",
  lastSyncAt: "2026-10-01T18:42:00.000Z",
  revoked: false,
};

interface Over {
  link?: HubLink | null;
  status?: SyncStatus;
  revoked?: boolean;
  lastError?: SyncFailure | null;
  lastSummary?: SyncSummary | null;
  deepLink?: HubDeepLink | null;
  loaded?: boolean;
}

function fakeStore(over: Over = {}) {
  const store = {
    link: signal<HubLink | null>(over.link ?? null),
    status: signal<SyncStatus>(over.status ?? "idle"),
    revoked: signal(over.revoked ?? false),
    lastSyncAt: signal<string | null>(over.link?.lastSyncAt ?? null),
    lastError: signal<SyncFailure | null>(over.lastError ?? null),
    lastSummary: signal<SyncSummary | null>(over.lastSummary ?? null),
    loaded: signal(over.loaded ?? true),
    pendingDeepLink: signal<HubDeepLink | null>(over.deepLink ?? null),
    init: vi.fn(async () => {}),
    pair: vi.fn(async () => {}),
    sync: vi.fn(async () => null),
    changeAddress: vi.fn(async (_address: string) => {}),
    unpair: vi.fn(async () => {}),
  };
  return store as unknown as SyncStore & typeof store;
}

function montar(store: SyncStore) {
  const onBack = vi.fn();
  render(<HubPage sync={store} deviceNameGuess="Android" onBack={onBack} />);
  return onBack;
}

/** Do "Antes de parear" ao formulário de código, como a pessoa faz. */
function irParaCodigo() {
  fireEvent.click(screen.getByRole("button", { name: "Começar" }));
  fireEvent.click(screen.getByRole("button", { name: "Digitar o código" }));
}

function preencher(address: string, token: string) {
  fireEvent.input(screen.getByLabelText("Endereço do hub"), { target: { value: address } });
  fireEvent.input(screen.getByLabelText("Código"), { target: { value: token } });
}

describe("HubPage — não pareado", () => {
  it("formulário desabilitado até endereço e código válidos; pareia normalizado", async () => {
    const store = fakeStore();
    montar(store);
    irParaCodigo();
    const parear = screen.getByRole("button", { name: "Parear" }) as HTMLButtonElement;
    expect(parear.disabled).toBe(true);
    expect((screen.getByLabelText("Nome deste aparelho") as HTMLInputElement).value).toBe(
      "Android",
    );

    preencher("192.168.0.5", "abc-def");
    expect(parear.disabled).toBe(false);
    fireEvent.click(parear);

    await waitFor(() =>
      expect(store.pair).toHaveBeenCalledWith({
        address: "192.168.0.5:7777",
        token: "ABCDEF",
        deviceName: "Android",
      }),
    );
  });

  it("endereço fora da rede de casa explica o motivo e não deixa parear", () => {
    montar(fakeStore());
    irParaCodigo();
    preencher("evil.example:443", "ABCDEF");

    expect(screen.getByText(/Endereços da internet são recusados/)).toBeDefined();
    expect((screen.getByRole("button", { name: "Parear" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("deep link preenche os campos e é consumido", () => {
    const store = fakeStore({ deepLink: { address: "10.0.0.2:7777", token: "QWERTY" } });
    montar(store);

    expect((screen.getByLabelText("Endereço do hub") as HTMLInputElement).value).toBe(
      "10.0.0.2:7777",
    );
    expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe("QWERTY");
    expect(store.pendingDeepLink.value).toBeNull();
  });

  it("o guia do certificado aponta para a porta 7778 do endereço digitado", () => {
    montar(fakeStore());
    irParaCodigo();
    preencher("192.168.0.5:7777", "");
    const guia = screen.getByRole("link", {
      name: "Abrir o guia do certificado",
    }) as HTMLAnchorElement;
    expect(guia.href).toBe("http://192.168.0.5:7778/");
    expect(guia.target).toBe("_blank");
  });

  it("falha ao parear mostra a mensagem; fora de alcance repete o link do guia", async () => {
    const store = fakeStore();
    store.pair.mockImplementation(async () => {
      store.lastError.value = { kind: "unreachable", message: "Não foi possível falar com o hub." };
      throw new Error("x");
    });
    montar(store);
    irParaCodigo();
    preencher("192.168.0.5", "ABCDEF");
    fireEvent.click(screen.getByRole("button", { name: "Parear" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Não foi possível"),
    );
    expect(screen.getAllByRole("link", { name: "Abrir o guia do certificado" }).length).toBe(2);
  });

  it("o alerta de falha vem antes do botão Parear e do Ler o QR code, e recebe o foco", async () => {
    // HUB-1: depois do "Ler o QR code" o alerta nascia abaixo da dobra e a tela não mudava.
    const store = fakeStore();
    store.pair.mockImplementation(async () => {
      store.lastError.value = { kind: "unreachable", message: "Não foi possível falar com o hub." };
      throw new Error("x");
    });
    montar(store);
    irParaCodigo();
    preencher("192.168.0.5", "ABCDEF");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Parear" }));

    const alerta = await screen.findByRole("alert");
    const parear = screen.getByRole("button", { name: "Parear" });
    const qr = screen.getByRole("button", { name: "Ler o QR code" });
    const ordem = Array.from(alerta.parentElement?.children ?? []);
    expect(ordem.indexOf(alerta)).toBeGreaterThan(-1);
    expect(ordem.indexOf(alerta)).toBeLessThan(ordem.indexOf(parear));
    expect(ordem.indexOf(alerta)).toBeLessThan(ordem.indexOf(qr));
    await waitFor(() => expect(document.activeElement).toBe(alerta));
  });

  it("código inválido também aparece acima do botão, e uma nova tentativa leva o foco de novo", async () => {
    const store = fakeStore();
    store.pair.mockImplementation(async () => {
      store.lastError.value = {
        kind: "invalid_token",
        message: "Código inválido ou expirado. Gere outro no hub.",
      };
      throw new Error("x");
    });
    montar(store);
    irParaCodigo();
    preencher("192.168.0.5", "ABCDEF");
    fireEvent.click(screen.getByRole("button", { name: "Parear" }));

    let alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain("Código inválido");
    await waitFor(() => expect(document.activeElement).toBe(alerta));

    (screen.getByLabelText("Código") as HTMLInputElement).focus();
    fireEvent.click(screen.getByRole("button", { name: "Parear" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("alert")));
    alerta = screen.getByRole("alert");
    expect(alerta.textContent).toContain("Código inválido");
  });
});

describe("HubPage — pareado", () => {
  it("mostra o hub, o estado e sincroniza agora", async () => {
    const store = fakeStore({
      link: LINK,
      lastSummary: {
        pushed: 2,
        ignored: 0,
        rejected: [],
        pulled: 5,
        invalid: 0,
        unknownTables: [],
        epochReset: false,
      },
    });
    montar(store);

    expect(screen.getByText("HubFinance")).toBeDefined();
    expect(screen.getByText("192.168.0.5:7777")).toBeDefined();
    expect(screen.getByText("Este aparelho")).toBeDefined();
    expect(screen.getByText("Pixel")).toBeDefined();
    // O título do painel já diz "Sincronizado": a linha de baixo só diz quando.
    expect(screen.getByText("Sincronizado")).toBeDefined();
    expect(screen.getByRole("status").textContent).toMatch(/^(Hoje|Ontem|Em )/);
    expect(screen.getByRole("status").textContent).not.toContain("Sincronizado");
    expect(screen.getByText("2 registros enviados · 5 recebidos")).toBeDefined();
    expect(screen.queryByText(/Enviados 2/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sincronizar agora" }));
    await waitFor(() => expect(store.sync).toHaveBeenCalledTimes(1));
  });

  it("os contadores dizem o que contam, no singular e no plural", () => {
    const resumo = (pushed: number, pulled: number) => ({
      pushed,
      ignored: 0,
      rejected: [],
      pulled,
      invalid: 0,
      unknownTables: [],
      epochReset: false,
    });
    montar(fakeStore({ link: LINK, lastSummary: resumo(1, 1) }));
    expect(screen.getByText("1 registro enviado · 1 recebido")).toBeDefined();
    cleanup();
    montar(fakeStore({ link: LINK, lastSummary: resumo(77, 0) }));
    expect(screen.getByText("77 registros enviados · 0 recebidos")).toBeDefined();
  });

  it("depois de sincronizar, um aviso passageiro diz Sincronizado agora e some sozinho", async () => {
    vi.useFakeTimers();
    try {
      const store = fakeStore({ link: LINK });
      montar(store);
      expect(screen.queryByTestId("synced-notice")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Sincronizar agora" }));
      await vi.advanceTimersByTimeAsync(0);
      expect(screen.getByTestId("synced-notice").textContent).toBe("Sincronizado agora");

      await vi.advanceTimersByTimeAsync(SYNCED_NOTICE_MS + 1);
      expect(screen.queryByTestId("synced-notice")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sem aviso de sincronizado quando a rodada falhou", async () => {
    const store = fakeStore({ link: LINK });
    store.sync.mockImplementation(async () => {
      store.lastError.value = { kind: "timeout", message: "Demorou." };
      return null;
    });
    montar(store);

    fireEvent.click(screen.getByRole("button", { name: "Sincronizar agora" }));
    await waitFor(() => expect(store.sync).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("synced-notice")).toBeNull();
  });

  it("hub fora de alcance no sincronizar agora repete o link do guia", async () => {
    const store = fakeStore({ link: LINK });
    store.sync.mockImplementation(async () => {
      store.lastError.value = { kind: "unreachable", message: "Não foi possível falar com o hub." };
      throw new Error("x");
    });
    montar(store);

    fireEvent.click(screen.getByRole("button", { name: "Sincronizar agora" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Não foi possível"),
    );
    const guia = screen.getByRole("link", {
      name: "Abrir o guia do certificado",
    }) as HTMLAnchorElement;
    expect(guia.href).toBe("http://192.168.0.5:7778/");
  });

  it("sincronizando desabilita o botão", () => {
    montar(fakeStore({ link: LINK, status: "syncing" }));
    expect(
      (screen.getByRole("button", { name: "Sincronizando…" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    // Desconectar no meio da rodada deixaria a rodada gravar sobre a ligação apagada.
    expect(
      (screen.getByRole("button", { name: "Desconectar deste aparelho" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("desconectar pede confirmação", () => {
    const store = fakeStore({ link: LINK });
    montar(store);

    fireEvent.click(screen.getByRole("button", { name: "Desconectar deste aparelho" }));
    expect(store.unpair).not.toHaveBeenCalled();
    expect(screen.getByText(/Os seus dados ficam no celular/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Desconectar" }));
    expect(store.unpair).toHaveBeenCalledTimes(1);
  });

  it("recusadas pelo hub aparecem no resumo", () => {
    montar(
      fakeStore({
        link: LINK,
        lastSummary: {
          pushed: 0,
          ignored: 0,
          rejected: [{ table: "transactions", id: "X", error: "row_too_large", message: "grande" }],
          pulled: 0,
          invalid: 0,
          unknownTables: [],
          epochReset: false,
        },
      }),
    );
    expect(screen.getByText(/1 recusada pelo hub/)).toBeDefined();
  });
});

describe("HubPage — desconectado", () => {
  it("avisa, oferece parear de novo com o endereço preenchido e esquecer o hub", () => {
    const store = fakeStore({ link: LINK, revoked: true });
    montar(store);

    expect(screen.getByRole("alert").textContent).toContain("removido do hub");
    expect((screen.getByLabelText("Endereço do hub") as HTMLInputElement).value).toBe(
      "192.168.0.5:7777",
    );
    expect((screen.getByLabelText("Nome deste aparelho") as HTMLInputElement).value).toBe("Pixel");

    fireEvent.click(screen.getByRole("button", { name: "Esquecer este hub" }));
    expect(store.unpair).toHaveBeenCalledTimes(1);
  });
});

describe("HubPage — pareamento em etapas", () => {
  const QR = "http://192.168.0.5:7778/p/ABC234?https=8443";

  // O happy-dom só aceita um MediaStream de verdade em `srcObject`.
  function fakeStream(stop: () => void): MediaStream {
    const stream = new MediaStream();
    stream.getTracks = () => [{ stop }] as unknown as MediaStreamTrack[];
    return stream;
  }

  function fakeCamera(text: string | null) {
    const stop = vi.fn();
    const deps: QrScannerDeps = {
      getStream: vi.fn(async () => fakeStream(stop)),
      createDetector: async () => ({ detect: async () => text }),
      intervalMs: 5,
      isOnline: () => true,
    };
    return { deps, stop };
  }

  function montarEtapas(
    store: SyncStore,
    deps: QrScannerDeps,
    onHome = vi.fn(),
    onStale?: () => void,
  ) {
    render(
      <HubPage
        sync={store}
        deviceNameGuess="Android"
        onBack={vi.fn()}
        onHome={onHome}
        scannerDeps={deps}
        onStale={onStale}
      />,
    );
    return onHome;
  }

  // O happy-dom não decodifica vídeo: sem isto o quadro nunca "está pronto" para a leitura.
  const ready = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "readyState");
  beforeAll(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "readyState", { get: () => 4 });
    // A leitura é um laço com temporizador: com a máquina carregada 1s de espera não basta.
    configure({ asyncUtilTimeout: 5000 });
  });
  afterAll(() => {
    configure({ asyncUtilTimeout: 1000 });
    if (ready) Object.defineProperty(HTMLMediaElement.prototype, "readyState", ready);
  });

  const NO_TOKEN_QR = "https://luizfer1.github.io/homefinance/#hub=192.168.0.6:7777";

  it("QR de endereço novo lido no sheet de um aparelho pareado vai direto à prévia", async () => {
    const store = fakeStore({ link: LINK });
    montarEtapas(store, fakeCamera(NO_TOKEN_QR).deps);
    fireEvent.click(screen.getByRole("button", { name: "Mudar endereço" }));
    fireEvent.click(screen.getByRole("button", { name: "Ler o QR code" }));

    const salvar = await screen.findByRole("button", { name: "Testar e salvar" });
    expect(screen.getByText("192.168.0.6:7777", { selector: "dd" })).toBeTruthy();
    fireEvent.click(salvar);
    await waitFor(() => expect(store.changeAddress).toHaveBeenCalledWith("192.168.0.6:7777"));
  });

  it("QR lido depois de editar o campo troca o endereço pelo do QR", async () => {
    const store = fakeStore({ link: LINK });
    montarEtapas(store, fakeCamera(NO_TOKEN_QR).deps);
    fireEvent.click(screen.getByRole("button", { name: "Mudar endereço" }));
    fireEvent.input(screen.getByLabelText("Endereço novo do hub"), {
      target: { value: "10.0.0.9" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ler o QR code" }));

    await screen.findByRole("button", { name: "Testar e salvar" });
    expect(screen.getByText("192.168.0.6:7777", { selector: "dd" })).toBeTruthy();
    expect(screen.queryByText("10.0.0.9:7777")).toBeNull();
  });

  it("a câmera do sheet desliga em Digitar o endereço, sem fechar o sheet", async () => {
    const { deps, stop } = fakeCamera(null);
    montarEtapas(fakeStore({ link: LINK }), deps);
    fireEvent.click(screen.getByRole("button", { name: "Mudar endereço" }));
    fireEvent.click(screen.getByRole("button", { name: "Ler o QR code" }));
    await waitFor(() => expect(deps.getStream).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Digitar o endereço" }));

    await waitFor(() => expect(stop).toHaveBeenCalled());
    expect(screen.getByLabelText("Endereço novo do hub")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ler o QR code" })).toBeTruthy();
  });

  it("QR de endereço novo lido sem pareamento preenche o endereço e pede o código", async () => {
    montarEtapas(fakeStore(), fakeCamera(NO_TOKEN_QR).deps);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));

    const endereco = (await screen.findByLabelText("Endereço do hub")) as HTMLInputElement;
    expect(endereco.value).toBe("192.168.0.6:7777");
    expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("button", { name: "Parear" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("Começar mora num rodapé colado acima da barra, e não no fim da página", () => {
    montar(fakeStore());
    const rodape = screen.getByTestId("pair-footer");
    expect(rodape.className).toContain("sticky");
    expect(rodape.className).toContain("--hf-nav-h");
    expect(rodape.contains(screen.getByRole("button", { name: "Começar" }))).toBe(true);
  });

  it("começa em Antes de parear, 1 de 3, e avança para o QR", () => {
    montarEtapas(fakeStore(), fakeCamera(null).deps);
    expect(screen.getByText("1 de 3")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Antes de parear" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    expect(screen.getByText("2 de 3")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Leia o QR code" })).toBeDefined();
  });

  it("Digitar o código abre o formulário, e Ler o QR code volta para a câmera", () => {
    montarEtapas(fakeStore(), fakeCamera(null).deps);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    fireEvent.click(screen.getByRole("button", { name: "Digitar o código" }));
    expect(screen.getByLabelText("Endereço do hub")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Ler o QR code" }));
    expect(screen.getByRole("heading", { name: "Leia o QR code" })).toBeDefined();
  });

  it("o detector que devolve o QR leva à tela preenchida, espera Parear e para o stream", async () => {
    const store = fakeStore();
    const { deps, stop } = fakeCamera(QR);
    montarEtapas(store, deps);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));

    await waitFor(() =>
      expect((screen.getByLabelText("Endereço do hub") as HTMLInputElement).value).toBe(
        "192.168.0.5:8443",
      ),
    );
    expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe("ABC234");
    // Ler não pareia: quem confirma é o toque em Parear.
    expect(store.pair).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalled();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Parear" })),
    );

    fireEvent.click(screen.getByRole("button", { name: "Parear" }));
    await waitFor(() =>
      expect(store.pair).toHaveBeenCalledWith({
        address: "192.168.0.5:8443",
        token: "ABC234",
        deviceName: "Android",
      }),
    );
  });

  it("QR de outra coisa avisa e continua procurando", async () => {
    const { deps } = fakeCamera("https://example.com/");
    montarEtapas(fakeStore(), deps);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));

    await waitFor(() => expect(screen.getByText("Esse QR não é do HubFinance")).toBeDefined());
    expect(screen.queryByLabelText("Endereço do hub")).toBeNull();
  });

  it("NotAllowedError mostra o estado sem câmera, e Permitir a câmera tenta de novo", async () => {
    const getStream = vi
      .fn<QrScannerDeps["getStream"]>()
      .mockRejectedValueOnce(new DOMException("", "NotAllowedError"))
      .mockResolvedValue(fakeStream(() => {}));
    montarEtapas(fakeStore(), {
      getStream,
      createDetector: async () => ({ detect: async () => null }),
      intervalMs: 5,
      isOnline: () => true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));

    await waitFor(() => expect(screen.getByText("Sem acesso à câmera")).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "Permitir a câmera" }));
    await waitFor(() => expect(screen.getByText("Procurando o código…")).toBeDefined());
    expect(getStream).toHaveBeenCalledTimes(2);
  });

  it("falha do leitor depois de abrir o stream desliga a câmera e não culpa a permissão", async () => {
    const stop = vi.fn();
    const onStale = vi.fn();
    montarEtapas(
      fakeStore(),
      {
        getStream: async () => fakeStream(stop),
        createDetector: async () => {
          throw new Error("chunk sumiu");
        },
        intervalMs: 5,
        isOnline: () => true,
      },
      undefined,
      onStale,
    );
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));

    await waitFor(() => expect(screen.getByText("Leitor de QR indisponível")).toBeDefined());
    // Espera o laço, se houvesse: câmera abrindo e fechando sem parar era a regressão.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Sem acesso à câmera")).toBeNull();
    // Sem câmera, digitar é o caminho principal.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Digitar o código" }).className).toContain(
        "bg-highlight",
      ),
    );
  });

  it("offline, o leitor não baixado não aciona a busca de versão", async () => {
    const onStale = vi.fn();
    montarEtapas(
      fakeStore(),
      {
        getStream: async () => fakeStream(() => {}),
        createDetector: async () => {
          throw new Error("offline");
        },
        intervalMs: 5,
        isOnline: () => false,
      },
      undefined,
      onStale,
    );
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    await waitFor(() => expect(screen.getByText("Leitor de QR não baixado")).toBeDefined());
    expect(onStale).not.toHaveBeenCalled();
  });

  it("no app real (sem scannerDeps e com onStale novo a cada render) o botão fica primário e estável", async () => {
    // Sem `scannerDeps` estável e com `onStale` novo a cada render, como no app.
    render(
      <HubPage sync={fakeStore()} deviceNameGuess="Android" onBack={vi.fn()} onStale={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.getByText("Câmera indisponível neste endereço")).toBeDefined();
    expect(screen.getByRole("button", { name: "Digitar o código" }).className).toContain(
      "bg-highlight",
    );
  });

  it("com deps recriadas a cada render a câmera negada é pedida uma vez", async () => {
    const getStream = vi.fn(async () => {
      throw new DOMException("", "NotAllowedError");
    });
    const store = fakeStore();
    const view = (n: number) => (
      <HubPage
        sync={store}
        deviceNameGuess="Android"
        onBack={vi.fn()}
        onStale={() => {}}
        scannerDeps={{
          getStream,
          createDetector: async () => ({ detect: async () => null }),
          intervalMs: 5,
          isOnline: () => true,
        }}
        key={0 * n}
      />
    );
    const { rerender } = render(view(1));
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    await waitFor(() => expect(screen.getByText("Sem acesso à câmera")).toBeDefined());
    rerender(view(2));
    rerender(view(3));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(getStream).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Digitar o código" }).className).toContain(
      "bg-highlight",
    );
  });

  it("sem mediaDevices diz que a câmera não existe neste endereço", async () => {
    montarEtapas(fakeStore(), {
      getStream: async () => {
        throw new DOMException("", "NotSupportedError");
      },
      createDetector: async () => ({ detect: async () => null }),
      intervalMs: 5,
      isOnline: () => true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    await waitFor(() =>
      expect(screen.getByText("Câmera indisponível neste endereço")).toBeDefined(),
    );
  });

  it("o stream para ao sair da etapa e com a aba oculta", async () => {
    const { deps, stop } = fakeCamera(null);
    montarEtapas(fakeStore(), deps);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    await waitFor(() => expect(screen.getByText("Procurando o código…")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "Digitar o código" }));
    expect(stop).toHaveBeenCalledTimes(1);

    // Aba oculta: volta para a câmera e esconde a aba.
    fireEvent.click(screen.getByRole("button", { name: "Ler o QR code" }));
    await waitFor(() => expect(screen.getByText("Procurando o código…")).toBeDefined());
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("depois de parear mostra Pronto com o nome do hub e vai para o Início", async () => {
    const store = fakeStore();
    store.pair.mockImplementation(async () => {
      store.link.value = LINK;
    });
    const onHome = montarEtapas(store, fakeCamera(QR).deps);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    await waitFor(() => screen.getByLabelText("Código"));
    fireEvent.click(screen.getByRole("button", { name: "Parear" }));

    await waitFor(() => expect(screen.getByText("3 de 3")).toBeDefined());
    expect(screen.getByRole("heading", { name: "Pronto!" })).toBeDefined();
    expect(screen.getByText("HubFinance").tagName).toBe("B");
    fireEvent.click(screen.getByRole("button", { name: "Ir para o Início" }));
    expect(onHome).toHaveBeenCalled();
  });
});

describe("BROWSER_DEPS.createDetector", () => {
  it("BarcodeDetector sem qr_code cai no jsqr; com qr_code usa o nativo", async () => {
    const g = globalThis as { BarcodeDetector?: unknown };
    const before = g.BarcodeDetector;
    const native = vi.fn();
    class Sem {
      static getSupportedFormats = async () => ["ean_13"];
      constructor() {
        native();
      }
    }
    g.BarcodeDetector = Sem;
    const jsqr = await BROWSER_DEPS.createDetector();
    expect(native).not.toHaveBeenCalled();
    expect(jsqr).toBeDefined();

    class Com {
      static getSupportedFormats = async () => ["qr_code"];
      constructor() {
        native();
      }
      detect = async () => [{ rawValue: "x" }];
    }
    g.BarcodeDetector = Com;
    await BROWSER_DEPS.createDetector();
    expect(native).toHaveBeenCalledTimes(1);
    g.BarcodeDetector = before;
  });
});

describe("HubPage — mudar endereço", () => {
  const UNREACHABLE: SyncFailure = { kind: "unreachable", message: "Não foi possível falar." };

  function abrirSheet() {
    fireEvent.click(screen.getByRole("button", { name: "Mudar endereço" }));
  }

  it("endereço → prévia antigo/novo → Testar e salvar chama changeAddress normalizado", async () => {
    const store = fakeStore({ link: LINK });
    montar(store);
    abrirSheet();

    fireEvent.input(screen.getByLabelText("Endereço novo do hub"), {
      target: { value: "192.168.0.6" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.getByText("192.168.0.5:7777", { selector: "dd" })).toBeTruthy();
    expect(screen.getByText("192.168.0.6:7777", { selector: "dd" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Testar e salvar" }));
    await waitFor(() => expect(store.changeAddress).toHaveBeenCalledWith("192.168.0.6:7777"));
  });

  it("o mesmo endereço ou um da internet não deixam avançar", () => {
    const store = fakeStore({ link: LINK });
    montar(store);
    abrirSheet();
    const field = screen.getByLabelText("Endereço novo do hub");

    fireEvent.input(field, { target: { value: "192.168.0.5:7777" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText(/Esse já é o endereço gravado/)).toBeTruthy();

    fireEvent.input(field, { target: { value: "evil.example:443" } });
    expect(screen.getByText(/rede de casa/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Testar e salvar" })).toBeNull();
  });

  it("outro hub: mostra a recusa e o sheet fica aberto", async () => {
    const store = fakeStore({ link: LINK });
    store.changeAddress.mockRejectedValue(
      Object.assign(new Error("cru"), { name: "SyncError", kind: "other_hub" }),
    );
    montar(store);
    abrirSheet();
    fireEvent.input(screen.getByLabelText("Endereço novo do hub"), {
      target: { value: "192.168.0.6:7777" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Testar e salvar" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/é outro hub/);
    expect(screen.getByRole("button", { name: "Testar e salvar" })).toBeTruthy();
  });

  it("fora de alcance no teste: oferece o guia do certificado do endereço novo", async () => {
    const store = fakeStore({ link: LINK });
    store.changeAddress.mockRejectedValue(
      Object.assign(new Error("cru"), { name: "SyncError", kind: "unreachable" }),
    );
    montar(store);
    abrirSheet();
    fireEvent.input(screen.getByLabelText("Endereço novo do hub"), {
      target: { value: "192.168.0.6:7777" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Testar e salvar" }));

    const guide = await screen.findByRole("link", { name: "Abrir o guia do certificado" });
    expect(guide.getAttribute("href")).toBe("http://192.168.0.6:7778/");
  });

  it("deep link sem token num aparelho pareado abre direto na prévia", () => {
    const store = fakeStore({
      link: LINK,
      deepLink: { address: "192.168.0.6:7777", token: null },
    });
    montar(store);

    expect(screen.getByRole("button", { name: "Testar e salvar" })).toBeTruthy();
    expect(screen.getByText("192.168.0.6:7777", { selector: "dd" })).toBeTruthy();
    expect(store.pendingDeepLink.value).toBeNull();
  });

  it("deep link sem token sem pareamento abre o pareamento com o endereço preenchido", () => {
    const store = fakeStore({ deepLink: { address: "192.168.0.6:7777", token: null } });
    montar(store);

    expect((screen.getByLabelText("Endereço do hub") as HTMLInputElement).value).toBe(
      "192.168.0.6:7777",
    );
    expect((screen.getByLabelText("Código") as HTMLInputElement).value).toBe("");
  });

  it("hub fora de alcance sugere atualizar o endereço, com atalho para o sheet", () => {
    const store = fakeStore({ link: LINK, lastError: UNREACHABLE });
    montar(store);

    expect(screen.getByText(/Se o IP do computador mudou, atualize o endereço/)).toBeTruthy();
    const shortcuts = screen.getAllByRole("button", { name: "Mudar endereço" });
    fireEvent.click(shortcuts[0] as HTMLElement);
    expect(screen.getByLabelText("Endereço novo do hub")).toBeTruthy();
  });

  it("link sem token que chega com a página aberta (hashchange) abre o sheet na prévia", () => {
    const store = fakeStore({ link: LINK });
    montar(store);
    expect(screen.queryByRole("button", { name: "Testar e salvar" })).toBeNull();

    act(() => {
      store.pendingDeepLink.value = { address: "192.168.0.6:7777", token: null };
    });

    expect(screen.getByRole("button", { name: "Testar e salvar" })).toBeTruthy();
    expect(store.pendingDeepLink.value).toBeNull();
  });

  it("antes de a ligação ser lida, o link sem token espera em vez de virar pareamento", () => {
    const store = fakeStore({
      loaded: false,
      deepLink: { address: "192.168.0.6:7777", token: null },
    });
    montar(store);
    expect(store.pendingDeepLink.value).not.toBeNull();

    act(() => {
      store.link.value = LINK;
      store.loaded.value = true;
    });

    expect(screen.getByRole("button", { name: "Testar e salvar" })).toBeTruthy();
    expect(store.pendingDeepLink.value).toBeNull();
  });

  it("durante a rodada, Mudar segue ativo e a dica aparece se ela demora", () => {
    vi.useFakeTimers();
    try {
      const store = fakeStore({ link: LINK, status: "syncing" });
      montar(store);
      const mudar = screen.getByRole("button", { name: "Mudar endereço" }) as HTMLButtonElement;
      expect(mudar.disabled).toBe(false);
      expect(screen.queryByText(/Se o IP do computador mudou/)).toBeNull();

      act(() => {
        vi.advanceTimersByTime(SLOW_SYNC_MS);
      });
      expect(screen.getByText(/Se o IP do computador mudou/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("rodada em curso depois de uma falha de rede mantém a dica", () => {
    montar(
      fakeStore({
        link: LINK,
        status: "syncing",
        lastError: { kind: "timeout", message: "demorou" },
      }),
    );
    expect(screen.getByText(/Se o IP do computador mudou/)).toBeTruthy();
  });

  it("sem erro de rede, a dica não aparece", () => {
    montar(fakeStore({ link: LINK }));
    expect(screen.queryByText(/Se o IP do computador mudou/)).toBeNull();
  });
});
