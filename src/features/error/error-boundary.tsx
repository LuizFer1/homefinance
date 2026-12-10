import { Component, type ComponentChildren } from "preact";

export interface ErrorFallbackInfo {
  error: unknown;
  /** Limpa o erro: os filhos são montados do zero, porque o fallback os havia desmontado. */
  reset: () => void;
}

export interface ErrorBoundaryProps {
  /**
   * Muda quando a pessoa sai da tela que quebrou (aba, sub-tela). Limpa o erro no
   * mesmo render da troca: sem isto, a tela nova nasceria já substituída pela
   * mensagem da antiga, e o menu de pé não serviria de saída.
   */
  resetKey?: string;
  fallback: (info: ErrorFallbackInfo) => ComponentChildren;
  /**
   * Avisa quando o limite passa a mostrar (ou deixa de mostrar) o fallback. A casca usa
   * para esconder o que não faz sentido sobre a tela de erro (faixa de erro da sessão, FAB).
   */
  onFailedChange?: (failed: boolean) => void;
  children: ComponentChildren;
}

interface ErrorBoundaryState {
  /**
   * Flag à parte porque o valor lançado pode ser qualquer coisa em JS (`throw ""`,
   * `throw 0`): testar o próprio `error` deixaria a árvore quebrada passar por boa.
   */
  failed: boolean;
  error: unknown;
  key: string | undefined;
}

/**
 * Limite de erro de desenho. Classe e não `useErrorBoundary`: o reset por troca de
 * tela precisa de `getDerivedStateFromProps` (limpa no mesmo render); o hook exigiria
 * um efeito observando a chave, com um quadro a mais mostrando o erro velho.
 *
 * Só pega erro de desenho/efeito dos filhos. Erro em manipulador de evento e em
 * promessa não passa por aqui (e já chega à tela via `session.error`).
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    failed: false,
    error: null,
    key: this.props.resetKey,
  };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { failed: true, error };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey === state.key) return null;
    return { key: props.resetKey, failed: false, error: null };
  }

  private notified = false;

  override componentDidUpdate(): void {
    this.notify();
  }

  override componentWillUnmount(): void {
    if (this.notified) this.props.onFailedChange?.(false);
  }

  private notify(): void {
    if (this.state.failed === this.notified) return;
    this.notified = this.state.failed;
    this.props.onFailedChange?.(this.state.failed);
  }

  override componentDidCatch(error: unknown): void {
    // O `state` ainda é o velho aqui (o setState do getDerivedStateFromError só vale no
    // próximo render), por isso avisa direto em vez de passar por `notify`.
    if (!this.notified) {
      this.notified = true;
      this.props.onFailedChange?.(true);
    }
    // Só o console do aparelho: nada de telemetria. Sem isto o erro só existiria
    // dentro do bloco recolhido, e o desenvolvedor perderia o stack original.
    console.error(error);
  }

  private reset = (): void => {
    this.setState({ failed: false, error: null });
  };

  override render() {
    if (this.state.failed) {
      return this.props.fallback({ error: this.state.error, reset: this.reset });
    }
    return this.props.children;
  }
}
