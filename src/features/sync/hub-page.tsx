import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons/icon";
import { ignoreHandled } from "../session/session";
import { Button } from "../ui/button";
import { FIELD_ERROR, FIELD_PAGE, HINT, LABEL } from "../ui/field";
import { PageHeader } from "../ui/page-header";
import { addressProblem, caGuideUrl, normalizeAddress, normalizeToken } from "./address";
import type { HubDeepLink } from "./deep-link";
import { describeHubStatus } from "./status";
import type { SyncStore } from "./store";

export interface HubPageProps {
  sync: SyncStore;
  /** Sugestão para "Nome deste aparelho" (`guessDeviceName`). */
  deviceNameGuess: string;
  onBack: () => void;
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
}: {
  sync: SyncStore;
  initial: HubDeepLink | null;
  deviceNameGuess: string;
}) {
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

  async function handleSubmit(event: Event) {
    event.preventDefault();
    if (normalizedAddress === null || normalizedToken === null || !valid) return;
    setProblem(null);
    try {
      await sync.pair({ address: normalizedAddress, token: normalizedToken, deviceName: name });
    } catch {
      // A mensagem traduzida já está em `lastError`; a exceção só sinaliza a falha.
      setProblem(sync.lastError.value?.message ?? "Não foi possível parear.");
    }
  }

  return (
    <form onSubmit={handleSubmit} class="mt-6">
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

      <Button type="submit" class="mt-6 w-full" disabled={!valid || busy}>
        {busy ? "Pareando…" : "Parear"}
      </Button>

      {problem !== null && (
        <p role="alert" class={ALERT}>
          {problem}
          {unreachable && normalizedAddress !== null && (
            <>
              {" "}
              <GuideLink address={normalizedAddress} />
            </>
          )}
        </p>
      )}

      <h2 class="mt-8 text-base font-bold">Antes de parear</h2>
      <ol class="mt-3 space-y-2.5">
        <Step n={1} title="Abra o HubFinance no computador">
          Ele fica na bandeja do Windows, perto do relógio.
        </Step>
        <Step n={2} title="Use o mesmo Wi-Fi">
          O celular e o computador precisam estar na rede de casa. O navegador pode pedir permissão
          para acessar dispositivos na sua rede local: aceite, é a conexão com o seu computador.
        </Step>
        <Step n={3} title="Instale o certificado do hub">
          É o que deixa a conexão segura dentro de casa, e basta uma vez.{" "}
          {normalizedAddress === null ? (
            "Digite o endereço acima para ver o guia."
          ) : (
            <GuideLink address={normalizedAddress} />
          )}
        </Step>
      </ol>
    </form>
  );
}

function PairedCard({ sync }: { sync: SyncStore }) {
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const link = sync.link.value;
  const syncing = sync.status.value === "syncing";
  const summary = sync.lastSummary.value;
  if (link === null) return null;

  async function handleSync() {
    setProblem(null);
    try {
      await sync.sync();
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
  const statusText = syncing
    ? "Enviando e recebendo lançamentos"
    : offline
      ? "O computador pode estar desligado ou fora da rede"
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
            Enviados {summary.pushed} · Recebidos {summary.pulled}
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
      </div>

      <dl class={`${CARD} mt-3 rounded-[20px] divide-y divide-divider px-4`}>
        <div class="flex min-h-[52px] items-center justify-between gap-4">
          <dt class="shrink-0 text-sm text-muted">Hub</dt>
          <dd class="min-w-0 truncate text-sm font-medium">{link.name}</dd>
        </div>
        <div class="flex min-h-[52px] items-center justify-between gap-4">
          <dt class="shrink-0 text-sm text-muted">Endereço</dt>
          <dd class="hf-num min-w-0 truncate text-sm font-medium">{link.address}</dd>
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
export function HubPage({ sync, deviceNameGuess, onBack }: HubPageProps) {
  // O deep link é consumido uma vez: montou com ele preenchido, não precisa
  // dele de novo — e um token na signal depois disso só poderia vazar.
  const [initial] = useState(() => sync.pendingDeepLink.value);
  useEffect(() => {
    sync.pendingDeepLink.value = null;
  }, [sync]);

  const link = sync.link.value;
  const revoked = sync.revoked.value;

  return (
    <section aria-label="Hub de sincronização">
      <PageHeader
        title={link !== null && !revoked ? "Hub da casa" : "Sincronizar com o hub"}
        subtitle={link !== null && !revoked ? "Sincronizar com o hub" : undefined}
        onBack={onBack}
      />

      {link === null || revoked ? (
        <>
          {revoked ? (
            <p role="alert" class={ALERT}>
              Este aparelho foi removido do hub. Pareie de novo para voltar a sincronizar.
            </p>
          ) : (
            <>
              <Path />
              <p class="mt-5 text-[15px] leading-normal text-muted text-pretty">
                O hub é um programa que roda no seu computador e passa os lançamentos de um celular
                para o outro pela rede de casa. Nada passa pela internet.
              </p>
            </>
          )}
          <PairForm sync={sync} initial={initial} deviceNameGuess={deviceNameGuess} />
          {revoked && (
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
        <PairedCard sync={sync} />
      )}
    </section>
  );
}
