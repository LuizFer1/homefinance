import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { type BudgetStatus, budgetAlerts, budgetReport } from "../../domain/budgets/status";
import { cardDebtMinor } from "../../domain/cards/open-bills";
import type { AppState } from "../../domain/model/app-state";
import type { Book } from "../../domain/model/book";
import type { Transaction, TransactionKind } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { filterByMonth } from "../../domain/projections/breakdown";
import { estimatedTotals, pendingEstimates } from "../../domain/projections/estimates";
import { filterTransactions, hasFilters, NO_FILTERS } from "../../domain/projections/filter";
import { comingUp, futureDatedMinor } from "../../domain/projections/future-dated";
import { categoryBreakdown, previousMonthComparison } from "../../domain/projections/insights";
import { monthLabelLong, monthOf, monthYearLabel } from "../../domain/projections/periods";
import { totals } from "../../domain/projections/selectors";
import { uncategorized } from "../../domain/projections/uncategorized";
import { availableBalance } from "../../domain/reserves/balances";
import { BookSwitchButton } from "../books/book-switch";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { hideValues } from "../privacy/privacy";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { Avatar } from "../profile/avatar-view";
import { ThemeButton } from "../theme/theme-button";
import { FilterBar, FilterSummary, NothingFound } from "../transactions/transaction-filters";
import { TransactionList } from "../transactions/transaction-list";
import { greetingParts } from "../ui/greeting";
import { Modal, SheetHeader } from "../ui/modal";
import { brl, Money, signedBRL } from "../ui/money";

export interface HomePageProps {
  items: Transaction[];
  state: AppState;
  profile: User | null;
  today: string;
  hour: number;
  onCompose: (kind: TransactionKind) => void;
  onImport: () => void;
  onEdit: (record: Transaction) => void;
  /** Lançamento que acabou de ser salvo, destacado uma vez na lista. */
  freshId?: string | null;
  /**
   * O boot já terminou. Antes dele, a materialização e a fusão dos padrões mudam o saldo e as
   * barras sem que ninguém tenha feito nada: animar seria contar uma mudança que não houve.
   */
  live?: boolean;
  /** Abre a confirmação de valor de uma estimativa. */
  onConfirm: (record: Transaction) => void;
  onOpenProfile: () => void;
  /** Abre a fila de lançamentos sem categoria. Sem ele, o contador não aparece. */
  onClassify?: () => void;
  /** Abre o ajuste de saldo. Sem ele, a ação ao lado do "Saldo total" não aparece. */
  onAdjustBalance?: () => void;
  /** Abre o Orçamento. Sem ele, o aviso de meta em risco não aparece. */
  onOpenBudgets?: () => void;
  /** Abre as faturas dos cartões. Sem ele, a legenda da barra não leva a lugar nenhum. */
  onOpenInvoices?: () => void;
  /** A conta em que a pessoa está. Sem ele vale a pessoal. */
  book?: Book;
  /** Nome do negócio, que substitui a saudação no cabeçalho da conta comercial. */
  businessName?: string | null;
  businessIcon?: string | null;
  /**
   * Troca de conta (ou abre o assistente, se ainda não há conta comercial). Sem ele,
   * o botão não aparece.
   */
  onSwitchBook?: () => void;
  /** "7 dez." quando a última sincronização tem mais de um dia; `null` = em dia ou sem hub. */
  staleSync?: string | null;
  /** Faixa logo abaixo do cabeçalho (aviso de versão nova), como na prancha. */
  banner?: ComponentChildren;
}

/** "Setembro" — nome do mês, sem o ano, com inicial maiúscula. */
function monthName(month: string): string {
  const long = monthLabelLong(month).split(" ")[0] ?? "";
  return long.charAt(0).toLocaleUpperCase("pt-BR") + long.slice(1);
}

/** Quantas categorias cabem sob o total sem empurrar o primeiro lançamento da dobra (#161). */
const TOP_CATEGORIES = 3;

/**
 * Preenchimento da barra de uma categoria: largura cheia deslocada para fora do trilho, e não
 * `width`, para crescer sem refluir a tela.
 *
 * Quando a fatia muda ela parte do tamanho anterior por keyframe. Uma transição falharia
 * justamente na categoria que ultrapassa outra: a linha troca de lugar no DOM, e mover o nó
 * cancela a transição. Ao abrir a tela não há tamanho anterior, então nada anima.
 */
function Bar({ share, color, live }: { share: number; color: string; live: boolean }) {
  const last = useRef<{ share: number; n: number; from?: number }>({ share, n: 0 });
  if (last.current.share !== share) {
    // Antes do boot a fatia nova é absorvida: vira o ponto de partida, sem keyframe.
    last.current = live
      ? { share, n: last.current.n + 1, from: last.current.share }
      : { share, n: last.current.n };
  }
  const { n, from } = last.current;
  const shift = (value: number) => `translateX(${(value - 1) * 100}%)`;

  return (
    <span
      key={n}
      data-grow={from === undefined ? undefined : "true"}
      class="hf-grow block h-full rounded-full"
      style={{
        transform: shift(share),
        backgroundColor: cssVarForToken(color),
        ...(from === undefined ? {} : { "--hf-from": shift(from) }),
      }}
    />
  );
}

/**
 * O "Podemos gastar". Quando o valor muda com a tela aberta, o novo entra de cima se
 * diminuiu e de baixo se aumentou; contar de um ao outro mostraria saldos que nunca existiram.
 *
 * Com "Ocultar valores" nada se move, porque a direção contaria se subiu ou desceu. A mudança
 * de então é esquecida, e não guardada: mostrar de novo não pode repetir o movimento. Trocar
 * de conta remonta a página (`key`), então o saldo da outra conta também não anima.
 *
 * `late`: o valor mudou no mesmo instante em que o sheet do lançamento começou a fechar.
 */
function Balance({ minor, late, live }: { minor: number; late: boolean; live: boolean }) {
  const hidden = hideValues.value;
  const last = useRef<{ minor: number; n: number; change?: "down" | "up" }>({ minor, n: 0 });
  if (last.current.minor !== minor && !live) {
    last.current = { minor, n: last.current.n };
  } else if (last.current.minor !== minor) {
    const change = minor < last.current.minor ? "down" : "up";
    last.current = { minor, n: last.current.n + 1, change };
  }
  if (hidden) last.current.change = undefined;

  // `key` nova a cada mudança: a animação roda na inserção, então dois gastos seguidos tocam duas.
  return (
    <span
      key={last.current.n}
      data-change={last.current.change}
      data-late={late ? "true" : undefined}
      class="hf-change inline-block"
    >
      <Money minor={minor} size={44} fit testId="total-balance" />
    </span>
  );
}

/**
 * "Gastamos em dezembro": a despesa do mês e para onde ela foi.
 *
 * As categorias substituem a barra receita × despesa por cartão: a pergunta desta tela é a
 * direção do gasto, e o cartão já aparece no que foi descontado do disponível. A divisão
 * por pessoa fica no Resumo como "Quem lançou": o dado não diz quem gastou.
 */
function MonthCard({
  items,
  state,
  today,
  live,
}: {
  items: Transaction[];
  state: AppState;
  today: string;
  live: boolean;
}) {
  const month = monthOf(today);
  const monthItems = filterByMonth(items, month);
  const summary = totals(monthItems);
  const estimated = estimatedTotals(monthItems);
  const estimatedMinor = estimated.incomeMinor + estimated.expenseMinor;
  const futureMinor = futureDatedMinor(items, today);
  const top = categoryBreakdown(monthItems, state).slice(0, TOP_CATEGORIES);
  const comparison = previousMonthComparison(items, month, today);

  return (
    <section
      aria-label={`Resumo de ${monthName(month)}`}
      class="mt-5 rounded-lg bg-surface p-4 snug:mt-3 shorter:mt-1.5 shorter:py-3"
    >
      <div class="flex items-baseline justify-between gap-3">
        <h2 class="min-w-0 text-sm text-muted">
          Gastamos em {monthName(month).toLocaleLowerCase("pt-BR")}
        </h2>
        <Money minor={summary.expenseMinor} size={22} fit testId="month-expense" class="shrink-0" />
      </div>
      {top.length > 0 && (
        <ul
          aria-label="Maiores categorias do mês"
          class="mt-2.5 flex flex-col gap-2 shorter:mt-1.5 shorter:gap-1"
        >
          {top.map((row) => (
            <li key={row.id ?? "none"} data-testid="top-category" class="text-[13px]">
              <span class="flex items-baseline justify-between gap-3">
                <span class="min-w-0 truncate">{row.name}</span>
                <span class="hf-num shrink-0 font-medium">{brl(row.amountMinor)}</span>
              </span>
              <span
                aria-hidden="true"
                // Em tela baixa a barra sai: o primeiro lançamento precisa caber (#161), e a
                // ordem e o valor já dizem o tamanho de cada uma.
                class="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-3 shorter:hidden"
              >
                <Bar share={row.share} color={row.color} live={live} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div class="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs shorter:mt-1.5">
        {comparison.previous !== null && comparison.expenseChangePercent !== null && (
          <ExpenseComparison
            percent={comparison.expenseChangePercent}
            previousMonth={comparison.previousMonth}
          />
        )}
        <p class="hf-num text-muted">
          Entrou <span data-testid="month-income">{brl(summary.incomeMinor)}</span>
        </p>
      </div>
      {futureMinor > 0 && (
        <p data-testid="month-future" class="mt-2.5 text-xs text-muted shorter:mt-1.5">
          Inclui <span class="hf-num">{brl(futureMinor)}</span> com data futura
        </p>
      )}
      {/*
        Os números acima já contam as estimativas — o mês "fecha" com elas. A
        linha só diz quanto disso ainda é palpite.
      */}
      {estimatedMinor > 0 && (
        <p data-testid="month-estimated" class="mt-2.5 text-xs text-muted shorter:mt-1.5">
          Inclui <span class="hf-num">~{brl(estimatedMinor)}</span> estimado
        </p>
      )}
    </section>
  );
}

/**
 * "Despesas 4% abaixo de outubro, no mesmo dia". Acima é aviso, abaixo é boa
 * notícia e igual é neutro; a cor reforça o texto, que já diz a direção. A
 * porcentagem não é dinheiro: segue visível com "Ocultar valores".
 */
function ExpenseComparison({ percent, previousMonth }: { percent: number; previousMonth: string }) {
  const name = monthName(previousMonth).toLocaleLowerCase("pt-BR");
  const tone = percent > 0 ? "text-warning-fg" : percent < 0 ? "text-income-fg" : "text-fg/65";
  return (
    <p data-testid="month-comparison" class={`flex items-center gap-1.5 ${tone}`}>
      {percent !== 0 && <Icon name={percent > 0 ? "trend-up" : "trend-down"} size={14} />}
      <span>
        {/* Visível curto, para dividir a linha com "Entrou"; o leitor de tela ouve a frase inteira. */}
        <span class="sr-only">Despesas </span>
        {percent === 0 ? (
          `iguais a ${name}`
        ) : (
          <>
            <span class="hf-num">{Math.abs(percent)}%</span> {percent > 0 ? "acima" : "abaixo"} de{" "}
            {name}
          </>
        )}
        <span class="sr-only">, no mesmo dia</span>
      </span>
    </p>
  );
}

/**
 * "A confirmar": estimativas de séries variáveis esperando o valor real, de
 * todos os meses. Sem notificação (o app é offline), este é o lembrete — e uma
 * estimativa de agosto esquecida ficaria enterrada no extrato sem ele.
 */
function PendingEstimates({
  state,
  onConfirm,
}: {
  state: AppState;
  onConfirm: (record: Transaction) => void;
}) {
  const pending = pendingEstimates(state);
  if (pending.length === 0) return null;

  return (
    <section
      aria-label="A confirmar"
      class="mt-3.5 rounded-lg bg-surface p-4 snug:mt-2.5 snug:py-3"
    >
      <h2 class="hf-label">A confirmar ({pending.length})</h2>
      <ul class="mt-1">
        {pending.map((record) => (
          <li key={record.id} class="flex items-center gap-3">
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{record.description}</span>
              <span class="mt-0.5 block text-xs text-muted">
                {monthYearLabel(record.occurredOn.slice(0, 7))} ·{" "}
                <span class="hf-num">~{brl(record.amountMinor)}</span>
              </span>
            </span>
            <button
              type="button"
              aria-label={`Confirmar ${record.description}`}
              onClick={() => onConfirm(record)}
              class="hf-press inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-[13px]
                font-medium text-accent-300 hover:bg-fg/[0.06]"
            >
              Confirmar
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * "1 passou · 1 perto": um verbo só para o que já ultrapassou o limite ("passou") e "perto" para
 * o que ainda não. Quando só há um dos dois, a frase se completa ("2 perto do limite"), já que
 * a etiqueta sozinha não diz de quê.
 */
function budgetChipParts(overCount: number, nearCount: number) {
  const overText = overCount === 1 ? "passou" : "passaram";
  if (overCount > 0 && nearCount > 0) {
    return (
      <>
        <span class="hf-num">{overCount}</span> {overText} · <span class="hf-num">{nearCount}</span>{" "}
        perto
      </>
    );
  }
  if (overCount > 0) {
    return (
      <>
        <span class="hf-num">{overCount}</span> {overText} do limite
      </>
    );
  }
  return (
    <>
      <span class="hf-num">{nearCount}</span> perto do limite
    </>
  );
}

/**
 * Pendências do Início numa linha de etiquetas tocáveis ("1 passou · 1 perto", "9 sem
 * categoria"), cada uma levando ao que abria quando eram dois blocos de largura inteira.
 * Os blocos empurravam o primeiro lançamento para fora da primeira dobra (#161). Margem e fonte
 * enxutas para os dois chips caberem na mesma linha em 360px: empilhados eram 88px de pendência.
 *
 * A gravidade do limite não vive só na cor: o ícone muda (círculo de alerta quando passou) e
 * o texto lido pelo leitor de tela cita os limites ("Lazer passou do limite"). Só nomes e porcentagem,
 * nunca reais: nada aqui vaza o que "Ocultar valores" esconde. O texto usa os pares `-fg` (os que
 * passam de 4,5:1 sobre o tom de 10% do próprio chip no tema claro: com `expense-fg` e `warning`
 * eram 4,34:1 e abaixo disso, #147). `rows` já vem ordenado por
 * uso, então a pior meta é a primeira.
 */
function AttentionChips({
  atRisk,
  uncategorizedCount,
  onOpenBudgets,
  onClassify,
}: {
  atRisk: BudgetStatus[];
  uncategorizedCount: number;
  onOpenBudgets?: () => void;
  onClassify?: () => void;
}) {
  const showBudgets = onOpenBudgets !== undefined && atRisk[0] !== undefined;
  const showUncategorized = onClassify !== undefined && uncategorizedCount > 0;
  if (!showBudgets && !showUncategorized) return null;

  const overCount = atRisk.filter((row) => row.level === "over").length;
  const nearCount = atRisk.length - overCount;
  const over = overCount > 0;
  const detail = atRisk
    .slice(0, 2)
    .map((row) =>
      row.level === "over"
        ? `${row.category.name} passou do limite`
        : `${row.category.name} ${Math.floor(row.usedRatio * 100)}%`,
    )
    .join(" · ");

  return (
    <ul aria-label="Pendências" class="mt-2 -mb-1 flex flex-wrap gap-x-1.5 shorter:mt-1">
      {showBudgets && (
        <li>
          <button
            type="button"
            onClick={onOpenBudgets}
            data-testid="budget-alert"
            data-level={over ? "over" : "warning"}
            class="hf-press inline-flex min-h-11 items-center"
          >
            <span
              class={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-semibold ${
                over
                  ? "border-expense/40 bg-expense/10 text-danger-fg"
                  : "border-warning/35 bg-warning/10 text-warning-fg"
              }`}
            >
              <Icon name={over ? "warning-circle" : "warning"} size={16} />
              <span>{budgetChipParts(overCount, nearCount)}</span>
            </span>
            <span class="sr-only">{detail}</span>
          </button>
        </li>
      )}
      {showUncategorized && (
        <li>
          <button
            type="button"
            onClick={onClassify}
            data-testid="uncategorized-counter"
            class="hf-press inline-flex min-h-11 items-center"
          >
            <span
              class="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-2.5 text-[13px]
                font-semibold shadow-[var(--hf-card-ring)]"
            >
              <Icon name="tag" size={16} class="text-muted" />
              <span>
                <span class="hf-num">{uncategorizedCount}</span> sem categoria
              </span>
            </span>
          </button>
        </li>
      )}
    </ul>
  );
}

/**
 * Início: saudação, saldo total, o mês, as duas ações diárias e o extrato.
 *
 * O seletor de tema saiu daqui (foi para Ajustes → Aparência): no topo da tela
 * mais usada ele disputava espaço com o saldo por uma decisão que se toma uma
 * vez.
 */
export function HomePage({
  items,
  state,
  profile,
  today,
  hour,
  freshId = null,
  live = true,
  onCompose,
  onImport,
  onEdit,
  onConfirm,
  onOpenProfile,
  onClassify,
  onAdjustBalance,
  onOpenBudgets,
  onOpenInvoices,
  book = "personal",
  businessName = null,
  businessIcon = null,
  onSwitchBook,
  staleSync = null,
  banner,
}: HomePageProps) {
  // O que está nas reservas não é para gastar: contá-lo aqui de novo mostraria
  // o mesmo dinheiro em dois lugares (saldo e reserva) e o saldo pareceria maior
  // do que realmente se pode usar.
  const available = availableBalance(state, today);
  const cardDebt = cardDebtMinor(state, today);
  const ahead = comingUp(items, today);
  const [aheadOpen, setAheadOpen] = useState(false);
  // Estado de tela, não dado: não grava nem sincroniza. A lista do Início é de
  // todos os meses, então não há troca de mês que zere o recorte; sair da aba
  // desmonta a página e zera.
  const [filters, setFilters] = useState(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pendingCategory = uncategorized(items, state).length;
  const atRisk = budgetAlerts(budgetReport(items, state, monthOf(today)).rows);
  const filtering = hasFilters(filters);
  // O que ainda vem sai da lista (tem a linha própria) e volta quando a pessoa busca ou filtra:
  // ali ela procura um lançamento, e escondê-lo pareceria que sumiu.
  const shown = filtering
    ? filterTransactions(items, filters, state)
    : items.filter((item) => item.occurredOn <= today);
  // Sem perfil não há a coluna do avatar: a grade perde uma trilha e tudo anda uma para a esquerda.
  const hasAvatar = profile !== null;
  const greeting = greetingParts(hour, profile?.name);
  const name = greeting.name;

  return (
    <>
      {/*
        Avatar de 48px, saudação e olho de 44px e o tema na ponta direita (o lançamento fica no
        FAB da casca); o chip de conta desce para uma segunda linha que ocupa também o espaço sob
        o olho e o tema. Dentro da coluna da saudação (cerca de 152 px em 360) o chip cortava até
        "Casa · Pessoal"; a saudação, por sua vez, passa a quebrar em duas linhas em vez de
        reticências. A troca de conta não depende do perfil: sem ele a pessoa ainda precisa voltar.
      */}
      <header
        class={`grid items-center gap-x-3 gap-y-1.5 ${
          hasAvatar ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]"
        }`}
      >
        {profile !== null && (
          <button
            type="button"
            aria-label="Editar perfil"
            onClick={onOpenProfile}
            class="hf-press col-start-1 row-start-1 shrink-0 self-start rounded-full"
          >
            <Avatar name={profile.name} color={profile.color} avatar={profile.avatar} size={48} />
          </button>
        )}
        {book === "business" && businessName !== null ? (
          <h1
            data-testid="business-title"
            class="col-start-[-3] row-start-1 line-clamp-2 min-w-0 text-xl leading-tight font-bold tracking-[-0.01em] break-words"
          >
            {businessName}
          </h1>
        ) : (
          <h1
            data-testid="greeting"
            class="col-start-[-3] row-start-1 min-w-0 text-xl leading-tight font-bold tracking-[-0.01em] break-words"
          >
            {/*
              "Boa tarde," numa linha e o nome na outra (INI-7): a coluna tem uns 152px em 360 e
              "Boa tarde, Luiz Fernando" virava "Boa tarde, Lui…". O nome ainda quebra em duas
              linhas antes de cortar, e o espaço depois da vírgula mantém o texto lido inteiro.
            */}
            <span class="block">{name === null ? greeting.period : `${greeting.period}, `}</span>
            {name !== null && <span class="line-clamp-2">{name}</span>}
          </h1>
        )}
        {onSwitchBook !== undefined && (
          <div
            class={`row-start-2 flex min-w-0 ${hasAvatar ? "col-span-2 col-start-2" : "col-span-2 col-start-1"}`}
          >
            <BookSwitchButton
              book={book}
              onSwitch={onSwitchBook}
              businessName={businessName}
              icon={businessIcon}
            />
          </div>
        )}
        <div class="col-start-[-2] row-start-1 flex shrink-0 items-center gap-2">
          <PrivacyToggle />
          <ThemeButton />
        </div>
      </header>

      {banner !== undefined && banner !== false && <div class="mt-4">{banner}</div>}

      <div class="mt-5 flex items-center justify-between gap-3 snug:mt-4">
        <p class="hf-label">{book === "business" ? "Disponível" : "Podemos gastar"}</p>
        {onAdjustBalance !== undefined && (
          <button
            type="button"
            onClick={onAdjustBalance}
            class="hf-press -my-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm
              font-semibold text-accent-300"
          >
            <Icon name="pencil-simple" size={16} />
            Ajustar saldo
          </button>
        )}
      </div>
      <p class="mt-1.5">
        <Balance minor={available} late={freshId !== null} live={live} />
      </p>
      {/* Explica por que o número difere do banco: a compra no cartão já saiu daqui. */}
      {cardDebt > 0 && (
        <button
          type="button"
          onClick={onOpenInvoices}
          disabled={onOpenInvoices === undefined}
          data-testid="card-debt"
          class="hf-press -my-1 inline-flex min-h-11 items-center gap-1 text-left text-[13px] text-muted"
        >
          <span>
            Já descontados <span class="hf-num">{brl(cardDebt)}</span> do cartão a pagar
          </span>
          {onOpenInvoices !== undefined && <Icon name="caret-right" size={14} />}
        </button>
      )}
      {staleSync !== null && (
        <p data-testid="stale-sync" class="text-[13px] text-muted">
          Última sincronização: {staleSync}
        </p>
      )}

      {!filtering && items.length > 0 && (
        <MonthCard items={items} state={state} today={today} live={live} />
      )}

      {!filtering && ahead.items.length > 0 && (
        <button
          type="button"
          onClick={() => setAheadOpen(true)}
          data-testid="coming-up"
          class="hf-press mt-2.5 shorter:mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-lg bg-surface px-4
            text-left text-[13px]"
        >
          <span class="min-w-0 flex-1 truncate text-muted">
            Ainda vem · {ahead.items.length}{" "}
            {ahead.items.length === 1 ? "lançamento" : "lançamentos"}
          </span>
          <span class="hf-num shrink-0 font-medium">{signedBRL(ahead.netMinor)}</span>
          <Icon name="caret-right" size={14} class="shrink-0 text-muted" />
        </button>
      )}
      <Modal open={aheadOpen} title="Ainda vem" onClose={() => setAheadOpen(false)}>
        <SheetHeader title="Ainda vem" onClose={() => setAheadOpen(false)} />
        {aheadOpen && (
          <>
            <p class="mt-1 text-sm text-muted">Só saem do disponível no dia de cada um</p>
            <TransactionList
              items={ahead.items}
              state={state}
              today={today}
              currentUserId={profile?.id ?? null}
              onEdit={(record) => {
                setAheadOpen(false);
                onEdit(record);
              }}
              onCompose={() => onCompose("expense")}
            />
          </>
        )}
      </Modal>

      <PendingEstimates state={state} onConfirm={onConfirm} />

      {/*
        Sem lançamento algum a primeira dobra é de sobra, então a faixa de importar
        fica de largura inteira, à vista de quem começa. Com lançamentos ela vira o ícone
        ao lado de Filtros, para o primeiro lançamento caber sem rolar (#161); o atalho de
        Ajustes continua.
      */}
      {items.length === 0 && (
        <button
          type="button"
          onClick={onImport}
          class="hf-press mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-lg border
            border-divider text-sm text-fg/75 hover:bg-fg/[0.05]"
        >
          <Icon name="file-pdf" size={16} />
          Importar fatura ou extrato
        </button>
      )}

      <AttentionChips
        atRisk={atRisk}
        uncategorizedCount={pendingCategory}
        onOpenBudgets={onOpenBudgets}
        onClassify={onClassify}
      />

      {items.length > 0 && (
        <FilterBar
          state={state}
          items={items}
          listed={items.length - ahead.items.length}
          filters={filters}
          onChange={setFilters}
          sheetOpen={filtersOpen}
          onSheetOpen={setFiltersOpen}
          onImport={onImport}
          onCompose={() => onCompose("expense")}
        />
      )}

      {filtering && shown.length > 0 && <FilterSummary items={shown} />}

      {filtering && shown.length === 0 ? (
        <NothingFound filters={filters} onClear={() => setFilters(NO_FILTERS)} />
      ) : (
        <TransactionList
          items={shown}
          state={state}
          today={today}
          currentUserId={profile?.id ?? null}
          freshId={freshId}
          onEdit={onEdit}
          onCompose={() => onCompose("expense")}
        />
      )}

      {filtering && shown.length > 0 && (
        <p class="mt-4 text-center text-[13px] text-muted">Fim da lista filtrada</p>
      )}
    </>
  );
}
