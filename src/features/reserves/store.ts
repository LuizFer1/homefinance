import { buildRow } from "../../data/repository";
import { shiftMonth } from "../../domain/dates/calendar";
import type { Ulid } from "../../domain/ids/ulid";
import { isAlive } from "../../domain/model/base";
import { BOOKS, bookOf } from "../../domain/model/book";
import { stateForBook } from "../../domain/model/book-view";
import {
  EMERGENCY_COLOR,
  EMERGENCY_ICON,
  EMERGENCY_NAME,
  type EmergencyMultiple,
  isWithdrawReason,
  type RecurringDeposit,
  type Reserve,
  type ReserveDraft,
  type ReserveKind,
  type ReserveMovement,
  type ReserveMovementDraft,
  type WithdrawReason,
} from "../../domain/model/reserve";
import type { ColorToken, IconKey } from "../../domain/model/tokens";
import type { Transaction } from "../../domain/model/transaction";
import { MAX_MINOR } from "../../domain/money/mask";
import { monthOf } from "../../domain/projections/periods";
import { emergencyOf, reserveBalance } from "../../domain/reserves/balances";
import { depositSlots, hasDeposit, planDeposits } from "../../domain/reserves/deposits";
import { findEssentialCategoryIds } from "../../domain/reserves/essential";
import { describeError, ignoreHandled, type Session } from "../session/session";
import { dayOfDate } from "./format";

export interface ReserveInput {
  kind: ReserveKind;
  name: string;
  icon: IconKey;
  color: ColorToken;
  targetMinor: number | null;
  multiple: EmergencyMultiple | null;
  essentialOverrideMinor: number | null;
  deadline: string | null;
  /** Valor do depósito mensal ligado no formulário (vale a partir do mês seguinte), ou null. */
  recurringAmountMinor: number | null;
}

export interface MovementInput {
  /** Sempre positivo; o sinal vem da operação. */
  amountMinor: number;
  description: string | null;
  occurredOn: string;
  /**
   * Só na edição: a reserva para onde o movimento passa. Ausente mantém a atual;
   * depósito mensal (`recurring`) não troca de reserva.
   */
  reserveId?: Ulid;
  /**
   * Só retirada: "Lançar também como despesa". `null` desliga (e, na edição,
   * apaga o lançamento ligado); ausente deixa a ligação como está.
   */
  expense?: { categoryId: Ulid | null } | null;
}

/**
 * Reservas e seus movimentos. Guardar e retirar são linhas de
 * `reserveMovements`, nunca transações: guardar não é despesa.
 */
export interface ReservesStore {
  create: (input: ReserveInput, today: string) => Promise<Reserve>;
  edit: (id: Ulid, input: ReserveInput, today: string) => Promise<Reserve>;
  remove: (id: Ulid, today: string) => Promise<void>;
  /** `setRecurring`: true liga (o próprio depósito vira o do mês), false desliga, undefined não mexe. */
  deposit: (reserveId: Ulid, input: MovementInput, setRecurring?: boolean) => Promise<void>;
  withdraw: (
    reserveId: Ulid,
    input: MovementInput & { reason: WithdrawReason },
  ) => Promise<ReserveMovement>;
  editMovement: (
    id: Ulid,
    input: MovementInput & { reason: WithdrawReason | null },
  ) => Promise<ReserveMovement>;
  removeMovement: (id: Ulid) => Promise<ReserveMovement>;
  materializeDue: (today: string) => Promise<void>;
}

/**
 * Guarda para qualquer chamador, não só o sheet: centavo fracionário ou valor
 * acima do campo de dinheiro entraria no log, que é eterno. O teto é o mesmo
 * `MAX_MINOR` do campo, para os dois não discordarem do que é válido.
 */
function assertAmount(amountMinor: number): void {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > MAX_MINOR) {
    throw new Error("Valor inválido");
  }
}

/**
 * O tipo só garante o motivo para quem compila contra ele; a UI (ou uma
 * versão futura) pode mandar qualquer string, e o log é eterno.
 */
function assertReason(reason: string | null): void {
  if (!isWithdrawReason(reason)) {
    throw new Error("Escolha o motivo da retirada");
  }
}

/** Campos-objeto: `!==` do repositório sempre os veria como mudados. */
function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

const pick = (tx: Transaction) => ({
  amountMinor: tx.amountMinor,
  occurredOn: tx.occurredOn,
  categoryId: tx.categoryId,
});

/** Lançamento de despesa vivo ligado à retirada; apagado em outro lugar vale desligado. */
function linkedExpense(
  transactions: Record<string, Transaction>,
  movement: ReserveMovement,
): Transaction | null {
  const id = movement.expenseId;
  if (id === undefined || id === null) return null;
  const tx = transactions[id];
  return isAlive(tx) ? tx : null;
}

export function createReservesStore(session: Session): ReservesStore {
  /**
   * Toda falha preenche `session.error` e relança, como nas outras stores —
   * inclusive as de validação, que acontecem antes de qualquer escrita: quem
   * só observa o signal não pode perder o motivo.
   */
  async function guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (cause) {
      session.error.value = describeError(cause);
      throw cause;
    }
  }

  function aliveReserve(id: Ulid): Reserve {
    const r = session.state.value.reserves[id];
    if (!isAlive(r)) throw new Error("Reserva não existe");
    return r;
  }

  function draftOf(input: ReserveInput, today: string, current: Reserve | null): ReserveDraft {
    const name = input.name.trim();
    const emergency = input.kind === "emergency";
    if (!emergency && name === "") throw new Error("Dê um nome à reserva");
    for (const v of [input.targetMinor, input.essentialOverrideMinor, input.recurringAmountMinor]) {
      if (v !== null) assertAmount(v);
    }
    // O formulário liga o depósito a partir do mês seguinte: criar ou editar
    // a reserva não pode tirar dinheiro do mês sem um Guardar explícito.
    // Valor igual ao já gravado preserva `day`/`since`.
    let recurring: RecurringDeposit | null = null;
    if (input.recurringAmountMinor !== null) {
      recurring =
        current?.recurring?.amountMinor === input.recurringAmountMinor
          ? current.recurring
          : {
              amountMinor: input.recurringAmountMinor,
              day: dayOfDate(today),
              since: shiftMonth(monthOf(today), 1),
            };
    }
    return {
      kind: input.kind,
      name: emergency ? EMERGENCY_NAME : name,
      icon: emergency ? EMERGENCY_ICON : input.icon,
      color: emergency ? EMERGENCY_COLOR : input.color,
      targetMinor: emergency ? null : input.targetMinor,
      multiple: emergency ? (input.multiple ?? 6) : null,
      // Os ids são achados uma vez, na criação: depois disso renomear
      // "Moradia" não pode mudar a meta de ninguém.
      essentialCategoryIds: emergency
        ? (current?.essentialCategoryIds ?? findEssentialCategoryIds(session.state.value))
        : null,
      essentialOverrideMinor: emergency ? input.essentialOverrideMinor : null,
      deadline: emergency ? null : input.deadline,
      recurring,
    };
  }

  /**
   * Autor decidido aqui, nunca pelo formulário; nenhum update o reescreve. A
   * conta é a da reserva (o movimento é filho dela), e não a ativa: quem chama já
   * validou a reserva com `aliveReserve`, que só a enxerga na conta ativa.
   */
  function movementDraft(
    reserveId: Ulid,
    signed: number,
    input: Pick<MovementInput, "description" | "occurredOn">,
    reason: WithdrawReason | null,
    recurring = false,
  ): ReserveMovementDraft {
    return {
      reserveId,
      amountMinor: signed,
      occurredOn: input.occurredOn,
      userId: session.localUserId.value,
      book: bookOf(session.state.value.reserves[reserveId]),
      description: input.description?.trim() || null,
      reason,
      recurring,
    };
  }

  /** A conta é a da reserva e o autor, o do aparelho; sem forma de pagamento (saiu da reserva). */
  function expenseRow(
    clock: ReturnType<Session["clock"]>,
    reserveId: Ulid,
    input: Pick<MovementInput, "amountMinor" | "description" | "occurredOn">,
    categoryId: Ulid | null,
  ): Transaction {
    const reserve = session.state.value.reserves[reserveId];
    return buildRow<Transaction>(
      clock,
      {
        kind: "expense",
        description: input.description?.trim() || `Retirada de ${reserve?.name ?? "reserva"}`,
        amountMinor: input.amountMinor,
        currency: "BRL",
        categoryId,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: input.occurredOn,
        userId: session.localUserId.value,
        recurrenceId: null,
        occurrenceKey: null,
      },
      undefined,
      bookOf(reserve),
    );
  }

  async function materializeDue(today: string): Promise<void> {
    await guarded(async () => {
      // Uma conta por vez, incluindo a inativa: o saldo do mês que paga o depósito
      // é o da conta da reserva, e nunca soma receita da outra conta.
      //
      // O lugar do id é visto na tabela inteira: o v1 pode ser de um movimento da
      // outra conta, e o id reservado por uma conta vale para a outra no lote.
      const full = session.fullState.value;
      const slots = depositSlots(full.reserveMovements);
      const plans = BOOKS.flatMap((book) => {
        const view = stateForBook(full, book);
        return planDeposits(view, today, slots).map((plan) => ({ ...plan, book }));
      });
      if (plans.length === 0) return;
      const clock = session.clock();
      const userId = session.localUserId.value;
      // `insertMissing`, nunca `putRows`: o state pode estar velho, e um
      // depósito apagado noutra aba voltaria vivo com um `bulkPut`.
      await session.insertMissing(
        "reserveMovements",
        plans.map((p) =>
          buildRow<ReserveMovement>(
            clock,
            {
              reserveId: p.reserveId,
              amountMinor: p.amountMinor,
              occurredOn: p.occurredOn,
              userId,
              description: null,
              reason: null,
              recurring: true,
              // O mês do fato, gravado: a data é editável, e o id pode ser v2.
              period: monthOf(p.occurredOn),
            },
            p.id,
            // O depósito é filho da reserva: herda a conta dela.
            p.book,
          ),
        ),
      );
    });
  }

  return {
    create: (input, today) =>
      guarded(async () => {
        if (input.kind === "emergency" && emergencyOf(session.state.value) !== null) {
          throw new Error("Você já tem uma reserva de emergência");
        }
        const draft = draftOf(input, today, null);
        // Sem `materializeDue` aqui: a regra do formulário sempre começa no
        // mês seguinte, então não haveria o que depositar — e uma rejeição
        // depois da gravação convidaria a pessoa a criar a reserva de novo.
        return session.mutate("reserves", (repo) => repo.create(draft));
      }),

    edit: (id, input, today) =>
      guarded(async () => {
        const current = aliveReserve(id);
        // O tipo não muda na edição: caixinha virar emergência pularia a
        // checagem de "só uma", e o contrário perderia os ids essenciais.
        const draft = draftOf({ ...input, kind: current.kind }, today, current);
        // `recurring` e `essentialCategoryIds` vêm do state e o repositório
        // compara com `!==` a cópia lida do banco: iguais em valor, sairiam
        // "mudados" e um salvar sem mudança carimbaria um HLC novo. No LWW
        // por linha, esse carimbo vazio venceria uma edição real feita no
        // outro celular. Iguais em valor ficam fora do update.
        const changes: Partial<ReserveDraft> = { ...draft };
        if (sameValue(draft.recurring, current.recurring)) delete changes.recurring;
        if (sameValue(draft.essentialCategoryIds, current.essentialCategoryIds)) {
          delete changes.essentialCategoryIds;
        }
        const saved = await session.mutate("reserves", (repo) => repo.update(id, changes));
        // A edição já está gravada: falha da materialização não pode
        // rejeitá-la (a tela trataria como não salva). Ela já se reporta em
        // `session.error`, e a próxima abertura tenta de novo.
        await materializeDue(today).catch(ignoreHandled);
        return saved;
      }),

    remove: (id, today) =>
      guarded(async () => {
        const current = aliveReserve(id);
        // Saldo lido da memória: um Guardar concorrente noutra aba não entra
        // nas versões esperadas (a linha dele é nova). Janela aceita — o mesmo
        // vale para `withdraw`; a próxima abertura mostra o saldo real.
        const balance = reserveBalance(session.state.value, id);
        if (balance === 0) {
          await session.mutate("reserves", (repo) => repo.remove(id));
          return;
        }
        const clock = session.clock();
        const final = buildRow<ReserveMovement>(
          clock,
          movementDraft(
            id,
            -balance,
            { description: "Reserva excluída", occurredOn: today },
            // Saldo negativo só vem de dado anômalo (sync); aí a linha final é
            // entrada, e entrada não tem motivo.
            balance > 0 ? "other" : null,
          ),
        );
        const { hlc } = clock.stamp();
        const deleted: Reserve = { ...current, deletedAt: hlc, updatedAt: hlc, dirty: 1 };
        // Um lote: a retirada final e a exclusão entram juntas ou nada entra.
        // Separadas, uma falha no meio sumiria com o saldo sem devolvê-lo ao mês.
        await session.putRowsIfCurrent(
          { reserves: [deleted], reserveMovements: [final] },
          { reserves: { [id]: current.updatedAt }, reserveMovements: { [final.id]: null } },
        );
      }),

    deposit: (reserveId, input, setRecurring) =>
      guarded(async () => {
        assertAmount(input.amountMinor);
        const current = aliveReserve(reserveId);
        const month = monthOf(input.occurredOn);
        const turningOn = setRecurring === true && current.recurring === null;
        // Ligar a recorrência no Guardar: este depósito **é** o do mês (id
        // estável), senão a materialização guardaria de novo no mesmo dia. O
        // depósito do mês é achado pela chave, e o lugar do id visto na tabela
        // inteira: com o v1 de outro fato, este vai para v2 em vez de sumir.
        const full = session.fullState.value;
        const asMonthly = turningOn && !hasDeposit(full.reserveMovements, reserveId, month);
        const clock = session.clock();
        const draft = movementDraft(reserveId, input.amountMinor, input, null, asMonthly);
        const movement = buildRow<ReserveMovement>(
          clock,
          asMonthly ? { ...draft, period: month } : draft,
          asMonthly ? depositSlots(full.reserveMovements).pick(reserveId, month) : undefined,
        );
        let recurring = current.recurring;
        if (turningOn) {
          recurring = {
            amountMinor: input.amountMinor,
            day: dayOfDate(input.occurredOn),
            since: month,
          };
        }
        if (setRecurring === false) recurring = null;

        if (recurring === current.recurring) {
          await session.putRowsIfCurrent(
            { reserveMovements: [movement] },
            { reserveMovements: { [movement.id]: null } },
          );
          return;
        }
        // Reserva e depósito no mesmo lote, e só se a reserva ainda estiver
        // na versão lida: regravar a linha inteira a partir de um state velho
        // desfaria uma edição (ou ressuscitaria uma exclusão) feita noutra aba.
        const reserve: Reserve = { ...current, recurring, updatedAt: clock.stamp().hlc, dirty: 1 };
        await session.putRowsIfCurrent(
          { reserves: [reserve], reserveMovements: [movement] },
          {
            reserves: { [reserveId]: current.updatedAt },
            reserveMovements: { [movement.id]: null },
          },
        );
      }),

    withdraw: (reserveId, input) =>
      guarded(async () => {
        assertAmount(input.amountMinor);
        assertReason(input.reason);
        aliveReserve(reserveId);
        // Saldo da memória, sem versão esperada: ver a janela aceita em `remove`.
        // Só o saldo da reserva limita: o dinheiro volta para o mês, e o
        // mês nunca fica menor por causa de uma retirada.
        if (input.amountMinor > reserveBalance(session.state.value, reserveId)) {
          throw new Error("Maior que o saldo da reserva");
        }
        const draft = movementDraft(reserveId, -input.amountMinor, input, input.reason);
        if (input.expense == null) {
          return session.mutate("reserveMovements", (repo) => repo.create(draft));
        }
        // Movimento e despesa num lote só: ou entram os dois, ou nenhum.
        const clock = session.clock();
        const tx = expenseRow(clock, reserveId, input, input.expense.categoryId);
        const row = buildRow<ReserveMovement>(clock, { ...draft, expenseId: tx.id });
        await session.putRowsIfCurrent(
          { reserveMovements: [row], transactions: [tx] },
          { reserveMovements: { [row.id]: null }, transactions: { [tx.id]: null } },
        );
        return row;
      }),

    editMovement: (id, input) =>
      guarded(async () => {
        assertAmount(input.amountMinor);
        const current = session.state.value.reserveMovements[id];
        if (!isAlive(current)) throw new Error("Movimento não existe");
        // Movimentos de reserva apagada já foram zerados pela retirada final:
        // mexer num deles desequilibraria um saldo que ninguém mais vê.
        aliveReserve(current.reserveId);
        const targetId = input.reserveId ?? current.reserveId;
        const moving = targetId !== current.reserveId;
        // O depósito automático pertence à regra da reserva (`period`): levá-lo
        // para outra deixaria a regra de origem sem o depósito do mês e a
        // materialização o criaria de novo.
        if (moving && current.recurring) {
          throw new Error("O depósito automático não troca de reserva");
        }
        // A troca acontece dentro da conta: a reserva de outra conta não é vista
        // aqui (o state é o da conta ativa), então o `book` do movimento não muda.
        if (moving) aliveReserve(targetId);
        // O sinal é da operação original: editar não transforma retirada em
        // depósito. Autor e `recurring` ficam como estão.
        const out = current.amountMinor < 0;
        if (out) assertReason(input.reason);
        const signed = out ? -input.amountMinor : input.amountMinor;
        const state = session.state.value;
        const message = out ? "Maior que o saldo da reserva" : "A reserva ficaria negativa";
        if (moving) {
          // Origem perde o movimento e destino o ganha: as duas têm de ficar >= 0.
          if (reserveBalance(state, current.reserveId) - current.amountMinor < 0) {
            throw new Error("A reserva ficaria negativa");
          }
          if (reserveBalance(state, targetId) + signed < 0) throw new Error(message);
        } else if (reserveBalance(state, targetId) - current.amountMinor + signed < 0) {
          throw new Error(message);
        }
        const fields = {
          reserveId: targetId,
          amountMinor: signed,
          description: input.description?.trim() || null,
          occurredOn: input.occurredOn,
          reason: out ? input.reason : null,
        };
        const linked = linkedExpense(state.transactions, current);
        // Ligação para uma linha que ainda não chegou pelo sync (ausente, e não apagada):
        // nem criar outra despesa nem zerar a ligação; só a retirada é editada.
        const pending =
          current.expenseId != null && state.transactions[current.expenseId] === undefined;
        if (pending) return session.mutate("reserveMovements", (repo) => repo.update(id, fields));
        // Ausente mantém a ligação; só a retirada vira despesa.
        const wanted =
          input.expense === undefined
            ? linked === null
              ? null
              : { categoryId: linked.categoryId }
            : input.expense;
        if (wanted !== null && !out) throw new Error("Só retirada vira despesa");
        if (wanted === null && current.expenseId == null) {
          return session.mutate("reserveMovements", (repo) => repo.update(id, fields));
        }

        // Lote único com as versões lidas: outro aparelho que mexeu no lançamento
        // ou na retirada vira `StaleRowsError`, e nada é gravado.
        const clock = session.clock();
        const { hlc } = clock.stamp();
        const expected: Record<string, string | null> = {};
        const txRows: Transaction[] = [];
        let expenseId: Ulid | null = current.expenseId ?? null;
        if (wanted === null) {
          expenseId = null;
          // Desligar é ação explícita: apaga o lançamento ligado (exclusão lógica).
          if (linked !== null) {
            txRows.push({ ...linked, deletedAt: hlc, updatedAt: hlc, dirty: 1 });
            expected[linked.id] = linked.updatedAt;
          }
        } else if (linked !== null) {
          const changes = {
            amountMinor: input.amountMinor,
            occurredOn: input.occurredOn,
            categoryId: wanted.categoryId,
          };
          if (!sameValue(changes, pick(linked))) {
            txRows.push({ ...linked, ...changes, updatedAt: hlc, dirty: 1 });
            expected[linked.id] = linked.updatedAt;
          }
        } else {
          const tx = expenseRow(clock, targetId, input, wanted.categoryId);
          txRows.push(tx);
          expected[tx.id] = null;
          expenseId = tx.id;
        }
        const movementChanged =
          !sameValue(fields, {
            reserveId: current.reserveId,
            amountMinor: current.amountMinor,
            description: current.description,
            occurredOn: current.occurredOn,
            reason: current.reason,
          }) || (current.expenseId ?? null) !== expenseId;
        if (!movementChanged && txRows.length === 0) return current;
        const saved: ReserveMovement = movementChanged
          ? { ...current, ...fields, expenseId, updatedAt: hlc, dirty: 1 }
          : current;
        await session.putRowsIfCurrent(
          {
            ...(movementChanged ? { reserveMovements: [saved] } : {}),
            ...(txRows.length > 0 ? { transactions: txRows } : {}),
          },
          {
            reserveMovements: { [id]: current.updatedAt },
            ...(txRows.length > 0 ? { transactions: expected } : {}),
          },
        );
        return saved;
      }),

    removeMovement: (id) =>
      guarded(async () => {
        const current = session.state.value.reserveMovements[id];
        if (current === undefined) throw new Error("Movimento não existe");
        // Apagar de novo não é erro: o toque duplo na lixeira não vira aviso.
        if (!isAlive(current)) return current;
        // Mesmo motivo de `editMovement`: reserva apagada fica congelada.
        aliveReserve(current.reserveId);
        // Apagar um depósito já gasto por retiradas deixaria a reserva devendo.
        if (reserveBalance(session.state.value, current.reserveId) - current.amountMinor < 0) {
          throw new Error("A reserva ficaria negativa");
        }
        return session.mutate("reserveMovements", (repo) => repo.remove(id));
      }),

    materializeDue,
  };
}
