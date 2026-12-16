import { useState } from "preact/hooks";
import { TextField } from "../business/fields";
import { Button } from "../ui/button";
import { HINT } from "../ui/field";
import { type StepProblem, StepSheet } from "../ui/step-sheet";
import { addressProblem, caGuideUrl, normalizeAddress } from "./address";
import { QrScanner, type QrScannerDeps } from "./qr-scanner";
import { describeFailure } from "./status";

const STEPS = ["Endereço", "Conferir"] as const;
const FIELD = "hub-new-address";

export interface AddressSheetProps {
  /** Endereço gravado hoje (`link.address`). */
  current: string;
  /** Veio do QR "atualizar endereço": abre na prévia, já preenchido. */
  initial?: string;
  /** `SyncStore.changeAddress`: confere a epoch no endereço novo e só então grava. */
  onSave: (address: string) => Promise<void>;
  onClose: () => void;
  /**
   * O QR de endereço novo do hub, lido pela câmera do app. Quem chama remonta o
   * sheet com o endereço lido, já na prévia — o mesmo caminho do deep link.
   */
  onScanned: (address: string) => void;
  /** Só o teste troca a câmera. */
  scannerDeps?: QrScannerDeps;
  onStale?: () => void;
}

/**
 * Trocar o endereço do hub pareado (o DHCP mudou o IP do computador) sem parear
 * de novo: chave, epoch e cursor ficam, e o hub não ganha um aparelho repetido.
 * A prévia mostra antigo → novo, porque o toque em "Testar e salvar" fala com a
 * rede: a pessoa confere antes para onde a chave vai.
 */
export function AddressSheet({
  current,
  initial,
  onSave,
  onClose,
  onScanned,
  scannerDeps,
  onStale,
}: AddressSheetProps) {
  const [address, setAddress] = useState(initial ?? "");
  // A câmera só liga a pedido: abrir o sheet para digitar não acende a luz de privacidade.
  const [scanning, setScanning] = useState(false);
  // Sem câmera utilizável o leitor explica e o botão de fechar vira o caminho de volta ao campo.
  const [noCamera, setNoCamera] = useState(false);
  // Falha de rede ou TLS no último teste: o guia do certificado do endereço novo é o próximo passo.
  const [unreachable, setUnreachable] = useState(false);
  const normalized = normalizeAddress(address);

  function validate(index: number): StepProblem | null {
    if (index !== 0) return null;
    if (address.trim() === "") return { field: FIELD, message: "Informe o endereço novo do hub." };
    const problem = addressProblem(address);
    if (problem !== null) return { field: FIELD, message: problem };
    if (normalized === current) {
      return { field: FIELD, message: "Esse já é o endereço gravado. Informe o novo." };
    }
    return null;
  }

  async function save() {
    if (normalized === null) return;
    setUnreachable(false);
    try {
      await onSave(normalized);
    } catch (cause) {
      const failure = describeFailure(cause);
      setUnreachable(failure.kind === "unreachable" || failure.kind === "timeout");
      // O StepSheet mostra a mensagem: a traduzida, não a crua do chunk.
      throw new Error(failure.message);
    }
  }

  const valid = initial !== undefined && validate(0) === null;

  return (
    <StepSheet
      title="Mudar endereço"
      subtitle="Mesmo hub, IP novo"
      steps={STEPS}
      initialIndex={valid ? STEPS.length - 1 : 0}
      validate={validate}
      finishLabel="Testar e salvar"
      onFinish={save}
      onClose={onClose}
      renderStep={(step, { error }) => (
        <>
          {step === "Endereço" && (
            <>
              <TextField
                id={FIELD}
                label="Endereço novo do hub"
                icon="wifi-high"
                value={address}
                onValue={(value) => {
                  setAddress(value);
                  setUnreachable(false);
                }}
                error={error(FIELD)}
                placeholder="ex.: 192.168.0.6:7777"
              />
              <p class={HINT}>
                Está na janela do HubFinance no computador, em Conexão. Este aparelho continua
                pareado: só o endereço muda.
              </p>
              {scanning ? (
                <div class="mt-4">
                  <QrScanner
                    deps={scannerDeps}
                    onStale={onStale}
                    manual="o endereço"
                    onUnavailable={setNoCamera}
                    onLink={(link) => {
                      // Um QR de pareamento (com código) também traz o endereço; o código
                      // não serve aqui, e o aparelho continua com a chave que tem.
                      setScanning(false);
                      onScanned(link.address);
                    }}
                  />
                  <Button
                    variant={noCamera ? "primary" : "secondary"}
                    icon="keyboard"
                    iconSide="left"
                    class="mt-3 w-full"
                    onClick={() => setScanning(false)}
                  >
                    Digitar o endereço
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  icon="qr-code"
                  iconSide="left"
                  class="mt-4 w-full"
                  onClick={() => setScanning(true)}
                >
                  Ler o QR code
                </Button>
              )}
            </>
          )}
          {step === "Conferir" && (
            <>
              <dl class="divide-y divide-divider rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]">
                <div class="flex min-h-[52px] items-center justify-between gap-4">
                  <dt class="shrink-0 text-sm text-muted">Antigo</dt>
                  <dd class="hf-num min-w-0 truncate text-sm text-muted line-through">{current}</dd>
                </div>
                <div class="flex min-h-[52px] items-center justify-between gap-4">
                  <dt class="shrink-0 text-sm text-muted">Novo</dt>
                  <dd class="hf-num min-w-0 truncate text-sm font-semibold">{normalized ?? ""}</dd>
                </div>
              </dl>
              <p class={HINT}>
                O app confere se é o mesmo hub antes de gravar. Se for outro, nada muda.
              </p>
              {unreachable && normalized !== null && (
                <p class={HINT}>
                  <a
                    href={caGuideUrl(normalized)}
                    target="_blank"
                    rel="noreferrer"
                    class="font-semibold text-accent underline underline-offset-2"
                  >
                    Abrir o guia do certificado
                  </a>
                </p>
              )}
            </>
          )}
        </>
      )}
    />
  );
}
