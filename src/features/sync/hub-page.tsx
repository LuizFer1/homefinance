import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import { ignoreHandled } from "../session/session";
import { Button } from "../ui/button";
import { FIELD_ERROR, FIELD_PAGE, HINT, LABEL } from "../ui/field";
import { Modal } from "../ui/modal";
import { PageHeader } from "../ui/page-header";
import { Progress } from "../ui/progress";
import { StepCarets } from "../ui/step-carets";
import { useSwipeNav } from "../ui/use-swipe-nav";
import { addressProblem, caGuideUrl, normalizeAddress, normalizeToken } from "./address";
import { AddressSheet } from "./address-sheet";
import type { HubDeepLink } from "./deep-link";
import { QrScanner, type QrScannerDeps } from "./qr-scanner";
import { describeHubStatus, lastSyncWhen } from "./status";
import type { SyncStore } from "./store";

export interface HubPageProps {
  sync: SyncStore;
  /** Sugestão para "Nome deste aparelho" (`guessDeviceName`). */
  deviceNameGuess: string;
  onBack: () => void;
  /** "Ir para o Início" na etapa Pronto; sem ele, volta para Ajustes. */
  onHome?: () => void;
  /** Só o teste troca a câmera. */
  scannerDeps?: QrScannerDeps;
  /** Leitor de QR velho demais: o app busca a versão nova. */
  onStale?: () => void;
}

// Alerta e erro usam `danger`: `expense` é a cor de despesa, não de falha.
const ALERT = "mt-4 rounded-2xl bg-danger/10 p-3.5 text-sm leading-snug text-danger-fg";
const LINK = "font-semibold text-accent underline underline-offset-2";
const CARD = "bg-surface shadow-[var(--hf-card-ring)]";

type Tone = "accent" | "wifi" | "ok" | "danger" | "neutral" | "node";

const TONES: Record<Tone, string> = {
  accent: "bg-accent/18 text-accent",
  wifi: "bg-accent-900 text-accent",
  ok: "bg-income/18 text-income-fg",
  danger: "bg-danger/18 text-danger-fg",
  neutral: "bg-surface-2 text-muted",
  node: "bg-surface text-fg shadow-[var(--hf-card-ring)]",
};

/** Círculo de ícone da prancha: o tom diz o estado antes de a pessoa ler o texto. */
function StatusTile({ icon, tone, size }: { icon: string; tone: Tone; size: number }) {
  return (
    <span
      aria-hidden="true"
      class={`grid shrink-0 place-items-center rounded-full ${TONES[tone]}`}
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** Celular, Wi-Fi da casa e computador: o caminho dos dados, sem internet no meio. */
function Path() {
  const node = (icon: string, label: string, tone: Tone) => (
    <div class="flex w-[84px] flex-col items-center gap-1.5 text-center">
      <span class={`grid size-16 place-items-center rounded-[20px] ${TONES[tone]}`}>
        <Icon name={icon} size={28} />
      </span>
      <span class="text-xs text-muted">{label}</span>
    </div>
  );
  return (
    <div aria-hidden="true" class="mt-5 flex items-start justify-between">
      {node("device-mobile", "Este celular", "node")}
      <span class="mt-8 h-px flex-1 border-t-2 border-dashed border-divider" />
      {node("wifi-high", "Wi-Fi da casa", "wifi")}
      <span class="mt-8 h-px flex-1 border-t-2 border-dashed border-divider" />
      {node("desktop", "HubFinance", "node")}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ComponentChildren }) {
  return (
    <li class={`${CARD} flex items-start gap-3.5 rounded-[18px] px-4 py-3.5`}>
      <span class="hf-num grid size-7 shrink-0 place-items-center rounded-full bg-accent-900 text-[13px] font-bold text-accent-200">
        {n}
      </span>
      <div class="min-w-0">
        <p class="text-[15px] font-semibold">{title}</p>
        <p class="mt-0.5 text-[13px] leading-[1.45] text-muted">{children}</p>
      </div>
    </li>
  );
}

function GuideLink({ address }: { address: string }) {
  return (
    <a href={caGuideUrl(address)} target="_blank" rel="noreferrer" class={LINK}>
      Abrir o guia do certificado
    </a>
  );
}

function PairForm({
  sync,
  initial,
  deviceNameGuess,
  focusPair,
  onAttempt,
  onFail,
  onScan,
}: {
  sync: SyncStore;
  initial: HubDeepLink | null;
  deviceNameGuess: string;
  /** Veio de um QR ou link: a pessoa só confere o endereço e toca em Parear. */
  focusPair: boolean;
  onAttempt: () => void;
  onFail: () => void;
  onScan: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (focusPair) form.current?.querySelector<HTMLButtonElement>("button[type=submit]")?.focus();
  }, [focusPair]);
  const current = sync.link.value;
  const [address, setAddress] = useState(initial?.address ?? current?.address ?? "");
  const [token, setToken] = useState(initial?.token ?? "");
  const [deviceName, setDeviceName] = useState(current?.deviceName || deviceNameGuess);
  const [problem, setProblem] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const digits = token.replace(/[-\s]/g, "").toUpperCase();

  const normalizedAddress = normalizeAddress(address);
  // Campo vazio não é erro ainda; preenchido e recusado, a pessoa precisa saber por quê.
  const addressHint = address.trim() === "" ? null : addressProblem(address);
  const normalizedToken = normalizeToken(token);
  const name = deviceName.trim();
  const valid =
    normalizedAddress !== null && normalizedToken !== null && name.length > 0 && name.length <= 64;
  const busy = sync.status.value === "pairing";
  const unreachable = sync.lastError.value?.kind === "unreachable";
  // A falha leva o foco ao alerta: o toque em "Parear" precisa de retorno na parte visível.
  useEffect(() => {
    if (problem !== null) alertRef.current?.focus();
  }, [problem]);

  async function handleSubmit(event: Event) {
    event.preventDefault();
    if (normalizedAddress === null || normalizedToken === null || !valid) return;
    setProblem(null);
    // Antes do `pair`: ele grava o vínculo no meio, e sem isto a tela piscaria o cartão
    // de "pareado" antes de chegar ao Pronto.
    onAttempt();
    try {
      await sync.pair({ address: normalizedAddress, token: normalizedToken, deviceName: name });
    } catch {
      onFail();
      // A mensagem traduzida já está em `lastError`; a exceção só sinaliza a falha.
      setProblem(sync.lastError.value?.message ?? "Não foi possível parear.");
    }
  }

  return (
    <form ref={form} onSubmit={handleSubmit}>
      <label class={LABEL} for="hub-address">
        Endereço do hub
      </label>
      <div class="relative mt-2">
        <Icon
          name="wifi-high"
          size={18}
          class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
        />
        <input
          id="hub-address"
          name="hub-address"
          type="text"
          inputMode="url"
          autocomplete="off"
          autocapitalize="off"
          placeholder="192.168.0.5:7777"
          aria-invalid={addressHint !== null ? true : undefined}
          class={`${FIELD_PAGE} pl-11`}
          value={address}
          onInput={(event) => setAddress(event.currentTarget.value)}
        />
      </div>
      {addressHint !== null && <p class={FIELD_ERROR}>{addressHint}</p>}
      {normalizedAddress !== null && (
        <p class={HINT}>
          Primeira vez neste hub? Instale o certificado, é o que deixa a conexão segura dentro de
          casa. <GuideLink address={normalizedAddress} />
        </p>
      )}

      <label class={`${LABEL} mt-4`} for="hub-token">
        Código
      </label>
      {/* Um input só (colar, autofill e teclado seguem nativos) sobre 6 células de exibição. */}
      <div class="relative mt-2">
        <div aria-hidden="true" class="flex gap-2">
          {Array.from({ length: 6 }, (_, index) => {
            const active = focused && index === Math.min(digits.length, 5);
            return (
              <span
                key={index}
                class={`hf-num grid h-[60px] flex-1 place-items-center rounded-[14px] bg-surface text-[26px] font-bold ${
                  active
                    ? "shadow-[inset_0_0_0_2px_var(--color-accent)]"
                    : "shadow-[inset_0_0_0_1px_var(--color-divider)]"
                }`}
              >
                {digits[index] ?? ""}
              </span>
            );
          })}
        </div>
        <input
          id="hub-token"
          name="hub-token"
          type="text"
          autocomplete="one-time-code"
          autocapitalize="characters"
          class="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent text-base"
          value={token}
          onInput={(event) => {
            const next = event.currentTarget.value.replace(/[-\s]/g, "").toUpperCase().slice(0, 6);
            // O campo também mostra o valor normalizado: sem isso o input (invisível) guardaria
            // o texto colado inteiro enquanto as células mostram só 6.
            event.currentTarget.value = next;
            setToken(next);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>
      <p class={HINT}>Aparece na janela do hub ao lado do QR code. Vale cinco minutos.</p>

      <label class={`${LABEL} mt-4`} for="hub-device">
        Nome deste aparelho
      </label>
      <input
        id="hub-device"
        name="hub-device"
        type="text"
        maxLength={64}
        autocomplete="off"
        class={`${FIELD_PAGE} mt-2`}
        value={deviceName}
        onInput={(event) => setDeviceName(event.currentTarget.value)}
      />

      {/*
        O alerta vem ANTES do botão: depois do "Ler o QR code" ele nascia abaixo da dobra, e
        justo quando o hub não responde a tela visível não mudava em nada. Recebe o foco, o
        que também o leva para dentro da área visível.
      */}
      {problem !== null && (
        <p ref={alertRef} role="alert" tabIndex={-1} class={`${ALERT} mt-5 outline-none`}>
          {problem}
          {unreachable && normalizedAddress !== null && (
            <>
              {" "}
              <GuideLink address={normalizedAddress} />
            </>
          )}
        </p>
      )}

      <Button
        type="submit"
        class={`${problem !== null ? "mt-4" : "mt-6"} w-full`}
        disabled={!valid || busy}
      >
        {busy ? "Pareando…" : "Parear"}
      </Button>
      <button
        type="button"
        disabled={busy}
        onClick={onScan}
        class="hf-press mt-2 inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-base font-semibold text-fg disabled:opacity-50"
      >
        <Icon name="qr-code" size={18} />
        Ler o QR code
      </button>
    </form>
  );
}

const STEP_LABELS = ["Antes de parear", "Leia o QR code", "Pronto"] as const;
type PairStep = "antes" | "parear" | "pronto";
const PAIR_STEPS = ["antes", "parear", "pronto"] as const;

const H1 = "text-[26px] font-bold tracking-[-0.02em]";

function Before({ onStart }: { onStart: () => void }) {
  return (
    <>
      <div class="mt-4 flex flex-col gap-[18px]">
        <h2 class={H1}>Antes de parear</h2>
        <Path />
        <p class="-mt-1.5 text-[15px] leading-normal text-muted text-pretty">
          O hub junta os lançamentos dos celulares da casa. Ele não usa internet: tudo passa só pela
          sua rede.
        </p>
        <ol class="space-y-2.5">
          <Step n={1} title="Abra o HubFinance no computador">
            Ele fica na bandeja do Windows, perto do relógio.
          </Step>
          <Step n={2} title="Use o mesmo Wi-Fi">
            O celular e o computador precisam estar na rede da casa. O navegador pode pedir
            permissão para acessar dispositivos na sua rede local: aceite, é a conexão com o seu
            computador.
          </Step>
          <Step n={3} title="Instale o certificado do hub">
            É o que deixa a conexão segura dentro de casa, e basta uma vez. O guia abre no passo
            seguinte, quando o endereço do hub estiver preenchido.
          </Step>
        </ol>
      </div>
      {/*
        A única ação da introdução ficava na segunda tela (a página tem mais de 1000 px em 360):
        rodapé colado logo acima da barra de abas, como o dos sheets. `sticky` e não `fixed`:
        o <main> carrega o transform do arraste, que ancoraria o `fixed` nele e não na janela.
      */}
      <div
        data-testid="pair-footer"
        class="sticky bottom-[calc(var(--hf-nav-h)+max(1.125rem,env(safe-area-inset-bottom))+1px)] z-[5]
          -mx-5 mt-6 border-t border-divider bg-surface px-5 py-3"
      >
        <Button class="w-full" onClick={onStart}>
          Começar
        </Button>
      </div>
    </>
  );
}

function Done({ name, onHome }: { name: string; onHome: () => void }) {
  return (
    <>
      <div class="mt-4 flex flex-col gap-[18px]">
        <h2 class={H1}>Pronto!</h2>
        <div class="flex flex-col items-center gap-3.5 pt-6 pb-2 text-center">
          <span
            aria-hidden="true"
            class="grid size-[88px] place-items-center rounded-full bg-income/18 text-income-fg"
          >
            <Icon name="check" size={44} />
          </span>
          <p role="status" class="text-base">
            Este celular está pareado com o <b>{name}</b>.
          </p>
        </div>
      </div>
      <Button class="mt-6 w-full" onClick={onHome}>
        Ir para o Início
      </Button>
    </>
  );
}

/**
 * Pareamento em três etapas (Antes de parear, Leia o QR code ou Digite o
 * código, Pronto). Ler e digitar se alternam dentro da etapa 2: o QR só
 * preenche a tela de código, e quem pareia é o toque em "Parear", com o
 * endereço à vista.
 */
function PairWizard({
  sync,
  initial,
  deviceNameGuess,
  scannerDeps,
  onStale,
  skipIntro,
  fresh,
  setFresh,
  onHome,
}: {
  sync: SyncStore;
  initial: HubDeepLink | null;
  deviceNameGuess: string;
  scannerDeps?: QrScannerDeps;
  onStale?: () => void;
  /** Hub revogado: a pessoa já passou pelo "Antes" uma vez. */
  skipIntro: boolean;
  fresh: boolean;
  setFresh: (fresh: boolean) => void;
  onHome: () => void;
}) {
  // Link de deep link ou volta do hub revogado: vai direto ao código.
  const direct = initial !== null || skipIntro;
  const [step, setStep] = useState<PairStep>(direct ? "parear" : "antes");
  const [mode, setMode] = useState<"qr" | "code">(direct ? "code" : "qr");
  const [scanned, setScanned] = useState<HubDeepLink | null>(initial);
  // Sem câmera utilizável, "Digitar o código" é o único caminho: vira o botão principal.
  const [noCamera, setNoCamera] = useState(false);
  const done = fresh && sync.link.value !== null;
  const current: PairStep = done ? "pronto" : step;
  const index = PAIR_STEPS.indexOf(current);
  const maxReachable = done ? 2 : 1;

  const labels: readonly string[] = [
    STEP_LABELS[0],
    mode === "qr" ? STEP_LABELS[1] : "Digite o código",
    STEP_LABELS[2],
  ];

  function goTo(id: PairStep) {
    if (done || id === "pronto") return;
    setStep(id);
  }
  const swipe = useSwipeNav({
    screens: PAIR_STEPS,
    screen: current,
    enabled: !done,
    onChange: goTo,
  });
  // O arraste do app mora no <main>: sem parar a propagação, arrastar o assistente trocaria de aba.
  const stop = (handler: (event: PointerEvent) => void) => (event: PointerEvent) => {
    event.stopPropagation();
    handler(event);
  };
  const go = (i: number) => goTo(PAIR_STEPS[i] ?? current);

  return (
    <div class="mt-3">
      <Progress
        steps={labels}
        current={index}
        maxReachable={maxReachable}
        onGo={go}
        aside={
          // Na etapa Pronto as setas ficam invisíveis, e não somem: a barra não pula de lugar.
          <span class={done ? "invisible" : undefined} aria-hidden={done ? true : undefined}>
            <StepCarets current={index} maxReachable={maxReachable} onGo={go} />
          </span>
        }
      />
      <div
        class="touch-pan-y"
        onPointerDown={stop(swipe.onPointerDown)}
        onPointerMove={stop(swipe.onPointerMove)}
        onPointerUp={stop(swipe.onPointerUp)}
        onPointerCancel={stop(swipe.onPointerCancel)}
        data-swiping={swipe["data-swiping"]}
        style={swipe.style}
      >
        {current === "antes" && <Before onStart={() => setStep("parear")} />}
        {current === "parear" && mode === "qr" && (
          <>
            <div class="mt-4 flex flex-col gap-[18px]">
              <h2 class={H1}>Leia o QR code</h2>
              <p class="-mt-1.5 text-[15px] leading-normal text-muted">
                No computador, abra <b class="text-fg">Conexão</b> e clique em{" "}
                <b class="text-fg">Gerar código</b>. Aponte a câmera para o QR code.
              </p>
              <QrScanner
                deps={scannerDeps}
                onStale={onStale}
                onUnavailable={setNoCamera}
                onLink={(link) => {
                  setScanned(link);
                  setMode("code");
                }}
              />
            </div>
            <Button
              variant={noCamera ? "primary" : "secondary"}
              icon="keyboard"
              iconSide="left"
              class="mt-6 w-full"
              onClick={() => setMode("code")}
            >
              Digitar o código
            </Button>
          </>
        )}
        {current === "parear" && mode === "code" && (
          <div class="mt-4 flex flex-col gap-[18px]">
            <h2 class={H1}>Digite o código</h2>
            <p class="-mt-1.5 text-[15px] leading-normal text-muted">
              É o código de 6 caracteres que aparece junto do QR code no computador.
            </p>
            <PairForm
              // Um QR novo remonta o formulário: o estado inicial dele só é lido na montagem.
              key={scanned === null ? "manual" : `${scanned.address}-${scanned.token}`}
              sync={sync}
              initial={scanned}
              deviceNameGuess={deviceNameGuess}
              focusPair={scanned !== null}
              onAttempt={() => setFresh(true)}
              onFail={() => setFresh(false)}
              onScan={() => {
                setScanned(null);
                setMode("qr");
              }}
            />
          </div>
        )}
        {current === "pronto" && <Done name={sync.link.value?.name ?? "hub"} onHome={onHome} />}
      </div>
    </div>
  );
}

/** Rodada aberta há mais que isto já mostra a dica de IP trocado. */
export const SLOW_SYNC_MS = 5000;

/** Sheet "Mudar endereço" aberto: `seq` muda a cada abertura e remonta o sheet. */
interface Sheet {
  address: string;
  seq: number;
}

/** Quanto tempo o aviso "Sincronizado agora" fica na tela depois de um toque em Sincronizar agora. */
export const SYNCED_NOTICE_MS = 4000;

/** "1 registro enviado" / "77 registros enviados": o número diz o quê, e concorda com ele. */
function recordsText(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function PairedCard({ sync, onChangeAddress }: { sync: SyncStore; onChangeAddress: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Aviso passageiro de que o toque em Sincronizar agora valeu: sem ele, a tela de depois era
  // igual à de antes (mesmo minuto, mesmos números) e a pessoa não sabia se algo aconteceu.
  const [justSynced, setJustSynced] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (noticeTimer.current !== null) clearTimeout(noticeTimer.current);
    },
    [],
  );
  const link = sync.link.value;
  const syncing = sync.status.value === "syncing";
  const summary = sync.lastSummary.value;
  // Rodada que demora já é sinal de IP morto: no boot com o IP antigo ela fica presa até o
  // timeout (30 s), sem erro ainda para mostrar. A dica não espera por ele.
  const [slowSync, setSlowSync] = useState(false);
  useEffect(() => {
    setSlowSync(false);
    if (!syncing) return;
    const timer = setTimeout(() => setSlowSync(true), SLOW_SYNC_MS);
    return () => clearTimeout(timer);
  }, [syncing]);
  if (link === null) return null;

  async function handleSync() {
    setProblem(null);
    setJustSynced(false);
    if (noticeTimer.current !== null) clearTimeout(noticeTimer.current);
    try {
      await sync.sync();
      // A rodada pode terminar sem lançar e ainda assim ter falhado (o motivo vai para
      // `lastError`): só quem deu certo ganha o aviso.
      if (sync.lastError.value === null) {
        setJustSynced(true);
        noticeTimer.current = setTimeout(() => setJustSynced(false), SYNCED_NOTICE_MS);
      }
    } catch {
      setProblem(sync.lastError.value?.message ?? "Não foi possível sincronizar.");
    }
  }

  const rejected = summary?.rejected.length ?? 0;
  const invalid = summary?.invalid ?? 0;

  const errorKind = sync.lastError.value?.kind;
  const failed = sync.lastError.value !== null;
  const offline = errorKind === "unreachable" || errorKind === "timeout";
  // A linha de status não repete o título: no offline diz o que fazer, no sync diz o que ocorre.
  const baseStatus = describeHubStatus({
    link,
    status: sync.status.value,
    revoked: sync.revoked.value,
    lastError: sync.lastError.value,
    lastSyncAt: sync.lastSyncAt.value,
  });
  // Sincronizado, o título já diz o verbo: a linha de baixo só diz quando ("Hoje, 12:51").
  const when =
    failed || sync.revoked.value || sync.lastSyncAt.value === null
      ? null
      : lastSyncWhen(sync.lastSyncAt.value, new Date());
  const statusText = syncing
    ? "Enviando e recebendo lançamentos"
    : offline
      ? "O computador pode estar desligado ou fora da rede"
      : when !== null
        ? `${when.charAt(0).toUpperCase()}${when.slice(1)}`
        : baseStatus;
  // Fora de alcance mantém o alerta (leva o guia do certificado); os demais erros já
  // estão na linha de status, e repeti-los num terceiro lugar só polui.
  const showAlert = problem !== null && (errorKind === "unreachable" || !failed);
  let tone: Tone = "ok";
  let icon = "check";
  let title = sync.lastSyncAt.value === null ? "Pareado" : "Sincronizado";
  if (syncing) {
    tone = "accent";
    icon = "arrows-clockwise";
    title = "Sincronizando…";
  } else if (failed) {
    tone = "danger";
    icon = "warning";
    title = offline ? "Hub não respondeu" : "Não sincronizou";
  }

  return (
    <div class="mt-5">
      <div class={`${CARD} rounded-[24px] p-5`}>
        <div class="flex items-center gap-3.5">
          <StatusTile icon={icon} tone={tone} size={52} />
          <div class="min-w-0 flex-1">
            <p class="text-xl font-bold leading-tight">{title}</p>
            <p role="status" class="mt-0.5 text-sm leading-[1.4] text-muted">
              {statusText}
            </p>
          </div>
        </div>
        {summary !== null && (
          <p class="mt-3 text-[13px] text-muted">
            {recordsText(summary.pushed, "registro enviado", "registros enviados")} ·{" "}
            {recordsText(summary.pulled, "recebido", "recebidos")}
            {rejected > 0 && (
              <span class="text-danger-fg">
                {" "}
                · {rejected} {rejected === 1 ? "recusada" : "recusadas"} pelo hub
              </span>
            )}
            {invalid > 0 && (
              <span class="text-danger-fg">
                {" "}
                · {invalid} {invalid === 1 ? "ignorada" : "ignoradas"}
              </span>
            )}
          </p>
        )}
        <Button
          variant="secondary"
          icon="arrows-clockwise"
          iconSide="left"
          class="mt-3.5 w-full"
          disabled={syncing}
          onClick={handleSync}
        >
          {syncing ? "Sincronizando…" : failed ? "Tentar de novo" : "Sincronizar agora"}
        </Button>
        {justSynced && !failed && (
          <p
            role="status"
            data-testid="synced-notice"
            class="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-income-fg"
          >
            <Icon name="check" size={16} />
            Sincronizado agora
          </p>
        )}
        {showAlert && (
          <p role="alert" class={ALERT}>
            {problem}
            {/* Fora de alcance inclui certificado não confiável: o guia é o próximo passo. */}
            {sync.lastError.value?.kind === "unreachable" && (
              <>
                {" "}
                <GuideLink address={link.address} />
              </>
            )}
          </p>
        )}
        {/*
          Hub fora de alcance costuma ser o DHCP do roteador trocando o IP do computador: a dica
          leva direto à troca de endereço, em vez de a pessoa desparear e parear de novo.
        */}
        {/* Mesmo durante a rodada: trocar o endereço corta a que está presa no IP antigo. */}
        {(offline || slowSync) && (
          <p class={HINT}>
            Se o IP do computador mudou, atualize o endereço.{" "}
            <button type="button" class={`hf-press ${LINK}`} onClick={onChangeAddress}>
              Mudar endereço
            </button>
          </p>
        )}
      </div>

      <dl class={`${CARD} mt-3 rounded-[20px] divide-y divide-divider px-4`}>
        <div class="flex min-h-[52px] items-center justify-between gap-4">
          <dt class="shrink-0 text-sm text-muted">Hub</dt>
          <dd class="min-w-0 truncate text-sm font-medium">{link.name}</dd>
        </div>
        <div class="flex min-h-[52px] items-center justify-between gap-4">
          <dt class="shrink-0 text-sm text-muted">Endereço</dt>
          <dd class="flex min-w-0 items-center gap-3">
            <span class="hf-num min-w-0 truncate text-sm font-medium">{link.address}</span>
            <button
              type="button"
              aria-label="Mudar endereço"
              onClick={onChangeAddress}
              class={`hf-press shrink-0 text-sm ${LINK}`}
            >
              Mudar
            </button>
          </dd>
        </div>
        <div class="flex min-h-[52px] items-center justify-between gap-4">
          <dt class="shrink-0 text-sm text-muted">Este aparelho</dt>
          <dd class="min-w-0 truncate text-sm font-medium">{link.deviceName}</dd>
        </div>
      </dl>

      {confirming ? (
        <div class="mt-5">
          <p class={HINT}>Os seus dados ficam no celular. O hub continua com o que já recebeu.</p>
          <div class="mt-3 flex gap-3">
            <Button variant="secondary" class="flex-1" onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              class="flex-1"
              onClick={() => void sync.unpair().catch(ignoreHandled)}
            >
              Desconectar
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={syncing}
          onClick={() => setConfirming(true)}
          class="hf-press mx-auto mt-5 flex h-[52px] items-center gap-2 text-base font-semibold text-danger-fg disabled:opacity-50"
        >
          <Icon name="power" size={18} />
          Desconectar deste aparelho
        </button>
      )}
    </div>
  );
}

/**
 * Sub-tela de Ajustes, e não sheet: três estados, um formulário e a orientação
 * de certificado e permissão de rede não cabem num bottom sheet, e o deep link
 * do QR precisa de um destino para abrir.
 */
export function HubPage({
  sync,
  deviceNameGuess,
  onBack,
  onHome,
  scannerDeps,
  onStale,
}: HubPageProps) {
  const link = sync.link.value;
  const revoked = sync.revoked.value;
  const loaded = sync.loaded.value;
  const pending = sync.pendingDeepLink.value;
  // Do toque em Parear até "Ir para o Início": o vínculo já está gravado no meio do `pair`, mas
  // a tela ainda é do assistente (etapa Pronto), e não do cartão de hub pareado.
  const [fresh, setFresh] = useState(false);
  const showWizard = link === null || revoked || fresh;

  // Cada abertura (toque, deep link, QR lido no sheet) ganha um número novo: o sheet e o
  // assistente leem o estado inicial só na montagem, e o número os remonta.
  const seq = useRef(0);
  const next = () => {
    seq.current += 1;
    return seq.current;
  };
  /**
   * Para onde vai um deep link. Sem token e com hub pareado (e vivo), é a troca de
   * endereço, já na prévia; o resto (com token, ou sem pareamento) é o assistente,
   * com o endereço e o código que vieram preenchidos.
   */
  function route(deepLink: HubDeepLink): { initial: HubDeepLink | null; sheet: Sheet | null } {
    const paired = sync.link.value !== null && !sync.revoked.value;
    return deepLink.token === null && paired
      ? { initial: null, sheet: { address: deepLink.address, seq: next() } }
      : { initial: deepLink, sheet: null };
  }
  // Antes de `loaded`, `link === null` não quer dizer "não pareado": o link espera.
  const [opening] = useState(() =>
    pending !== null && loaded ? route(pending) : { initial: null, sheet: null },
  );
  const [initial, setInitial] = useState(opening.initial);
  const [wizardKey, setWizardKey] = useState(0);
  // Sheet "Mudar endereço": null = fechado; `address` vem preenchido ("" = em branco).
  const [addressSheet, setAddressSheet] = useState<Sheet | null>(opening.sheet);
  const openSheet = (address: string) => setAddressSheet({ address, seq: next() });

  // O deep link é consumido uma vez — um token na signal depois disso só poderia vazar.
  // Também cobre o link que chega depois: com o app aberto, ou antes de a ligação ser lida.
  const consumed = useRef(pending !== null && loaded);
  useEffect(() => {
    if (pending === null || !loaded) return;
    sync.pendingDeepLink.value = null;
    if (consumed.current) {
      consumed.current = false;
      return;
    }
    const routed = route(pending);
    if (routed.sheet !== null) {
      setAddressSheet(routed.sheet);
    } else {
      setInitial(routed.initial);
      setWizardKey(next());
    }
    // `route` lê as signals da store na hora, e não precisa ser dependência.
  }, [pending, loaded, sync]);

  return (
    <section aria-label="Hub de sincronização">
      <PageHeader
        title={showWizard ? "Sincronizar com o hub" : "Hub da casa"}
        subtitle={showWizard ? undefined : "Sincronizar com o hub"}
        onBack={onBack}
      />

      {showWizard ? (
        <>
          {revoked && !fresh && (
            <p role="alert" class={ALERT}>
              Este aparelho foi removido do hub. Pareie de novo para voltar a sincronizar.
            </p>
          )}
          <PairWizard
            key={wizardKey}
            sync={sync}
            initial={initial}
            deviceNameGuess={deviceNameGuess}
            scannerDeps={scannerDeps}
            onStale={onStale}
            skipIntro={revoked}
            fresh={fresh}
            setFresh={setFresh}
            onHome={onHome ?? onBack}
          />
          {revoked && !fresh && (
            <button
              type="button"
              class={`hf-press mt-5 inline-flex h-11 items-center text-sm ${LINK}`}
              onClick={() => void sync.unpair().catch(ignoreHandled)}
            >
              Esquecer este hub
            </button>
          )}
        </>
      ) : (
        <PairedCard sync={sync} onChangeAddress={() => openSheet("")} />
      )}

      <Modal
        open={addressSheet !== null && link !== null}
        title="Mudar endereço"
        onClose={() => setAddressSheet(null)}
      >
        {addressSheet !== null && link !== null && (
          <AddressSheet
            key={addressSheet.seq}
            current={link.address}
            initial={addressSheet.address === "" ? undefined : addressSheet.address}
            onSave={(address) => sync.changeAddress(address)}
            onClose={() => setAddressSheet(null)}
            onScanned={openSheet}
            scannerDeps={scannerDeps}
            onStale={onStale}
          />
        )}
      </Modal>
    </section>
  );
}
