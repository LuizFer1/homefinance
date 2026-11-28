import type { AppState } from "../../domain/model/app-state";
import { ASSET_KINDS, type Asset } from "../../domain/model/asset";
import type { Debt } from "../../domain/model/debt";
import { capitalByKind, debtTotal, listAssets, listDebts } from "../../domain/projections/business";
import { dayMonth } from "../../domain/projections/periods";
import { CardHeader } from "../dashboard/summary-card";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { SMALL } from "../ui/button";
import { brl, Money, wholeBRL } from "../ui/money";
import { PageHeader } from "../ui/page-header";
import { IconTile } from "../ui/tile";
import { assetKindMeta, isAssetKind } from "./kinds";

const CARD = "rounded-[24px] bg-surface p-5 shadow-[var(--hf-card-ring)]";

export interface BusinessPageProps {
  /** A visão da conta comercial (a sessão já filtra pela conta ativa). */
  state: AppState;
  today: string;
  onNewAsset: () => void;
  onEditAsset: (asset: Asset) => void;
  onNewDebt: () => void;
  onEditDebt: (debt: Debt) => void;
}

/** "24 out", com o ano só quando difere do corrente. */
export function shortDay(date: string, today: string): string {
  const base = dayMonth(date);
  return date.slice(0, 4) === today.slice(0, 4) ? base : `${base} ${date.slice(0, 4)}`;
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

/** "vence em 13 dias", só até 30: depois disso a data diz mais que a contagem. */
function dueChip(due: string, today: string): string | null {
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  if (days < 0 || days > 30) return null;
  if (days === 0) return "vence hoje";
  return days === 1 ? "vence amanhã" : `vence em ${days} dias`;
}

function AssetRow({
  asset,
  today,
  first,
  onEdit,
}: {
  asset: Asset;
  today: string;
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
        <IconTile icon={meta.icon} color={meta.color} size={40} iconSize={20} shape="circle" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[15px] font-medium">{asset.name}</span>
          <span class="block truncate text-[13px] text-muted">
            {meta.label} · {shortDay(asset.acquiredOn, today)}
          </span>
        </span>
        <span class="shrink-0 text-right">
          <span class="hf-num block text-[15px] font-semibold">{brl(asset.valueMinor)}</span>
          <span class="block text-xs text-muted">valor atual</span>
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
  const creditor = debt.creditor ?? null;
  // Parte já paga do valor original; o saldo pode passar do original numa linha vinda de
  // sync, então fica entre 0 e 100.
  const paid =
    debt.principalMinor > 0
      ? Math.max(0, Math.min(100, Math.round((1 - debt.balanceMinor / debt.principalMinor) * 100)))
      : 0;
  const soon = !settled && due !== null ? dueChip(due, today) : null;
  const detail =
    [
      creditor,
      settled ? "Quitada" : null,
      due === null || settled ? null : `${overdue ? "venceu" : "vence"} ${shortDay(due, today)}`,
    ]
      .filter((part) => part !== null)
      .join(" · ") || "Sem credor nem vencimento";
  return (
    <li class={first ? "" : "border-t border-divider"}>
      <button
        type="button"
        onClick={() => onEdit(debt)}
        class="hf-press flex w-full flex-col gap-2.5 py-3.5 text-left"
      >
        <span class="flex items-start gap-3">
          <IconTile
            icon="bank"
            color={settled ? "slate" : "rose"}
            size={40}
            iconSize={20}
            shape="circle"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[15px] font-medium">{debt.name}</span>
            <span class="block truncate text-[13px] text-muted">{detail}</span>
          </span>
          <span class="shrink-0 text-right">
            <span class="hf-num block text-[15px] font-semibold">{brl(debt.balanceMinor)}</span>
            <span class="hf-num block text-xs text-muted">de {wholeBRL(debt.principalMinor)}</span>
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
          <span class="truncate">{settled ? "100% pago" : `${paid}% pago`}</span>
          {soon !== null && (
            <span
              class="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-warning/10 px-2.5
                text-xs font-semibold text-warning-fg"
            >
              <Icon name="clock-counter-clockwise" size={13} />
              {soon}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/**
 * Aba Negócio (só na conta comercial): o que o negócio tem (bens) e o que deve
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
}: BusinessPageProps) {
  const assets = listAssets(state);
  const debts = listDebts(state);
  const capital = capitalByKind(assets);
  const owed = debtTotal(debts);

  // Um grupo por tipo conhecido, na ordem do cadastro, e um "Outros" no fim para o
  // tipo que só uma versão futura conhece: a linha nunca some da lista.
  const groups = [
    ...ASSET_KINDS.map((kind) => ({
      key: kind,
      title: assetKindMeta(kind).plural,
      items: assets.filter((a) => a.kind === kind),
    })),
    {
      key: "other",
      title: assetKindMeta(null).plural,
      items: assets.filter((a) => !isAssetKind(a.kind)),
    },
  ].filter((group) => group.items.length > 0);

  const summary: { label: string; minor: number }[] = [
    { label: "Investimentos", minor: capital.investmentMinor },
    { label: "Estoque", minor: capital.inventoryMinor },
    { label: "Equipamentos", minor: capital.equipmentMinor },
  ];

  return (
    <>
      <PageHeader title="Negócio" action={<PrivacyToggle />} />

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
            <h2 class="text-sm font-medium text-on-highlight-muted">Capital aplicado</h2>
            <p class="mt-1.5">
              <Money
                minor={capital.totalMinor}
                size={38}
                testId="business-capital-total"
                unitClass="text-on-highlight-muted"
              />
            </p>
            <p class="mt-1 text-[13px] text-on-highlight-muted">
              Soma do valor atual {assets.length === 1 ? "do bem" : `dos ${assets.length} bens`}
            </p>
          </div>
          <div class="relative mt-4 grid grid-cols-2 gap-2.5">
            <div class="rounded-2xl bg-white/34 px-3.5 py-3">
              <h2 class="text-[13px] font-normal text-on-highlight-muted">Dívidas totais</h2>
              <p
                data-testid="business-debt-total"
                class="hf-num mt-1.5 text-xl leading-[1.1] font-semibold"
              >
                {brl(owed)}
              </p>
            </div>
            <div class="rounded-2xl bg-white/34 px-3.5 py-3">
              <p class="text-[13px] text-on-highlight-muted">Livre de dívidas</p>
              <p
                data-testid="business-free"
                class="hf-num mt-1.5 text-xl leading-[1.1] font-semibold"
              >
                {brl(capital.totalMinor - owed)}
              </p>
            </div>
          </div>
          <dl class="relative mt-4 space-y-2 border-t border-on-highlight/15 pt-3 text-sm">
            {summary.map((row) => (
              <div key={row.label} class="flex items-baseline justify-between gap-3">
                <dt class="text-on-highlight-muted">{row.label}</dt>
                <dd class="hf-num font-medium">{brl(row.minor)}</dd>
              </div>
            ))}
          </dl>
          <p class="relative mt-3 text-xs leading-normal text-on-highlight-muted text-pretty">
            Bens e dívidas ficam à parte: não entram em receitas, despesas nem no resultado do mês.
          </p>
        </section>

        <section aria-label="Bens" class={CARD}>
          <CardHeader icon="shopping-bag" title="Bens">
            <AddButton label="Novo bem" onClick={onNewAsset} />
          </CardHeader>
          {assets.length === 0 ? (
            <Empty text="Nenhum bem ainda. Cadastre o dinheiro aplicado, o estoque e os equipamentos do negócio." />
          ) : (
            <div class="mt-2 space-y-3">
              {groups.map((group) => (
                <section key={group.key} aria-label={group.title}>
                  <div class="flex items-baseline justify-between gap-3 pt-1">
                    <h3 class="text-[13px] font-semibold text-muted">{group.title}</h3>
                    <span class="hf-num text-xs text-muted">
                      {brl(group.items.reduce((sum, a) => sum + a.valueMinor, 0))}
                    </span>
                  </div>
                  <ul>
                    {group.items.map((asset, index) => (
                      <AssetRow
                        key={asset.id}
                        asset={asset}
                        today={today}
                        first={index === 0}
                        onEdit={onEditAsset}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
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
