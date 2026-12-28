import { committedPercent, type FreeMoney } from "../../domain/projections/free-money";
import { brl, Money } from "../ui/money";
import { monthWord } from "./parts";

/** Marcas de referência do comprometido: até 50% há folga; acima de 70% qualquer imprevisto aperta. */
const COMFORT_MARKS = [50, 70] as const;

/** Mesmo corpo do `Money` de 36 px: o "~" fica do tamanho do número, e não miúdo e solto. */
const TILDE_SIZE = 36;

/** "~" colado ao número, do mesmo tamanho dele; o leitor de tela ouve "aproximadamente". */
function Approx() {
  return (
    <>
      <span class="sr-only">aproximadamente </span>
      <span
        aria-hidden="true"
        class="hf-num font-bold tracking-[-0.03em]"
        style={{ fontSize: `${TILDE_SIZE}px`, lineHeight: 1.1 }}
      >
        ~
      </span>
    </>
  );
}

/**
 * Sem renda recorrente não há "livre": o número seria só a conta das saídas sem a entrada
 * que falta cadastrar, e o "−R$ 869,90" em letra grande lia como "fico no vermelho". O
 * card diz o que é verdade (quanto já está comprometido), sem barra (não há renda para
 * ser a régua) e com o caminho para cadastrar o salário, ou a receita na conta comercial.
 */
function CommittedOnly({ free, business = false, onRegisterIncome }: Props) {
  return (
    <section
      aria-label="Comprometido no mês que vem"
      class="rounded-[24px] bg-highlight p-5 text-on-highlight"
    >
      <h3 class="text-sm font-medium text-on-highlight-muted">
        Já comprometido em {monthWord(free.month)}
      </h3>
      <p class="mt-2 flex items-baseline">
        {free.estimated && <Approx />}
        <Money
          minor={free.expenseMinor}
          size={TILDE_SIZE}
          testId="committed-money"
          unitClass="text-on-highlight-muted"
        />
      </p>
      <p class="mt-2 text-xs text-on-highlight-muted text-pretty">
        {business
          ? "Cadastre uma receita recorrente para ver quanto dela já está comprometido"
          : "Cadastre o salário como recorrente para ver quanto da renda já está comprometido"}
      </p>
      {free.estimated && (
        <p class="mt-1 text-xs text-on-highlight-muted text-pretty">
          Inclui a estimativa de contas com valor variável
        </p>
      )}
      {onRegisterIncome !== undefined && (
        <button
          type="button"
          onClick={onRegisterIncome}
          class="hf-press mt-4 inline-flex h-11 items-center justify-center rounded-full
            bg-on-highlight px-5 text-sm font-semibold text-highlight"
        >
          {business ? "Cadastrar receita" : "Cadastrar salário"}
        </button>
      )}
    </section>
  );
}

interface Props {
  free: FreeMoney;
  /** Conta comercial: negócio não tem salário a receber, e o convite fala em receita. */
  business?: boolean;
  /** Abre o lançamento de receita recorrente. Sem ele o convite perde o botão e fica o texto. */
  onRegisterIncome?: () => void;
}

/**
 * "Dinheiro livre mês que vem": o que sobra das entradas recorrentes depois das
 * saídas recorrentes.
 *
 * A barra é neutra, sem verde nem vermelho: ela mostra uma proporção (quanto das
 * entradas já tem destino), não um julgamento. Vermelho aqui fica só para o
 * número quando ele fecha negativo. As marcas de 50% e 70% são referência
 * discreta, não alarme. O `aria-label` da barra carrega só a porcentagem, para
 * não ler o que "Ocultar valores" esconde.
 *
 * Sem renda recorrente o card vira "Já comprometido em <mês>" (ver `CommittedOnly`): o
 * número negativo só aparece quando há entrada cadastrada, como no painel do hub.
 */
export function FreeMoneyCard({ free, business, onRegisterIncome }: Props) {
  if (free.incomeMinor <= 0)
    return <CommittedOnly free={free} business={business} onRegisterIncome={onRegisterIncome} />;

  const committed = Math.min(1, free.expenseMinor / free.incomeMinor);
  const percent = committedPercent(free);

  return (
    <section
      aria-label="Dinheiro livre mês que vem"
      class="rounded-[24px] bg-highlight p-5 text-on-highlight"
    >
      <h3 class="text-sm font-medium text-on-highlight-muted">Livre em {monthWord(free.month)}</h3>
      <p class="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span class="inline-flex items-baseline">
          {free.estimated && <Approx />}
          <Money
            minor={free.freeMinor}
            size={36}
            testId="free-money"
            unitClass="text-on-highlight-muted"
          />
        </span>
        <span data-testid="free-money-of" class="hf-num text-sm text-on-highlight-muted">
          de {brl(free.incomeMinor)}
        </span>
      </p>
      <div
        role="img"
        aria-label={`${Math.round(committed * 100)}% das entradas recorrentes já comprometidos`}
        class="relative mt-4 h-2"
      >
        <div class="h-full overflow-hidden rounded-full bg-on-highlight/15">
          <span
            class="block h-full rounded-full bg-on-highlight/60"
            style={{ width: `${committed * 100}%` }}
          />
        </div>
        {percent !== null &&
          COMFORT_MARKS.map((mark) => (
            <span
              key={mark}
              data-testid={`committed-mark-${mark}`}
              aria-hidden="true"
              class="absolute -inset-y-1 -translate-x-1/2 border-l border-dotted border-on-highlight/50"
              style={{ left: `${mark}%` }}
            />
          ))}
      </div>
      <p data-testid="free-money-expense" class="hf-num mt-2 text-xs text-on-highlight-muted">
        {brl(free.expenseMinor)} já comprometido
        {percent !== null && ` · ${percent}% da renda fixa`}
      </p>
      <p class="mt-1 text-xs text-on-highlight-muted text-pretty">
        Até 50% há folga; acima de 70% qualquer imprevisto aperta
      </p>
      {free.estimated && (
        <p class="mt-1 text-xs text-on-highlight-muted text-pretty">
          Inclui a estimativa de contas com valor variável
        </p>
      )}
    </section>
  );
}
