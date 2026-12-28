import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { EmergencyMultiple, Reserve, ReserveKind } from "../../domain/model/reserve";
import { monthOf } from "../../domain/projections/periods";
import {
  emergencyOf,
  isDuplicateEmergency,
  listReserves,
  reserveBalance,
  savedInMonth,
} from "../../domain/reserves/balances";
import {
  emergencyTarget,
  essentialCost,
  findEssentialCategoryIds,
  hasClosedMonth,
} from "../../domain/reserves/essential";
import { formatMonths, monthsCovered } from "../../domain/reserves/goals";
import { Icon } from "../icons/icon";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { GrowFill } from "../ui/grow-fill";
import { brl, FitAmount, Money, signedBRL, wholeBRL } from "../ui/money";
import { PageHeader } from "../ui/page-header";
import { IconTile } from "../ui/tile";
import { EmptyState } from "./empty-state";
import { deadlineLabel, monthName, reserveLabel } from "./format";
import { goalAriaLabel, MeterGoal, MonthsMeter } from "./months-meter";

export interface ReservesPageProps {
  state: AppState;
  today: string;
  onOpen: (id: Ulid) => void;
  onNew: (kind: ReserveKind) => void;
  /** Atalhos do cartão da emergência: abrem os sheets sem passar pelo detalhe. */
  onDeposit: (id: Ulid) => void;
  onWithdraw: (id: Ulid) => void;
  onEdit: (id: Ulid) => void;
  /** Estado vazio: cria a emergência direto com o múltiplo escolhido (e o custo manual, se houver). */
  onCreateEmergency: (multiple: EmergencyMultiple, essentialOverrideMinor: number | null) => void;
  /** Conta comercial ativa: o estado vazio fala do negócio, não da casa. */
  business?: boolean;
  /** Dentro de Planejar, que já tem título e "Ocultar valores": sai só o cabeçalho próprio. */
  embedded?: boolean;
}

interface RowProps {
  state: AppState;
  reserve: Reserve;
  today: string;
  onOpen: (id: Ulid) => void;
}

interface EmergencyCardProps extends RowProps {
  onDeposit: (id: Ulid) => void;
  onWithdraw: (id: Ulid) => void;
  onEdit: (id: Ulid) => void;
}

function EmergencyCard({
  state,
  reserve,
  today,
  onOpen,
  onDeposit,
  onWithdraw,
  onEdit,
}: EmergencyCardProps) {
  const goal = emergencyTarget(state, reserve, today);
  const balance = reserveBalance(state, reserve.id);
  const covered = goal === null ? 0 : monthsCovered(balance, goal.costMinor);
  const multiple = reserve.multiple ?? 6;
  const reached = goal !== null && balance >= goal.targetMinor;

  return (
    <section
      aria-label="Reserva de emergência"
      class="flex flex-col gap-3.5 rounded-3xl bg-surface p-5 shadow-[var(--hf-card-ring)]"
    >
      <div class="flex min-h-11 items-center gap-1">
        <button
          type="button"
          onClick={() => onOpen(reserve.id)}
          class="hf-press -my-1 flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span
            aria-hidden="true"
            class="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2"
          >
            <Icon name="lifebuoy" size={16} />
          </span>
          <span class="min-w-0 flex-1 truncate text-base font-semibold">
            {reserveLabel(reserve, true)}
          </span>
          <Icon name="caret-right" size={18} class="shrink-0 text-muted" />
        </button>
        <button
          type="button"
          onClick={() => onEdit(reserve.id)}
          aria-label="Editar reserva de emergência"
          class="hf-press grid size-11 shrink-0 place-items-center rounded-full text-fg"
        >
          <Icon name="pencil-simple" size={20} />
        </button>
      </div>

      {goal === null ? (
        <>
          <Money minor={balance} size={32} />
          <span class="hf-num -mt-1.5 text-sm text-muted">Defina o custo essencial</span>
        </>
      ) : (
        <>
          {/*
            Quebra de linha em vez de estourar: com 262,5 meses o chip "Emergência coberta" passava
            37px do card e a tela ganhava rolagem horizontal em 360 (item 6 da rodada 2). O chip
            fica à direita (`ml-auto`), na mesma linha quando cabe e na de baixo quando não.
          */}
          <span class="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
            <span class="hf-num text-[40px] leading-none font-bold tracking-[-0.03em]">
              {formatMonths(covered)}
            </span>
            <span class="text-base font-semibold">meses</span>
            {reached ? (
              <span class="ml-auto inline-flex h-7 items-center gap-[5px] rounded-full bg-income/[0.16] px-2.5 text-xs font-semibold whitespace-nowrap text-income-fg">
                <Icon name="check" size={13} />
                Emergência coberta
              </span>
            ) : (
              <span class="hf-num ml-auto inline-flex h-7 items-center rounded-full bg-accent-900 px-2.5 text-xs font-semibold whitespace-nowrap text-accent-300">
                faltam {wholeBRL(goal.targetMinor - balance)}
              </span>
            )}
          </span>
          <span class="-mt-2 text-sm text-muted">
            do custo essencial da casa já estão guardados
          </span>
          <div
            role="img"
            aria-label={goalAriaLabel(formatMonths(covered), multiple)}
            class="relative pt-[22px]"
          >
            <MeterGoal multiple={multiple} />
            <MonthsMeter months={covered} height={14} />
            <span aria-hidden="true" class="hf-num mt-1.5 flex justify-between text-xs text-muted">
              <span>0</span>
              <span>8+</span>
            </span>
          </div>
          <span class="flex flex-col">
            <span class="flex min-h-11 items-center justify-between border-b border-divider text-sm">
              <span class="text-muted">Guardado</span>
              <span class="hf-num font-semibold">{brl(balance)}</span>
            </span>
            <span class="flex min-h-11 items-center justify-between border-b border-divider text-sm">
              <span class="text-muted">Custo essencial</span>
              <span class="hf-num font-semibold">
                {brl(goal.costMinor)}
                <span class="text-[13px] font-normal text-muted">/mês</span>
              </span>
            </span>
            <span class="flex min-h-11 items-center justify-between text-sm">
              <span class="text-muted">Meta de {multiple} meses</span>
              <span class="hf-num font-semibold">{brl(goal.targetMinor)}</span>
            </span>
          </span>
        </>
      )}

      <div class="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onDeposit(reserve.id)}
          class="hf-press inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-accent-900 text-sm font-semibold text-accent-300"
        >
          <Icon name="plus" size={16} />
          Guardar
        </button>
        <button
          type="button"
          disabled={balance <= 0}
          onClick={() => onWithdraw(reserve.id)}
          class="hf-press inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-surface-2 text-sm font-semibold text-fg disabled:pointer-events-none disabled:text-muted/60"
        >
          <Icon name="minus" size={16} />
          Retirar
        </button>
      </div>
    </section>
  );
}

function metaLine(state: AppState, r: Reserve, today: string, balance: number): string {
  if (isDuplicateEmergency(state, r)) {
    return "Reserva de emergência duplicada (criada em outro aparelho)";
  }
  if (r.targetMinor === null) return "Sem meta";
  if (balance >= r.targetMinor) return "Meta atingida";
  const parts = [`Faltam ${wholeBRL(r.targetMinor - balance)}`];
  if (r.deadline !== null) parts.push(`até ${deadlineLabel(r.deadline, today)}`);
  return parts.join(" · ");
}

/** Miolo do quadro da caixinha em 360 px: meia tela menos o `p-4` dos dois lados. */
const POT_PX = 122;

function PotCard({ state, reserve, today, onOpen }: RowProps) {
  const balance = reserveBalance(state, reserve.id);
  const target = reserve.targetMinor;
  const duplicate = isDuplicateEmergency(state, reserve);
  const reached = !duplicate && target !== null && balance >= target;
  const fraction = target === null || target <= 0 ? 0 : Math.min(1, Math.max(0, balance / target));
  const percent = Math.floor(fraction * 100);

  return (
    <li class="min-w-0">
      <button
        type="button"
        onClick={() => onOpen(reserve.id)}
        class="hf-press flex h-full w-full min-w-0 flex-col items-start gap-2.5 rounded-[20px] bg-surface p-4 text-left shadow-[var(--hf-card-ring)]"
      >
        <IconTile
          icon={reserve.icon}
          color={reserve.color}
          size={40}
          iconSize={18}
          shape="circle"
        />
        <span class="block w-full line-clamp-2 break-words text-sm font-semibold">
          {reserve.name}
        </span>
        <FitAmount
          minor={balance}
          size={18}
          widthPx={POT_PX}
          class="font-semibold tracking-[-0.01em]"
        />
        {target !== null && !duplicate ? (
          <span
            aria-hidden="true"
            class="block h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <GrowFill share={fraction} class={reached ? "bg-income" : "bg-accent"} />
          </span>
        ) : (
          <span
            aria-hidden="true"
            class="block h-1.5 w-full rounded-full border border-dashed border-divider"
          />
        )}
        {reached ? (
          <span class="inline-flex h-6 items-center gap-[5px] rounded-full bg-income/[0.16] px-2.5 text-xs font-semibold whitespace-nowrap text-income-fg">
            <Icon name="check" size={13} />
            Meta atingida
          </span>
        ) : (
          <span class="hf-num text-xs text-muted">
            {duplicate || target === null || target <= 0
              ? metaLine(state, reserve, today, balance)
              : `${percent}% de ${brl(target)}`}
          </span>
        )}
      </button>
    </li>
  );
}

/** Reservas, em Planejar (2a); sem nenhuma reserva viva, mostra o estado vazio (2f). */
export function ReservesPage({
  state,
  today,
  onOpen,
  onNew,
  onDeposit,
  onWithdraw,
  onEdit,
  onCreateEmergency,
  business = false,
  embedded = false,
}: ReservesPageProps) {
  const emergency = emergencyOf(state);
  // `listReserves` traz a emergência na frente; as caixinhas são o resto.
  const all = listReserves(state);
  const pots = all.filter((r) => r.id !== emergency?.id);
  const month = monthOf(today);
  const saved = savedInMonth(state, month);
  const isEmpty = emergency === null && pots.length === 0;

  const total = all.reduce((sum, r) => sum + reserveBalance(state, r.id), 0);
  const emergencyBalance = emergency === null ? 0 : reserveBalance(state, emergency.id);
  const potsTotal = total - emergencyBalance;
  // Custo 0 (histórico só fora das categorias essenciais) não serve de meta: cai no campo manual.
  const essentialIds = findEssentialCategoryIds(state);
  const cost = essentialCost(state, essentialIds, today);
  const usableCost = cost !== null && cost > 0 ? cost : null;

  return (
    <>
      {!embedded && <PageHeader title="Reservas" action={<PrivacyToggle />} />}

      {isEmpty ? (
        <EmptyState
          // Sem emergência não há categorias gravadas: vale o conjunto essencial padrão.
          costMinor={usableCost}
          onCreateEmergency={onCreateEmergency}
          onCreateGoal={() => onNew("goal")}
          business={business}
          hasClosedMonth={hasClosedMonth(state, today)}
          essentialNames={essentialIds.flatMap((id) => state.categories[id]?.name ?? [])}
        />
      ) : (
        <div class="mt-5 flex flex-col gap-4">
          <section
            aria-label="Guardado nas reservas"
            class="relative flex flex-col gap-4 overflow-hidden rounded-[24px] bg-highlight p-5 text-on-highlight"
          >
            <svg
              width="220"
              height="220"
              viewBox="0 0 100 100"
              aria-hidden="true"
              class="pointer-events-none absolute -top-[60px] -right-[60px] text-white opacity-[0.22]"
            >
              <path
                d="M50 0C54 34 66 46 100 50 66 54 54 66 50 100 46 66 34 54 0 50 34 46 46 34 50 0z"
                fill="currentColor"
              />
            </svg>
            <div class="relative">
              <h2 class="text-sm font-medium text-on-highlight-muted">Guardado nas reservas</h2>
              <p class="mt-1.5">
                <Money
                  minor={total}
                  size={38}
                  testId="reserves-total"
                  unitClass="text-on-highlight-muted"
                />
              </p>
              {saved !== 0 && (
                <p class="mt-2">
                  <span class="inline-flex h-7 items-center gap-[5px] rounded-full bg-white/45 px-2.5 text-xs font-semibold whitespace-nowrap">
                    <Icon name={saved > 0 ? "arrow-up-right" : "arrow-down-right"} size={13} />
                    <span class="hf-num">
                      {signedBRL(saved, "always")} em {monthName(month)}
                    </span>
                  </span>
                </p>
              )}
            </div>
            <div class="relative grid grid-cols-2 gap-2.5">
              <div class="min-w-0 rounded-2xl bg-white/34 px-3.5 py-3">
                <h3 class="min-w-0 truncate text-[13px] font-normal text-on-highlight-muted">
                  Emergência
                </h3>
                <FitAmount
                  minor={emergencyBalance}
                  size={18}
                  testId="reserves-emergency-total"
                  class="mt-1.5 font-semibold tracking-[-0.01em]"
                />
              </div>
              <div class="min-w-0 rounded-2xl bg-white/34 px-3.5 py-3">
                <h3 class="min-w-0 truncate text-[13px] font-normal text-on-highlight-muted">
                  {pots.length} {pots.length === 1 ? "caixinha" : "caixinhas"}
                </h3>
                <FitAmount
                  minor={potsTotal}
                  size={18}
                  testId="reserves-pots-total"
                  class="mt-1.5 font-semibold tracking-[-0.01em]"
                />
              </div>
            </div>
          </section>

          {emergency !== null && (
            <EmergencyCard
              state={state}
              reserve={emergency}
              today={today}
              onOpen={onOpen}
              onDeposit={onDeposit}
              onWithdraw={onWithdraw}
              onEdit={onEdit}
            />
          )}

          <div class="mt-2 flex items-baseline justify-between">
            <h2 class="hf-label">Caixinhas</h2>
            {pots.length > 0 && (
              <span class="hf-num text-[13px] text-muted">
                {pots.length} · {brl(potsTotal)}
              </span>
            )}
          </div>
          <ul class="grid grid-cols-2 gap-3">
            {pots.map((r) => (
              <PotCard key={r.id} state={state} reserve={r} today={today} onOpen={onOpen} />
            ))}
            <li class="col-span-2">
              <button
                type="button"
                onClick={() => onNew("goal")}
                class="hf-press flex min-h-14 w-full items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-divider text-[15px] font-semibold text-muted"
              >
                <Icon name="plus" size={18} />
                Nova caixinha
              </button>
            </li>
          </ul>
        </div>
      )}
    </>
  );
}
