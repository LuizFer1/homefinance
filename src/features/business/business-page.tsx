import type { AppState } from "../../domain/model/app-state";
import type { Asset } from "../../domain/model/asset";
import type { Debt } from "../../domain/model/debt";
import {
  capitalByKind,
  debtTotal,
  freeOfDebt,
  listAssets,
  listDebts,
} from "../../domain/projections/business";
import { dayMonth, daysBetween, monthLabelShort } from "../../domain/projections/periods";
import { BookSwitchButton } from "../books/book-switch";
import { CardHeader } from "../dashboard/summary-card";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { SMALL } from "../ui/button";
import { brl, Money, wholeBRL } from "../ui/money";
import { PageHeader } from "../ui/page-header";
import { assetKindMeta, isAssetKind } from "./kinds";
import { RowTile } from "./row-tile";

const CARD = "rounded-[24px] bg-surface p-5 shadow-[var(--hf-card-ring)]";

export interface BusinessPageProps {
  /** A visão da conta comercial (a sessão já filtra pela conta ativa). */
  state: AppState;
  today: string;
  onNewAsset: () => void;
  onEditAsset: (asset: Asset) => void;
  onNewDebt: () => void;
  onEditDebt: (debt: Debt) => void;
  /** Troca para a conta pessoal: o chip de conta sob o título. */
  onSwitchBook: () => void;
  businessName: string | null;
  businessIcon?: string | null;
  /** Volta para o Resumo, de onde a tela é aberta. Sem ela, o cabeçalho é o de aba. */
  onBack?: () => void;
}

/** "24 out", com o ano só quando difere do corrente. */
export function shortDay(date: string, today: string): string {
  const base = dayMonth(date);
  return date.slice(0, 4) === today.slice(0, 4) ? base : `${base} ${date.slice(0, 4)}`;
}

/** "mar 2025": do bem importa o mês da compra, o dia não ajuda a reconhecê-lo. */
function monthYear(date: string): string {
  return `${monthLabelShort(date.slice(0, 7))} ${date.slice(0, 4)}`;
}

/**
 * Parte já paga do valor original, entre 0 e 100: uma linha vinda de sync pode ter
 * saldo acima do original (ou negativo) e a barra não pode sair do trilho.
 */
export function paidPercent(principalMinor: number, balanceMinor: number): number {
  if (principalMinor <= 0) return 0;
  const percent = Math.round((1 - balanceMinor / principalMinor) * 100);
  return Math.max(0, Math.min(100, percent));
}

export interface DueChip {
  text: string;
  tone: "warning" | "danger";
}

/**
 * Chip de vencimento: "vence em N dias" só nos próximos 30 (depois disso a data diz
 * mais que a contagem) e "venceu 1 out" em vermelho para o que já passou.
 */
export function dueChip(due: string, today: string): DueChip | null {
  const days = daysBetween(today, due);
  if (days < 0) return { text: `venceu ${shortDay(due, today)}`, tone: "danger" };
  if (days > 30) return null;
  if (days === 0) return { text: "vence hoje", tone: "warning" };
  return { text: days === 1 ? "vence amanhã" : `vence em ${days} dias`, tone: "warning" };
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} class={SMALL}>
      <Icon name="plus" size={16} />
      {label}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <p class="py-3 text-sm text-muted text-pretty">{text}</p>;
}

function AssetRow({
  asset,
  first,
  onEdit,
}: {
  asset: Asset;
  first: boolean;
  onEdit: (asset: Asset) => void;
}) {
  const meta = assetKindMeta(asset.kind);
  return (
    <li class={first ? "" : "border-t border-divider"}>
      <button
        type="button"
        onClick={() => onEdit(asset)}
        class="hf-press flex min-h-16 w-full items-center gap-3 text-left"
      >
        <RowTile icon={meta.icon} />
        <span class="min-w-0 flex-1">
          <span class="line-clamp-2 text-[15px] font-medium [overflow-wrap:anywhere]">
            {asset.name}
          </span>
          <span class="block truncate text-[13px] text-muted">
            {meta.label} · {monthYear(asset.acquiredOn)}
          </span>
          {/* O valor desce para baixo do nome: ao lado dele, o nome perdia a largura para o número. */}
          <span class="mt-0.5 flex items-baseline gap-1.5">
            <span class="hf-num text-[15px] font-semibold whitespace-nowrap">
              {brl(asset.valueMinor)}
            </span>
            <span class="text-xs text-muted">valor atual</span>
          </span>
        </span>
      </button>
    </li>
  );
}

function DebtRow({
  debt,
  today,
  first,
  onEdit,
}: {
  debt: Debt;
  today: string;
  first: boolean;
  onEdit: (debt: Debt) => void;
}) {
  const settled = debt.balanceMinor === 0;
  const due = debt.dueOn ?? null;
  const overdue = !settled && due !== null && due < today;
  const paid = paidPercent(debt.principalMinor, debt.balanceMinor);
  const chip = !settled && due !== null ? dueChip(due, today) : null;
  const footer = [
    `${paid}% pago`,
    due === null || settled || chip !== null
      ? null
      : `${overdue ? "venceu" : "vence"} ${shortDay(due, today)}`,
  ]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <li class={first ? "" : "border-t border-divider"}>
      <button
        type="button"
        onClick={() => onEdit(debt)}
        class="hf-press flex w-full flex-col gap-2.5 py-3.5 text-left"
      >
        <span class="flex items-start gap-3">
          <RowTile icon="bank" />
          <span class="min-w-0 flex-1">
            <span class="line-clamp-2 text-[15px] font-medium [overflow-wrap:anywhere]">
              {debt.name}
            </span>
            <span class="block truncate text-[13px] text-muted">
              {settled ? "Quitada" : (debt.creditor ?? "Sem credor")}
            </span>
            <span class="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
              <span class="hf-num text-[15px] font-semibold whitespace-nowrap">
                {brl(debt.balanceMinor)}
              </span>
              <span class="hf-num text-xs whitespace-nowrap text-muted">
                de {wholeBRL(debt.principalMinor)}
              </span>
            </span>
          </span>
        </span>
        <span
          role="img"
          aria-label={`${paid}% pago`}
          class="block h-1.5 overflow-hidden rounded-full bg-surface-2"
        >
          <span class="block h-full rounded-full bg-income" style={{ width: `${paid}%` }} />
        </span>
        <span class="flex items-center justify-between gap-2 text-[13px] text-muted">
          <span class="truncate">{footer}</span>
          {chip !== null && (
            <span
              class={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${
                chip.tone === "danger"
                  ? "bg-danger/10 text-danger-fg"
                  : "bg-warning/10 text-warning-fg"
              }`}
            >
              <Icon name="clock-counter-clockwise" size={13} />
              {chip.text}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/**
 * Tela Negócio (só na conta comercial): o que o negócio tem (bens) e o que deve
 * (dívidas). Nada daqui é receita nem despesa: são os mesmos números que o bloco
 * "Negócio" do Resumo e o painel do hub mostram, lidos de `domain/projections/business`.
 */
export function BusinessPage({
  state,
  today,
  onNewAsset,
  onEditAsset,
  onNewDebt,
  onEditDebt,
  onSwitchBook,
  businessName,
  businessIcon,
  onBack,
}: BusinessPageProps) {
  const assets = listAssets(state);
  const debts = listDebts(state);
  const capital = capitalByKind(assets);
  const owed = debtTotal(debts);
  const free = freeOfDebt(assets, debts);
  // Tile de metade da largura: com 6 ou 7 dígitos o valor de 20px vazaria, então encolhe.
  const biggest = Math.max(Math.abs(owed), Math.abs(free));
  const tileSize = biggest >= 100_000_000 ? 14 : biggest >= 10_000_000 ? 17 : 20;
  // Só os tipos conhecidos somam no capital; o que uma versão futura grava aparece na
  // lista como "Bem", mas não entra na contagem da soma.
  const known = assets.filter((a) => isAssetKind(a.kind)).length;

  return (
    <>
      <PageHeader title="Negócio" onBack={onBack} action={<PrivacyToggle />} />
      <div class="mt-3 flex">
        <BookSwitchButton
          book="business"
          businessName={businessName}
          icon={businessIcon}
          onSwitch={onSwitchBook}
        />
      </div>

      <div class="mt-5 flex flex-col gap-4">
        <section
          aria-label="Resumo do negócio"
          class="relative overflow-hidden rounded-[24px] bg-highlight p-5 text-on-highlight"
        >
          <svg
            width="220"
            height="220"
            viewBox="0 0 100 100"
            aria-hidden="true"
            class="pointer-events-none absolute -top-[60px] -right-[60px] opacity-[0.22]"
          >
            <path
              d="M50 0C54 34 66 46 100 50 66 54 54 66 50 100 46 66 34 54 0 50 34 46 46 34 50 0z"
              fill="#fff"
            />
          </svg>
          <div class="relative">
            <h2 class="text-sm font-medium text-on-highlight-muted">O que o negócio tem</h2>
            <p class="mt-1.5">
              <Money
                minor={capital.totalMinor}
                size={38}
                testId="business-capital-total"
                unitClass="text-on-highlight-muted"
              />
            </p>
            {known > 0 && (
              <p class="mt-1 text-[13px] text-on-highlight-muted">
                Soma do valor atual {known === 1 ? "do bem" : `dos ${known} bens`}
              </p>
            )}
          </div>
          <div class="relative mt-4 grid grid-cols-2 gap-2.5">
            <div class="min-w-0 rounded-2xl bg-white/34 px-3.5 py-3">
              <h2 class="text-[13px] font-normal text-on-highlight-muted">O que deve</h2>
              <p class="mt-1.5">
                <Money
                  minor={owed}
                  size={tileSize}
                  testId="business-debt-total"
                  unitClass="text-on-highlight-muted"
                />
              </p>
            </div>
            <div class="min-w-0 rounded-2xl bg-white/34 px-3.5 py-3">
              <h2 class="text-[13px] font-normal text-on-highlight-muted">Sobra (tem − deve)</h2>
              <p class={`mt-1.5 ${free < 0 ? "text-on-highlight-negative" : ""}`}>
                <Money
                  minor={free}
                  size={tileSize}
                  testId="business-free-of-debt"
                  unitClass="text-on-highlight-muted"
                />
              </p>
              {free < 0 && (
                <p class="mt-1 text-[12px] text-on-highlight-negative">
                  As dívidas passam do capital
                </p>
              )}
            </div>
          </div>
        </section>

        <section aria-label="Bens" class={CARD}>
          <CardHeader icon="shopping-bag" title="Bens">
            <AddButton label="Novo bem" onClick={onNewAsset} />
          </CardHeader>
          {assets.length === 0 ? (
            <Empty text="Nenhum bem ainda. Cadastre o dinheiro aplicado, o estoque e os equipamentos do negócio." />
          ) : (
            <ul class="mt-1">
              {assets.map((asset, index) => (
                <AssetRow key={asset.id} asset={asset} first={index === 0} onEdit={onEditAsset} />
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Dívidas" class={CARD}>
          <CardHeader icon="bank" title="Dívidas">
            <AddButton label="Nova dívida" onClick={onNewDebt} />
          </CardHeader>
          {debts.length === 0 ? (
            <Empty text="Nenhuma dívida cadastrada. Financiamentos e empréstimos do negócio entram aqui, com o saldo que ainda falta pagar." />
          ) : (
            <ul class="mt-1">
              {debts.map((debt, index) => (
                <DebtRow
                  key={debt.id}
                  debt={debt}
                  today={today}
                  first={index === 0}
                  onEdit={onEditDebt}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
