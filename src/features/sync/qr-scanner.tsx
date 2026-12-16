import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";
import type { HubDeepLink } from "./deep-link";
import { parseHubQr } from "./qr-payload";

/** O que a câmera e o decodificador precisam; injetável para o teste não pedir hardware. */
export interface QrDetector {
  detect: (source: HTMLVideoElement) => Promise<string | null>;
}

export interface QrScannerDeps {
  getStream: () => Promise<MediaStream>;
  /** `BarcodeDetector` do navegador, ou o decodificador JS do chunk `qr-scan`. */
  createDetector: () => Promise<QrDetector>;
  /** Intervalo entre leituras, em ms. */
  intervalMs: number;
  isOnline: () => boolean;
}

/**
 * O leitor (chunk `qr-scan`) não carregou. Offline é arquivo não baixado;
 * online é uma aba velha pedindo um arquivo que o último deploy apagou.
 */
export class QrReaderUnavailableError extends Error {
  readonly offline: boolean;

  constructor(offline: boolean, cause: unknown) {
    super(offline ? "Leitor de QR não baixado" : "Leitor de QR da versão anterior", { cause });
    this.name = "QrReaderUnavailableError";
    this.offline = offline;
  }
}

/** Largura máxima do quadro entregue ao decodificador JS: mais que isso só custa CPU. */
const FRAME_WIDTH = 640;

interface NativeDetector {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
}

type NativeCtor = (new (options: {
  formats: string[];
}) => NativeDetector) & {
  getSupportedFormats?: () => Promise<string[]>;
};

/**
 * Só vale se o `BarcodeDetector` declara `qr_code`: em alguns navegadores ele
 * existe sem o formato, e o leitor ficaria procurando para sempre.
 */
async function nativeDetector(): Promise<QrDetector | null> {
  const Native = (globalThis as { BarcodeDetector?: NativeCtor }).BarcodeDetector;
  if (Native === undefined) return null;
  const formats = await Native.getSupportedFormats?.().catch((): string[] => []);
  if (!formats?.includes("qr_code")) return null;
  const detector = new Native({ formats: ["qr_code"] });
  return { detect: async (video) => (await detector.detect(video))[0]?.rawValue ?? null };
}

/** Sem `BarcodeDetector` (Safari) o decodificador chega por `import()`, num chunk só dele. */
async function scriptDetector(): Promise<QrDetector> {
  const { decodeQr } = await import("./qr-scan");
  const canvas = document.createElement("canvas");
  return {
    detect: async (video) => {
      if (!video.videoWidth) return null;
      const scale = Math.min(1, FRAME_WIDTH / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (context === null) return null;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      return decodeQr(context.getImageData(0, 0, canvas.width, canvas.height));
    },
  };
}

export const BROWSER_DEPS: QrScannerDeps = {
  getStream: () => {
    const devices = navigator.mediaDevices;
    // Sem `mediaDevices` (página fora de https): tela própria, o texto de permissão mentiria.
    if (devices === undefined) return Promise.reject(new DOMException("", "NotSupportedError"));
    return devices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  },
  createDetector: async () => (await nativeDetector()) ?? (await scriptDetector()),
  intervalMs: 250,
  isOnline: () => navigator.onLine,
};

type Phase = "starting" | "scanning" | "denied" | "insecure" | "reader-offline" | "reader-stale";

export interface QrScannerProps {
  onLink: (link: HubDeepLink) => void;
  deps?: QrScannerDeps;
  /** Sem câmera utilizável: quem chama promove "Digitar o código" a botão principal. */
  onUnavailable?: (unavailable: boolean) => void;
  /** Versão aberta velha demais: hora de buscar a nova (`update.check(true)`). */
  onStale?: () => void;
  /** O que digitar sem câmera, para as mensagens: "o código" no pareamento, "o endereço" na troca. */
  manual?: string;
}

const CORNERS = {
  tl: "top-0 left-0 rounded-tl-[14px] border-t-4 border-l-4",
  tr: "top-0 right-0 rounded-tr-[14px] border-t-4 border-r-4",
  bl: "bottom-0 left-0 rounded-bl-[14px] border-b-4 border-l-4",
  br: "bottom-0 right-0 rounded-br-[14px] border-b-4 border-r-4",
} as const;

/**
 * A câmera traseira e o laço de leitura. O stream para ao desmontar (sair da
 * etapa), com a aba oculta e ao achar o código: câmera acesa depois disso é
 * luz de privacidade acesa sem motivo. Nenhum quadro sai do aparelho e nada é
 * gravado: o `<video>` só alimenta o decodificador.
 */
export function QrScanner({
  onLink,
  deps = BROWSER_DEPS,
  onUnavailable,
  onStale,
  manual = "o código",
}: QrScannerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>("starting");
  const [foreign, setForeign] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Aba oculta para o stream; ao voltar, `visible` reinicia a leitura.
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");
  // Ref e não dependência: um `onLink` novo a cada render reabriria a câmera.
  const found = useRef(onLink);
  found.current = onLink;
  // Tudo o que o chamador pode recriar a cada render fica em ref: como dependência do efeito,
  // cada render reabriria a câmera, e uma falha viraria um laço de getUserMedia.
  const depsRef = useRef(deps);
  depsRef.current = deps;
  const staleRef = useRef(onStale);
  staleRef.current = onStale;

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // `attempt` só existe para refazer a leitura em "Permitir a câmera".
  useEffect(() => {
    if (!visible) return;
    const deps = depsRef.current;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let foreignTimer: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      clearTimeout(timer);
      clearTimeout(foreignTimer);
      for (const track of stream?.getTracks() ?? []) track.stop();
      stream = null;
      if (video.current !== null) video.current.srcObject = null;
    };

    async function run() {
      setPhase("starting");
      try {
        const opened = await deps.getStream();
        if (cancelled) {
          for (const track of opened.getTracks()) track.stop();
          return;
        }
        stream = opened;
        const element = video.current;
        if (element === null) return;
        element.srcObject = opened;
        await Promise.resolve(element.play?.()).catch(() => {});
        let detector: QrDetector;
        try {
          detector = await deps.createDetector();
        } catch (cause) {
          const offline = !deps.isOnline();
          if (!offline) staleRef.current?.();
          throw new QrReaderUnavailableError(offline, cause);
        }
        if (cancelled) return;
        setPhase("scanning");

        const tick = async () => {
          if (cancelled) return;
          // Quadro ainda sem imagem (readyState < 2) não vale a leitura.
          const text =
            element.readyState >= 2 ? await detector.detect(element).catch(() => null) : null;
          if (cancelled) return;
          if (text !== null) {
            const link = parseHubQr(text);
            if (link !== null) {
              stop();
              found.current(link);
              return;
            }
            setForeign(true);
            clearTimeout(foreignTimer);
            foreignTimer = setTimeout(() => setForeign(false), 3000);
          }
          timer = setTimeout(tick, deps.intervalMs);
        };
        void tick();
      } catch (error) {
        // O stream já pode estar aberto (o leitor falhou depois): câmera acesa sem uso não fica.
        stop();
        if (cancelled) return;
        if (error instanceof QrReaderUnavailableError) {
          setPhase(error.offline ? "reader-offline" : "reader-stale");
        } else if (error instanceof DOMException && error.name === "NotSupportedError") {
          setPhase("insecure");
        } else {
          setPhase("denied");
        }
      }
    }
    void run();

    return () => {
      cancelled = true;
      stop();
    };
  }, [visible, attempt]);

  const unavailable = phase !== "starting" && phase !== "scanning";
  const notify = useRef(onUnavailable);
  notify.current = onUnavailable;
  useEffect(() => {
    notify.current?.(unavailable);
  }, [unavailable]);
  useEffect(() => () => notify.current?.(false), []);

  if (unavailable) {
    const copy = {
      denied: [
        "Sem acesso à câmera",
        `Libere a câmera para o HomeFinance nos ajustes do celular, ou digite ${manual}.`,
      ],
      insecure: [
        "Câmera indisponível neste endereço",
        `O navegador só libera a câmera em páginas seguras. Digite ${manual}.`,
      ],
      "reader-offline": [
        "Leitor de QR não baixado",
        `Ele é baixado uma vez, com internet. Sem rede agora, digite ${manual}.`,
      ],
      "reader-stale": [
        "Leitor de QR indisponível",
        `Esta versão do app ficou velha. Buscamos a nova; ao atualizar, tente de novo, ou digite ${manual}.`,
      ],
    } as const;
    const [title, text] = copy[phase as keyof typeof copy];
    return (
      <div class="flex h-[300px] flex-col items-center justify-center gap-3 rounded-[28px] bg-surface p-6 text-center shadow-[var(--hf-card-ring)]">
        <span class="grid size-14 place-items-center rounded-full bg-surface-2 text-muted">
          <Icon name="camera-slash" size={26} />
        </span>
        <b class="text-base">{title}</b>
        <span class="text-sm text-muted">{text}</span>
        {phase !== "insecure" && (
          <Button variant="secondary" class="h-11" onClick={() => setAttempt((n) => n + 1)}>
            {phase === "denied" ? "Permitir a câmera" : "Tentar de novo"}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div class="relative grid h-[300px] place-items-center overflow-hidden rounded-[28px] bg-black">
      <video
        ref={video}
        muted
        playsInline
        aria-label="Câmera procurando o QR code"
        class="absolute inset-0 size-full object-cover"
      />
      <div aria-hidden="true" class="relative size-[200px]">
        {(Object.keys(CORNERS) as Array<keyof typeof CORNERS>).map((at) => (
          <span key={at} class={`absolute size-9 border-scan ${CORNERS[at]}`} />
        ))}
        <div class="absolute top-24 right-3.5 left-3.5 h-0.5 bg-scan shadow-[0_0_12px_var(--color-scan)]" />
      </div>
      <span
        role="status"
        class="absolute bottom-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-3 py-1.5 text-[13px] text-white"
      >
        {foreign ? "Esse QR não é do HubFinance" : "Procurando o código…"}
      </span>
    </div>
  );
}
