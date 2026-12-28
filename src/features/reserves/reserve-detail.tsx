import { useState } from "preact/hooks";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import { isAlive } from "../../domain/model/base";
import type { Reserve, ReserveMovement } from "../../domain/model/reserve";
import { reasonLabel } from "../../domain/model/reserve";
import type { Transaction } from "../../domain/model/transaction";
import { monthOf } from "../../domain/projections/periods";
import { findUser, resolveAuthorColor } from "../../domain/projections/selectors";
import {
  actsAsEmergency,
  isDuplicateEmergency,
  reserveBalance,
} from "../../domain/reserves/balances";
import { emergencyTarget } from "../../domain/reserves/essential";
import { formatMonths, monthsCovered, projectedCompletion } from "../../domain/reserves/goals";
import { Icon } from "../icons/icon";
import { MiniAvatar } from "../profile/avatar-view";
import { Button } from "../ui/button";
import { GrowFill } from "../ui/grow-fill";
import { brl, compactBRL, Money, signedBRL, wholeBRL } from "../ui/money";
import { IconTile } from "../ui/tile";
import { BackLink } from "./back-link";
import { nextDepositLabel } from "./deposit-sheet";
import { dayOfDate, deadlineLabel, monthName, movementDateLabel } from "./format";
import { MonthsMeter } from "./months-meter";
import type { ReserveFormStep } from "./reserve-form";

export interface ReserveDetailProps {
  state: AppState;
  reserveId: Ulid;
  today: string;
  onBack: () => void;
  /** Sem etapa abre o formulário no começo; "Meta" é o atalho do plano mensal. */
  onEdit: (step?: ReserveFormStep) => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onOpenMovement: (movement: ReserveMovement) => void;
  /** Abre o lançamento de despesa que a retirada gerou. */
  onOpenExpense?: (expense: Transaction) => void;
}

/** Quantos movimentos aparecem antes de "Ver todos". */
const COLLAPSED_COUNT = 3;

/** "Novembro"; em ano diferente do de `today`, com o ano ("Setembro 2025"). */
function monthTitle(month: string, today: string): string {
  const name = monthName(month);
  const title = `${name.charAt(0).toLocaleUpperCase("pt-BR")}${name.slice(1)}`;
  return month.slice(0, 4) === today.slice(0, 4) ? title : `${title} ${month.slice(0, 4)}`;
}

/** Mais novo primeiro; no mesmo dia o id desempata, senão a ordem mudaria entre aparelhos. */
function movementsOf(state: AppState, reserveId: Ulid): ReserveMovement[] {
  return Object.values(state.reserveMovements)
    .filter((m) => isAlive(m) && m.reserveId === reserveId)
    .sort((a, b) => {
      if (a.occurredOn !== b.occurredOn) return a.occurredOn < b.occurredOn ? 1 : -1;
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    });
}

/**
 * Sublinha do movimento: "Autor · descrição", ou "Autor · Automático · todo dia N" no
 * depósito mensal. Sem descrição, a retirada mostra o motivo; sem autor, só o texto.
 */
function movementSub(m: ReserveMovement, authorName: string | null): string {
  let detail = "";
  if (m.description !== null && m.description !== "") detail = m.description;
  else if (m.recurring) detail = `Automático · todo dia ${dayOfDate(m.occurredOn)}`;
  else if (m.amountMinor < 0) detail = reasonLabel(m.reason);
  return [authorName, detail].filter((part) => part !== null && part !== "").join(" · ");
}

/**
 * A posição atual (ex.: 3,9) fica sob o segmento parcialmente cheio, que é o
 * (inteiro + 1)-ésimo: em 3,9 o quarto segmento está a 90% e leva o "3,9" no
 * lugar do "4". Cada rótulo é uma célula da mesma grade do medidor, para ficar
 * alinhado ao segmento; "meses" fecha a última. Decorativo: o `sr-only` ao lado
 * diz a cobertura por extenso.
 */
function MeterLabels({ months, multiple }: { months: number; multiple: number }) {
  const slot = Math.min(8, Math.floor(months) + 1);
  return (
    <>
      <span class="sr-only">
        Cobre {formatMonths(months)} meses de {multiple}
      </span>
      <div
        aria-hidden="true"
        class="mt-1.5 grid grid-cols-8 gap-[3px] text-xs whitespace-nowrap text-muted"
      >
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
          const label = n === slot ? formatMonths(months) : String(n);
          return (
            <span key={n} class={`hf-num ${n === slot ? "font-bold text-fg" : ""}`}>
              {n === 8 ? `${label}+` : label}
            </span>
          );
        })}
      </div>
    </>
  );
}

interface InfoRowProps {
  /** Só a primeira linha não leva régua em cima. */
  first: boolean;
  icon: string;
  title: string;
  sub?: string;
  value?: string;
}

function InfoRow({ first, icon, title, sub, value }: InfoRowProps) {
  return (
    <li class="relative flex items-start gap-3 py-3.5">
      {!first && <span aria-hidden="true" class="hf-rule absolute top-0 right-0 left-11" />}
      <IconTile icon={icon} color={null} size={32} iconSize={17} shape="circle" />
      <span class="min-w-0 flex-1">
        <span class="block text-sm">{title}</span>
        {sub !== undefined && (
          <span class="mt-0.5 block text-[13px] leading-[1.45] text-muted text-pretty">{sub}</span>
        )}
      </span>
      {value !== undefined && <span class="hf-num flex-none text-sm font-semibold">{value}</span>}
    </li>
  );
}

interface MovementRowProps {
  state: AppState;
  movement: ReserveMovement;
  first: boolean;
  onOpen: (movement: ReserveMovement) => void;
  onOpenExpense?: ((expense: Transaction) => void) | undefined;
}

function MovementRow({ state, movement, first, onOpen, onOpenExpense }: MovementRowProps) {
  const expenseRef = movement.expenseId ?? null;
  const expense = expenseRef === null ? undefined : state.transactions[expenseRef];
  const became = isAlive(expense) ? expense : null;
  const out = movement.amountMinor < 0;
  const author = findUser(state, movement.userId);
  const date = movementDateLabel(movement.occurredOn);

  return (
    <li class="relative">
      {!first && <span aria-hidden="true" class="hf-rule absolute top-0 right-0 left-12" />}
      {/*
        A linha é um div com o botão esticado por baixo (absolute inset-0): o chip
        "Virou despesa" é outro botão e não pode morar dentro dele. O clique do botão
        abre o movimento; o chip fica acima dele (z-10) e abre o lançamento.
      */}
      <div
        data-testid="movement-row"
        class="hf-press relative flex min-h-[60px] w-full items-center gap-3 py-3 text-left"
      >
        <button
          type="button"
          aria-label={`${out ? "Retirou" : "Guardou"} ${signedBRL(movement.amountMinor, "always")}, ${date}${movement.description ? `, ${movement.description}` : ""}`}
          onClick={() => onOpen(movement)}
          class="absolute inset-0"
        />
        <span
          aria-hidden="true"
          class={`grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 ${
            out ? "text-fg" : "text-income-fg"
          }`}
        >
          <Icon name={out ? "arrow-up-right" : "arrow-down-left"} size={18} />
        </span>
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="shrink-0 text-[15px] font-medium">{out ? "Retirou" : "Guardou"}</span>
            {became !== null && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenExpense?.(became);
                }}
                class="hf-press relative z-10 inline-flex h-[22px] shrink-0 items-center rounded-full bg-transparent px-2.5 text-xs font-semibold text-muted shadow-[inset_0_0_0_1px_var(--color-divider)]"
              >
                Virou despesa
              </button>
            )}
          </span>
          <span class="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
            {author !== null && (
              <MiniAvatar name={author.name} color={resolveAuthorColor(state, movement.userId)} />
            )}
            <span class="truncate">{movementSub(movement, author?.name ?? null)}</span>
          </span>
        </span>
        <span class="shrink-0 text-right">
          <span
            class={`hf-num block text-[15px] font-semibold ${out ? "text-fg" : "text-income-fg"}`}
          >
            {signedBRL(movement.amountMinor, "always")}
          </span>
          <span class="hf-num block text-xs text-muted">{date}</span>
        </span>
      </div>
    </li>
  );
}

/** 2b: detalhe da emergência e da caixinha (a caixinha não tem medidor nem custo essencial). */
export function ReserveDetail({
  state,
  reserveId,
  today,
  onBack,
  onEdit,
  onDeposit,
  onWithdraw,
  onOpenMovement,
  onOpenExpense,
}: ReserveDetailProps) {
  const [expanded, setExpanded] = useState(false);
  const reserve: Reserve | undefined = state.reserves[reserveId];
  // Reserva apagada em outro aparelho: quem navega é o App, aqui só não desenhamos.
  if (!isAlive(reserve)) return null;

  // A duplicada (criada offline noutro aparelho) é desenhada como caixinha: duas
  // metas da casa confundiriam, e é só uma questão de excluir uma delas.
  const isEmergency = actsAsEmergency(state, reserve);
  const duplicate = isDuplicateEmergency(state, reserve);
  const balance = reserveBalance(state, reserve.id);
  const goal = isEmergency ? emergencyTarget(state, reserve, today) : null;
  const targetMinor = isEmergency ? (goal?.targetMinor ?? null) : reserve.targetMinor;
  const covered = goal === null ? 0 : monthsCovered(balance, goal.costMinor);
  const percent =
    targetMinor === null || targetMinor <= 0 ? null : Math.floor((balance / targetMinor) * 100);
  const completion =
    goal === null
      ? null
      : projectedCompletion(
          goal.targetMinor,
          balance,
          reserve.recurring?.amountMinor ?? null,
          today,
        );

  // Sem custo calculável (emergência nova, sem histórico) não há medidor nem custo, mas o
  // depósito mensal já configurado continua sendo informação válida.
  const infoRows: Omit<InfoRowProps, "first">[] = [];
  if (goal !== null) {
    infoRows.push({
      icon: "scales",
      title: "Custo essencial",
      value: `${wholeBRL(goal.costMinor)}/mês`,
      sub:
        reserve.essentialOverrideMinor !== null
          ? "Valor informado por você"
          : "Média de moradia, mercado, transporte, contas e saúde nos últimos 6 meses",
    });
  }
  if (isEmergency && reserve.recurring !== null) {
    infoRows.push({
      icon: "repeat",
      title: "Guardando todo mês",
      value: compactBRL(reserve.recurring.amountMinor),
      sub: `Todo dia ${reserve.recurring.day}, do saldo do mês`,
    });
  }
  if (completion !== null) {
    infoRows.push({
      icon: "flag-checkered",
      title: "Nesse ritmo, completa em",
      value: deadlineLabel(completion, "0000-01-01"),
    });
  }

  const all = movementsOf(state, reserve.id);
  const shown = expanded ? all : all.slice(0, COLLAPSED_COUNT);
  // `shown` já vem do mais novo para o mais antigo: agrupar em ordem de chegada basta.
  const groups: { month: string; items: ReserveMovement[] }[] = [];
  for (const m of shown) {
    const month = monthOf(m.occurredOn);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(m);
    else groups.push({ month, items: [m] });
  }

  const potCompletion =
    isEmergency || targetMinor === null
      ? null
      : projectedCompletion(targetMinor, balance, reserve.recurring?.amountMinor ?? null, today);
  const remaining = targetMinor !== null && targetMinor > balance ? targetMinor - balance : null;
  const barPercent =
    targetMinor === null || targetMinor <= 0
      ? null
      : Math.min(100, Math.max(0, Math.round((balance / targetMinor) * 100)));

  return (
    <>
      <div class="-ml-2 flex items-center gap-1">
        <BackLink onClick={onBack} />
        <div class="min-w-0 flex-1">
          <h1 class="break-words text-xl font-bold tracking-[-0.01em]">{reserve.name}</h1>
          <p class="mt-0.5 text-[13px] text-muted">{isEmergency ? "Emergência" : "Caixinha"}</p>
        </div>
        <button
          type="button"
          onClick={() => onEdit()}
          aria-label="Editar reserva"
          class="hf-press grid size-11 shrink-0 place-items-center rounded-full text-fg"
        >
          <Icon name="pencil-simple" size={20} />
        </button>
      </div>

      <section class="mt-3 flex flex-col items-center gap-2 py-2 text-center">
        {isEmergency ? (
          <span
            aria-hidden="true"
            class="grid size-16 place-items-center rounded-full bg-surface-2"
          >
            <Icon name="lifebuoy" size={28} />
          </span>
        ) : (
          <IconTile
            icon={reserve.icon}
            color={reserve.color}
            size={64}
            iconSize={28}
            shape="circle"
          />
        )}
        <Money minor={balance} size={38} testId="reserve-balance" />
        {targetMinor !== null && percent !== null && (
          <p class="hf-num text-sm text-muted">
            de {signedBRL(targetMinor)} · {percent}% da meta
          </p>
        )}
        {barPercent !== null && !isEmergency && (
          <div
            role="img"
            aria-label={`${barPercent}% da meta`}
            class="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <GrowFill
              share={barPercent / 100}
              class={barPercent >= 100 ? "bg-income" : "bg-accent"}
            />
          </div>
        )}
        {remaining !== null && !isEmergency && (
          <p class="hf-num text-[13px] text-muted text-balance">
            Faltam {brl(remaining)}.
            {potCompletion !== null && (
              <>
                {" No ritmo atual, chega lá em "}
                <b class="font-bold text-fg">{deadlineLabel(potCompletion, "0000-01-01")}</b>.
              </>
            )}
          </p>
        )}
        {duplicate && (
          <p class="text-[13px] text-warning-fg">
            Reserva de emergência duplicada (criada em outro aparelho)
          </p>
        )}
        {!isEmergency && reserve.deadline !== null && (
          <p class="text-[13px] text-muted">Prazo · {deadlineLabel(reserve.deadline, today)}</p>
        )}
      </section>

      {goal !== null && (
        <div class="mt-4">
          <MonthsMeter months={covered} height={14} />
          <MeterLabels months={covered} multiple={reserve.multiple ?? 6} />
        </div>
      )}

      <div class="mt-4 grid grid-cols-2 gap-2.5">
        <Button icon="plus" iconSide="left" onClick={onDeposit}>
          Guardar
        </Button>
        <Button
          variant="secondary"
          icon="minus"
          iconSide="left"
          disabled={balance <= 0}
          onClick={onWithdraw}
        >
          Retirar
        </Button>
      </div>

      {!isEmergency && reserve.recurring !== null && (
        <section class="mt-4 rounded-[20px] bg-surface p-4 shadow-[var(--hf-card-ring)]">
          <div class="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              class="grid size-10 shrink-0 place-items-center rounded-full bg-accent-900 text-accent"
            >
              <Icon name="repeat" size={18} />
            </span>
            <div class="min-w-0 flex-1">
              <div class="text-[13px] text-muted">Guardando todo mês</div>
              {/* Valor e dia numa linha só: sem o botão ao lado, sobra largura para ela não quebrar. */}
              <div class="hf-num text-base font-semibold">
                {brl(reserve.recurring.amountMinor)} · todo dia {reserve.recurring.day}
              </div>
              <div class="text-[13px] text-muted">
                Próxima: {nextDepositLabel(state, reserve, today)}
              </div>
            </div>
          </div>
          {/* Abre o formulário já na Meta: é lá que o valor e o dia do plano moram. */}
          <Button variant="small" class="mt-3" onClick={() => onEdit("Meta")}>
            Alterar
          </Button>
        </section>
      )}

      {isEmergency && infoRows.length > 0 && (
        <ul class="mt-4 rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]">
          {infoRows.map((row, index) => (
            <InfoRow key={row.title} first={index === 0} {...row} />
          ))}
        </ul>
      )}

      <div class="mt-6 mb-2 flex items-baseline justify-between">
        <h2 class="text-lg font-bold">Movimentos</h2>
        {all.length > COLLAPSED_COUNT && (
          // O botão fica no lugar e só troca o rótulo: o foco não se perde ao expandir.
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            class="hf-press -my-2 min-h-11 px-2 -mr-2 text-[13px] font-semibold text-accent-300"
          >
            {expanded ? "Ver menos" : "Ver todos"}
          </button>
        )}
      </div>
      <div class="flex flex-col gap-4">
        {groups.map((group) => (
          <section key={group.month} class="flex flex-col gap-1.5">
            <h3 class="px-1 text-[13px] font-semibold text-muted">
              {monthTitle(group.month, today)}
            </h3>
            <ul class="rounded-[20px] bg-surface px-4 shadow-[var(--hf-card-ring)]">
              {group.items.map((m, index) => (
                <MovementRow
                  key={m.id}
                  state={state}
                  movement={m}
                  first={index === 0}
                  onOpen={onOpenMovement}
                  onOpenExpense={onOpenExpense}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
