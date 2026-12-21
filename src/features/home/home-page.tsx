import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { type BudgetStatus, budgetAlerts, budgetReport } from "../../domain/budgets/status";
import type { AppState } from "../../domain/model/app-state";
import type { Book } from "../../domain/model/book";
import type { Transaction, TransactionKind } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { filterByMonth } from "../../domain/projections/breakdown";
import { cardSpend } from "../../domain/projections/card-bar";
import { estimatedTotals, pendingEstimates } from "../../domain/projections/estimates";
import { filterTransactions, hasFilters, NO_FILTERS } from "../../domain/projections/filter";
import { previousMonthComparison } from "../../domain/projections/insights";
import { monthLabelLong, monthOf, monthYearLabel } from "../../domain/projections/periods";
import { totals } from "../../domain/projections/selectors";
import { uncategorized } from "../../domain/projections/uncategorized";
import { availableBalance, savedInMonth } from "../../domain/reserves/balances";
import { BookSwitchButton } from "../books/book-switch";
import { cssVarForToken } from "../colors/color-token";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { Avatar } from "../profile/avatar-view";
import { ThemeButton } from "../theme/theme-button";
import { FilterBar, FilterSummary, NothingFound } from "../transactions/transaction-filters";
import { TransactionList } from "../transactions/transaction-list";
import { greetingParts } from "../ui/greeting";
import { brl, compactBRL, Money, moneyParts } from "../ui/money";
import { SavedText } from "../ui/saved-line";

export interface HomePageProps {
  items: Transaction[];
  state: AppState;
  profile: User | null;
  today: string;
  hour: number;
  onCompose: (kind: TransactionKind) => void;
  onImport: () => void;
  onEdit: (record: Transaction) => void;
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
  /** Faixa logo abaixo do cabeçalho (aviso de versão nova), como na prancha. */
  banner?: ComponentChildren;
}

/** "Setembro" — nome do mês, sem o ano, com inicial maiúscula. */
function monthName(month: string): string {
  const long = monthLabelLong(month).split(" ")[0] ?? "";
  return long.charAt(0).toLocaleUpperCase("pt-BR") + long.slice(1);
}

/**
 * Card do mês corrente: receitas, despesas e a barra dividida entre as duas.
 *
 * O saldo total fica acima dele de propósito, e cada número diz qual recorte é
 * o seu: dois valores chamados "saldo" na mesma tela seriam um bug de leitura
 * no primeiro mês em que deixassem de coincidir.
 */
function MonthCard({
  items,
  state,
  today,
  onOpenInvoices,
}: {
  items: Transaction[];
  state: AppState;
  today: string;
  onOpenInvoices?: () => void;
}) {
  const month = monthOf(today);
  const monthItems = filterByMonth(items, month);
  const summary = totals(monthItems);
  const moved = summary.incomeMinor + summary.expenseMinor;
  const estimated = estimatedTotals(monthItems);
  const estimatedMinor = estimated.incomeMinor + estimated.expenseMinor;
  const saved = savedInMonth(state, month);
  // O gasto no cartão é uma parte da despesa que já está no total (a barra
  // subtrai na compra, como o resto do app), nunca uma soma por fora.
  const spend = cardSpend(monthItems, state);
  const otherExpenseMinor = Math.max(0, summary.expenseMinor - spend.cardMinor);
  const comparison = previousMonthComparison(items, month, today);

  return (
    <section
      aria-label={`Resumo de ${monthName(month)}`}
      class="mt-6 rounded-lg bg-surface p-4 snug:mt-4 shorter:py-3"
    >
      {/*
        Cada número diz o que é logo abaixo ("entrou", "saiu"): antes só o leitor de tela sabia, e a
        cor era a única pista (#180, INI-6). Sem sinal com "Ocultar valores": "+" e "−" revelariam
        qual é receita e qual é despesa (INI-8), por isso o sinal vem de `moneyParts`, que o apaga.
      */}
      <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h2 class="text-[15px]">{monthName(month)}</h2>
        <p class="hf-num flex gap-4 text-[13px] font-medium">
          <span class="flex flex-col items-end text-income-fg">
            <span data-testid="month-income">
              {moneyParts(summary.incomeMinor, "always").sign}
              {moneyParts(summary.incomeMinor).whole}
              {moneyParts(summary.incomeMinor).cents}
            </span>
            <span class="text-[11px] font-normal text-muted">entrou</span>
          </span>
          <span class="flex flex-col items-end text-expense-fg">
            <span data-testid="month-expense">
              {moneyParts(-summary.expenseMinor).sign}
              {moneyParts(summary.expenseMinor).whole}
              {moneyParts(summary.expenseMinor).cents}
            </span>
            <span class="text-[11px] font-normal text-muted">saiu</span>
          </span>
        </p>
      </div>
      {/*
        Barra dividida proporcional; sem movimento, fica só o trilho. Com gasto
        em cartão, a despesa se parte: o que não foi no cartão segue na cor de
        despesa e cada cartão ganha um segmento na cor que a pessoa escolheu.
        Sem cartão com gasto, é a barra de sempre.
      */}
      <div
        aria-hidden="true"
        data-testid="month-bar"
        class={`mt-3 flex gap-[3px] overflow-hidden rounded-full ${
          // Com cartões não há trilho cinza: as cores se apoiam no próprio card, onde
          // têm 3:1 nos dois temas (ver `card-colors.contrast.test.ts`).
          spend.segments.length > 0 ? "h-1.5" : "h-1 bg-neutral-800"
        }`}
      >
        {moved > 0 && (
          <>
            <span class="rounded-full bg-income" style={{ flexGrow: summary.incomeMinor }} />
            {spend.segments.length === 0 ? (
              <span class="rounded-full bg-expense" style={{ flexGrow: summary.expenseMinor }} />
            ) : (
              <>
                {otherExpenseMinor > 0 && (
                  <span class="rounded-full bg-expense" style={{ flexGrow: otherExpenseMinor }} />
                )}
                {spend.segments.map((segment) => (
                  <span
                    key={segment.key}
                    data-testid="card-segment"
                    data-segment={segment.key}
                    class="rounded-full"
                    style={{
                      flexGrow: segment.minor,
                      // Piso de largura: um cartão com gasto pequeno ainda aparece.
                      minWidth: "4px",
                      backgroundColor: cssVarForToken(segment.color),
                    }}
                  />
                ))}
              </>
            )}
          </>
        )}
      </div>
      {/*
        A cor sozinha não identifica o cartão (daltonismo, cores parecidas entre
        cinco cartões): a legenda traz nome e valor em texto. Valor passa por
        `compactBRL`, que respeita "Ocultar valores".
      */}
      {spend.segments.length > 0 && (
        <div class="mt-2.5 flex items-end justify-between gap-3 shorter:mt-1.5">
          <ul
            aria-label="Despesa por cartão"
            data-testid="card-legend"
            class="flex min-w-0 flex-1 flex-wrap gap-x-3.5 gap-y-1.5"
          >
            {spend.segments.map((segment) => (
              <li
                key={segment.key}
                class="flex min-w-0 max-w-full items-center gap-1.5 text-xs text-fg/70"
              >
                <span
                  aria-hidden="true"
                  class="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: cssVarForToken(segment.color) }}
                />
                <span class="max-w-[7.5rem] truncate">{segment.name}</span>
                <span class="hf-num shrink-0 text-muted">{compactBRL(segment.minor)}</span>
              </li>
            ))}
          </ul>
          {onOpenInvoices !== undefined && (
            <button
              type="button"
              onClick={onOpenInvoices}
              class="hf-press -my-3.5 inline-flex min-h-11 shrink-0 items-center px-2 text-xs font-medium
                text-accent-300"
            >
              Faturas
            </button>
          )}
        </div>
      )}
      {comparison.previous !== null && comparison.expenseChangePercent !== null && (
        <ExpenseComparison
          percent={comparison.expenseChangePercent}
          previousMonth={comparison.previousMonth}
        />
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
      {saved !== 0 && (
        <p data-testid="month-saved" class="mt-2.5 text-xs text-muted shorter:mt-1.5">
          <SavedText minor={saved} />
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
    <p
      data-testid="month-comparison"
      class={`mt-2.5 flex items-center gap-1.5 text-xs shorter:mt-1.5 ${tone}`}
    >
      {percent !== 0 && <Icon name={percent > 0 ? "trend-up" : "trend-down"} size={14} />}
      <span>
        {percent === 0 ? (
          `Despesas iguais a ${name}, no mesmo dia`
        ) : (
          <>
            Despesas <span class="hf-num">{Math.abs(percent)}%</span>{" "}
            {percent > 0 ? "acima" : "abaixo"} de {name}, no mesmo dia
          </>
        )}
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
  banner,
}: HomePageProps) {
  // O que está nas reservas não é para gastar: contá-lo aqui de novo mostraria
  // o mesmo dinheiro em dois lugares (saldo e reserva) e o saldo pareceria maior
  // do que realmente se pode usar.
  const available = availableBalance(state, today);
  const savedThisMonth = savedInMonth(state, monthOf(today)) !== 0;
  // Estado de tela, não dado: não grava nem sincroniza. A lista do Início é de
  // todos os meses, então não há troca de mês que zere o recorte; sair da aba
  // desmonta a página e zera.
  const [filters, setFilters] = useState(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pendingCategory = uncategorized(items, state).length;
  const atRisk = budgetAlerts(budgetReport(items, state, monthOf(today)).rows);
  const filtering = hasFilters(filters);
  const shown = filtering ? filterTransactions(items, filters, state) : items;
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
        <p class="hf-label">Saldo total</p>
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
        <Money minor={available} size={44} fit testId="total-balance" />
      </p>

      {!filtering && (items.length > 0 || savedThisMonth) && (
        <MonthCard items={items} state={state} today={today} onOpenInvoices={onOpenInvoices} />
      )}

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
