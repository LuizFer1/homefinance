import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Category } from "../../domain/model/category";
import { ALIVE, DELETED_AT } from "../../domain/model/row.fake";
import type { User } from "../../domain/model/user";
import { movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { ReserveDetail } from "./reserve-detail";

const EMERGENCY_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH1";
const NO_TARGET_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH2";
const MOR = "01J9F3K2M7QX8YB4TVWZ0DCEH3";
const ANA = "01J9F3K2M7QX8YB4TVWZ0DCEH4";
const LUIZ = "01J9F3K2M7QX8YB4TVWZ0DCEH5";
const EMPTY_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH6";

const MORADIA: Category = {
  ...ALIVE,
  id: MOR,
  name: "Moradia",
  icon: "house",
  color: "sky",
  kind: "expense",
};

const user = (id: string, name: string, color: User["color"]): User => ({
  ...ALIVE,
  id,
  name,
  color,
  avatar: null,
});

// Mar–Ago/2026 a R$ 3.950: custo essencial de R$ 3.950, meta de R$ 23.700.
const HISTORY = ["03", "04", "05", "06", "07", "08"].map((m) =>
  tx(`h${m}`, "expense", 395_000, `2026-${m}-05`, MOR),
);

const base = stateOf({
  transactions: HISTORY,
  reserves: [
    reserve(EMERGENCY_ID, {
      kind: "emergency",
      name: "Reserva de emergência",
      icon: "lifebuoy",
      color: "violet",
      multiple: 6,
      essentialCategoryIds: [MOR],
      recurring: { amountMinor: 50_000, day: 6, since: "2026-05" },
    }),
    reserve(NO_TARGET_ID, { name: "Presentes", icon: "gift", color: "rose" }),
    reserve(EMPTY_ID, { name: "Vazia", targetMinor: 100_000 }),
  ],
  // Saldo da emergência: R$ 15.420,00.
  movements: [
    movement("m1", EMERGENCY_ID, 1_056_000, "2026-05-10"),
    movement("m2", EMERGENCY_ID, 50_000, "2026-08-06", { userId: LUIZ }),
    movement("m3", EMERGENCY_ID, -64_000, "2026-08-18", {
      userId: ANA,
      description: "Conserto da geladeira",
      reason: "home",
    }),
    movement("m4", EMERGENCY_ID, 500_000, "2026-09-06", { userId: LUIZ, recurring: true }),
    movement("p1", NO_TARGET_ID, 8_000, "2026-09-01"),
  ],
});

const STATE = {
  ...base,
  categories: { [MOR]: MORADIA },
  users: { [ANA]: user(ANA, "Ana", "rose"), [LUIZ]: user(LUIZ, "Luiz", "sky") },
};

const noop = {
  onBack: vi.fn(),
  onEdit: vi.fn(),
  onDeposit: vi.fn(),
  onWithdraw: vi.fn(),
  onOpenMovement: vi.fn(),
};

describe("ReserveDetail", () => {
  afterEach(cleanup);

  it("emergência: meta, custo, ritmo e conclusão prevista", () => {
    render(<ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    expect(screen.getByRole("heading", { name: "Reserva de emergência" })).toBeDefined();
    expect(screen.getByText(/de R\$\s?23\.700,00 · 65% da meta/)).toBeDefined();
    expect(screen.getByText("Custo essencial")).toBeDefined();
    expect(screen.getByText(/R\$\s?3\.950\/mês/)).toBeDefined();
    expect(screen.getByText("Todo dia 6, do saldo do mês")).toBeDefined();
    expect(screen.getByText("fev 2028")).toBeDefined();
    expect(screen.getByText("Cobre 3,9 meses de 6")).toBeDefined();
  });

  it("rótulos do medidor: o valor atual fica sob o segmento parcial", () => {
    const { container } = render(
      <ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />,
    );
    const row = container.querySelector<HTMLElement>('.grid[aria-hidden="true"].mt-1\\.5');
    const labels = Array.from(row?.children ?? []).map((el) => el.textContent);
    expect(labels).toEqual(["1", "2", "3", "3,9", "5", "6", "7", "8+"]);
  });

  it("emergência sem custo calculável: sem medidor nem custo, mas mostra o depósito mensal", () => {
    const state = {
      ...STATE,
      transactions: {},
    };
    render(<ReserveDetail state={state} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    expect(screen.queryByText("Custo essencial")).toBeNull();
    expect(screen.queryByText(/meses de/)).toBeNull();
    expect(screen.getByText("Guardando todo mês")).toBeDefined();
  });

  it("emergência duplicada: desenhada como caixinha, com aviso e sem medidor", () => {
    const DUP = "01J9F3K2M7QX8YB4TVWZ0DCEH9";
    const state = {
      ...STATE,
      reserves: {
        ...STATE.reserves,
        [DUP]: reserve(DUP, {
          kind: "emergency",
          name: "Reserva de emergência",
          icon: "lifebuoy",
          color: "violet",
          multiple: 6,
          essentialCategoryIds: [MOR],
          recurring: { amountMinor: 50_000, day: 6, since: "2026-05" },
        }),
      },
    };
    render(<ReserveDetail state={state} reserveId={DUP} today="2026-09-20" {...noop} />);
    expect(
      screen.getByText("Reserva de emergência duplicada (criada em outro aparelho)"),
    ).toBeDefined();
    expect(screen.queryByText("Custo essencial")).toBeNull();
    expect(screen.queryByText(/meses de/)).toBeNull();
    expect(screen.queryByText(/da meta/)).toBeNull();
    // Linha simples de caixinha, não a lista de informações da emergência.
    expect(screen.getByText("Guardando todo mês")).toBeDefined();
    expect(screen.queryByText("Todo dia 6, do saldo do mês")).toBeNull();
  });

  it("emergência vencedora não mostra o aviso de duplicada", () => {
    render(<ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    expect(screen.queryByText(/duplicada/)).toBeNull();
  });

  it("mesmo dia: o id maior vem primeiro", () => {
    const state = stateOf({
      reserves: [reserve(NO_TARGET_ID, { name: "Presentes" })],
      movements: [
        movement("a1", NO_TARGET_ID, 1_000, "2026-09-01", { description: "Primeiro" }),
        movement("b2", NO_TARGET_ID, 2_000, "2026-09-01", { description: "Segundo" }),
      ],
    });
    render(<ReserveDetail state={state} reserveId={NO_TARGET_ID} today="2026-09-20" {...noop} />);
    const names = screen.getAllByTestId("movement-row").map((r) => r.textContent ?? "");
    expect(names[0]).toContain("Segundo");
    expect(names[1]).toContain("Primeiro");
  });

  it("nome padrão: 'Guardou' e o motivo da retirada", () => {
    const state = stateOf({
      reserves: [reserve(NO_TARGET_ID, { name: "Presentes" })],
      movements: [
        movement("a1", NO_TARGET_ID, 1_000, "2026-09-01"),
        movement("a2", NO_TARGET_ID, -500, "2026-09-02", { reason: "car" }),
        movement("a3", NO_TARGET_ID, -100, "2026-09-03", { reason: "alien" as never }),
      ],
    });
    render(<ReserveDetail state={state} reserveId={NO_TARGET_ID} today="2026-09-20" {...noop} />);
    const rows = screen.getAllByTestId("movement-row").map((r) => r.textContent ?? "");
    expect(rows[0]).toContain("Outro");
    expect(rows[1]).toContain("Carro");
    expect(rows[2]).toContain("Guardou");
  });

  it("Ver todos vira Ver menos e recolhe", () => {
    render(<ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver todos" }));
    const less = screen.getByRole("button", { name: "Ver menos" });
    expect(less.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(less);
    expect(screen.getAllByTestId("movement-row")).toHaveLength(3);
  });

  it("custo informado à mão diz de onde veio", () => {
    const state = {
      ...STATE,
      reserves: {
        ...STATE.reserves,
        [EMERGENCY_ID]: {
          ...(STATE.reserves[EMERGENCY_ID] as (typeof STATE.reserves)[string]),
          essentialOverrideMinor: 400_000,
        },
      },
    };
    render(<ReserveDetail state={state} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    expect(screen.getByText("Valor informado por você")).toBeDefined();
    expect(screen.getByText(/R\$\s?4\.000\/mês/)).toBeDefined();
  });

  it("lista 3 movimentos e 'Ver todos' expande; retirada sem a cor de entrada", () => {
    render(<ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    expect(screen.getAllByTestId("movement-row")).toHaveLength(3);
    expect(screen.getByText("18 ago")).toBeDefined();
    expect(screen.getByText(/Automático · todo dia/)).toBeDefined();
    expect(screen.getByText(/Conserto da geladeira/)).toBeDefined();
    expect(screen.getByText(/−R\$\s?640,00/).className).toContain("text-fg");
    fireEvent.click(screen.getByRole("button", { name: "Ver todos" }));
    expect(screen.getAllByTestId("movement-row")).toHaveLength(4);
  });

  it("a sublinha começa pelo autor e o mês de outro ano leva o ano", () => {
    render(<ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2027-01-10" {...noop} />);
    expect(screen.getByText(/^Ana · Conserto da geladeira$/)).toBeDefined();
    expect(screen.getByText(/^(Ana|Luiz) · Automático · todo dia/)).toBeDefined();
    expect(screen.getByText("Agosto 2026")).toBeDefined();
  });

  it("sem 'Ver todos' com até 3 movimentos", () => {
    render(<ReserveDetail state={STATE} reserveId={NO_TARGET_ID} today="2026-09-20" {...noop} />);
    expect(screen.queryByRole("button", { name: "Ver todos" })).toBeNull();
  });

  it("caixinha sem meta: sem medidor de meses nem custo essencial", () => {
    render(<ReserveDetail state={STATE} reserveId={NO_TARGET_ID} today="2026-09-20" {...noop} />);
    expect(screen.queryByText("Custo essencial")).toBeNull();
    expect(screen.queryByText(/da meta/)).toBeNull();
    expect(screen.queryByText("meses")).toBeNull();
  });

  it("caixinha com meta e prazo", () => {
    const state = {
      ...STATE,
      reserves: {
        ...STATE.reserves,
        [NO_TARGET_ID]: {
          ...(STATE.reserves[NO_TARGET_ID] as (typeof STATE.reserves)[string]),
          targetMinor: 40_000,
          deadline: "2027-07",
        },
      },
    };
    render(<ReserveDetail state={state} reserveId={NO_TARGET_ID} today="2026-09-20" {...noop} />);
    expect(screen.getByText(/de R\$\s?400,00 · 20% da meta/)).toBeDefined();
    expect(screen.getByText("Prazo · jul 2027")).toBeDefined();
  });

  it("plano mensal da caixinha: valor e dia numa linha, e Alterar abre o formulário na Meta", () => {
    const state = {
      ...STATE,
      reserves: {
        ...STATE.reserves,
        [NO_TARGET_ID]: {
          ...(STATE.reserves[NO_TARGET_ID] as (typeof STATE.reserves)[string]),
          recurring: { amountMinor: 83_400, day: 9, since: "2026-09" },
        },
      },
    };
    const onEdit = vi.fn();
    render(
      <ReserveDetail
        state={state}
        reserveId={NO_TARGET_ID}
        today="2026-09-20"
        {...noop}
        onEdit={onEdit}
      />,
    );
    // Uma linha só, sem o "no dia" que deixava o "9" órfão.
    expect(screen.getByText(/^R\$\s?834,00 · todo dia 9$/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Alterar" }));
    expect(onEdit).toHaveBeenLastCalledWith("Meta");
    // O lápis continua abrindo no começo.
    fireEvent.click(screen.getByRole("button", { name: "Editar reserva" }));
    expect(onEdit).toHaveBeenLastCalledWith();
  });

  it("botões chamam os callbacks", () => {
    const cbs = {
      onDeposit: vi.fn(),
      onWithdraw: vi.fn(),
      onEdit: vi.fn(),
      onBack: vi.fn(),
      onOpenMovement: vi.fn(),
    };
    render(<ReserveDetail state={STATE} reserveId={EMERGENCY_ID} today="2026-09-20" {...cbs} />);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    fireEvent.click(screen.getByRole("button", { name: "Retirar" }));
    fireEvent.click(screen.getByRole("button", { name: "Editar reserva" }));
    fireEvent.click(screen.getByRole("button", { name: /Reservas/ }));
    fireEvent.click(
      screen.getAllByRole("button", { name: /^(Retirou|Guardou)/ })[0] as HTMLElement,
    );
    expect(cbs.onDeposit).toHaveBeenCalled();
    expect(cbs.onWithdraw).toHaveBeenCalled();
    expect(cbs.onEdit).toHaveBeenCalled();
    expect(cbs.onBack).toHaveBeenCalled();
    expect(cbs.onOpenMovement).toHaveBeenCalledWith(expect.objectContaining({ id: "m4" }));
  });

  it("Retirar fica desativado com saldo zero", () => {
    render(<ReserveDetail state={STATE} reserveId={EMPTY_ID} today="2026-09-20" {...noop} />);
    expect((screen.getByRole("button", { name: "Retirar" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("reserva inexistente ou apagada não renderiza nada", () => {
    const deleted = {
      ...STATE,
      reserves: {
        ...STATE.reserves,
        [NO_TARGET_ID]: {
          ...(STATE.reserves[NO_TARGET_ID] as (typeof STATE.reserves)[string]),
          deletedAt: DELETED_AT,
        },
      },
    };
    const a = render(
      <ReserveDetail state={deleted} reserveId={NO_TARGET_ID} today="2026-09-20" {...noop} />,
    );
    expect(a.container.innerHTML).toBe("");
    cleanup();
    const b = render(<ReserveDetail state={STATE} reserveId="NOPE" today="2026-09-20" {...noop} />);
    expect(b.container.innerHTML).toBe("");
  });

  describe("chip Virou despesa", () => {
    const withExpense = (alive: boolean) => {
      const expense = tx(
        "x1",
        "expense",
        64_000,
        "2026-08-18",
        MOR,
        alive ? {} : { deletedAt: DELETED_AT },
      );
      const s2 = stateOf({
        reserves: [reserve(EMERGENCY_ID, { kind: "emergency", multiple: 6 })],
        movements: [
          movement("m1", EMERGENCY_ID, 1_000_000, "2026-05-10"),
          movement("m3", EMERGENCY_ID, -64_000, "2026-08-18", { reason: "home", expenseId: "x1" }),
        ],
        transactions: [expense],
      });
      return { state: { ...s2, categories: { [MOR]: MORADIA } }, expense };
    };

    it("com lançamento vivo aparece e abre o lançamento", () => {
      const { state, expense } = withExpense(true);
      const onOpenExpense = vi.fn();
      render(
        <ReserveDetail
          state={state}
          reserveId={EMERGENCY_ID}
          today="2026-09-20"
          {...noop}
          onOpenExpense={onOpenExpense}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Virou despesa" }));
      expect(onOpenExpense).toHaveBeenCalledWith(expect.objectContaining({ id: expense.id }));
    });

    it("com lançamento apagado não aparece", () => {
      const { state } = withExpense(false);
      render(<ReserveDetail state={state} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
      expect(screen.queryByText("Virou despesa")).toBeNull();
    });
  });
});

describe("chip com valor grande", () => {
  afterEach(cleanup);
  it("chip e valor ficam na mesma linha, sem posicionamento absoluto no chip", () => {
    const expense = tx("x1", "expense", 12_345_678, "2026-08-18", MOR);
    const state = {
      ...stateOf({
        reserves: [reserve(EMERGENCY_ID, { kind: "emergency", multiple: 6 })],
        movements: [
          movement("m1", EMERGENCY_ID, 20_000_000, "2026-05-10"),
          movement("m3", EMERGENCY_ID, -12_345_678, "2026-08-18", {
            reason: "home",
            expenseId: "x1",
          }),
        ],
        transactions: [expense],
      }),
      categories: { [MOR]: MORADIA },
    };
    render(<ReserveDetail state={state} reserveId={EMERGENCY_ID} today="2026-09-20" {...noop} />);
    const chip = screen.getByRole("button", { name: "Virou despesa" });
    const row = chip.closest('[data-testid="movement-row"]') as HTMLElement;
    expect(chip.className).not.toMatch(/absolute/);
    expect(row.textContent).toMatch(/123\.456,78/);
    expect(chip.parentElement?.textContent).toContain("Retirou");
    expect(chip.closest("button:not([aria-label])")).toBe(chip);
    expect(row.querySelector("button button")).toBeNull();
  });
});
