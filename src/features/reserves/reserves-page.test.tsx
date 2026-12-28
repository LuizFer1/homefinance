import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Category } from "../../domain/model/category";
import { ALIVE } from "../../domain/model/row.fake";
import { movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { ReservesPage } from "./reserves-page";

const EMERGENCY_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH1";
const GOAL_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH2";
const MOR = "01J9F3K2M7QX8YB4TVWZ0DCEH3";

const MORADIA: Category = {
  ...ALIVE,
  id: MOR,
  name: "Moradia",
  icon: "house",
  color: "sky",
  kind: "expense",
};

// Mar–Ago/2026 a R$ 3.950 cada: média de 6 meses cheios, custo essencial de R$ 3.950.
const HISTORY = ["03", "04", "05", "06", "07", "08"].map((m) =>
  tx(`h${m}`, "expense", 395_000, `2026-${m}-05`, MOR),
);

const withCategory = (state: ReturnType<typeof stateOf>) => ({
  ...state,
  categories: { [MOR]: MORADIA },
});

// Emergência: 10.000 + 4.420 + 1.000 (set) = R$ 15.420. Caixinha: R$ 4.200.
const STATE = withCategory(
  stateOf({
    transactions: HISTORY,
    reserves: [
      reserve(EMERGENCY_ID, {
        kind: "emergency",
        name: "Reserva de emergência",
        icon: "lifebuoy",
        color: "violet",
        multiple: 6,
        essentialCategoryIds: [MOR],
      }),
      reserve(GOAL_ID, {
        name: "Viagem de julho",
        icon: "airplane-tilt",
        color: "sky",
        targetMinor: 600_000,
        deadline: "2027-07",
      }),
    ],
    movements: [
      movement("m1", EMERGENCY_ID, 1_000_000, "2026-05-10"),
      movement("m2", EMERGENCY_ID, 442_000, "2026-08-10"),
      movement("m3", EMERGENCY_ID, 100_000, "2026-09-05"),
      movement("m4", GOAL_ID, 420_000, "2026-08-12"),
    ],
  }),
);

const ONLY_TRANSACTIONS = withCategory(stateOf({ transactions: HISTORY }));

const noop = {
  onOpen: vi.fn(),
  onNew: vi.fn(),
  onDeposit: vi.fn(),
  onWithdraw: vi.fn(),
  onEdit: vi.fn(),
  onCreateEmergency: vi.fn(),
};

describe("ReservesPage", () => {
  afterEach(cleanup);

  it("mostra total separado, emergência com meses e caixinhas", () => {
    render(<ReservesPage state={STATE} today="2026-09-20" {...noop} />);
    expect(screen.getByRole("heading", { name: "Reservas" })).toBeDefined();
    expect(screen.getByTestId("reserves-total").textContent).toContain("19.620");
    expect(screen.getByText(/\+R\$\s?1\.000,00 em setembro/)).toBeDefined();
    expect(screen.getByText("3,9")).toBeDefined();
    expect(screen.getByText(/faltam R\$\s?8\.280/)).toBeDefined();
    expect(screen.getByText("Viagem de julho")).toBeDefined();
    expect(screen.getByText(/^70% de R\$\s?6\.000,00$/)).toBeDefined();
  });

  it("quadros de total separado mostram o valor inteiro, sem truncate", () => {
    // Caixinha de R$ 4.200 + R$ 16.800 = R$ 21.000,00: cortava em "R$ 21.0…" em 360 px.
    const grande = {
      ...STATE,
      reserveMovements: {
        ...STATE.reserveMovements,
        m5: movement("m5", GOAL_ID, 1_680_000, "2026-08-20"),
      },
    };
    render(<ReservesPage state={grande} today="2026-09-20" {...noop} />);

    const pots = screen.getByTestId("reserves-pots-total");
    expect((pots.textContent ?? "").replace(/ /gu, " ")).toBe("R$ 21.000,00");
    expect(pots.className).not.toContain("truncate");
    expect(pots.className).toContain("whitespace-nowrap");
    expect(screen.getByTestId("reserves-emergency-total").className).not.toContain("truncate");
  });

  it("caixinha com R$ 1.000.000,00 encolhe o valor em vez de passar da borda do quadro", () => {
    const grande = {
      ...STATE,
      reserveMovements: {
        ...STATE.reserveMovements,
        m5: movement("m5", GOAL_ID, 99_580_000, "2026-08-20"),
      },
    };
    render(<ReservesPage state={grande} today="2026-09-20" {...noop} />);

    const card = screen.getByText("Viagem de julho");
    expect(card.className).not.toContain("truncate");
    const value = card.nextElementSibling as HTMLElement;
    expect((value.textContent ?? "").replace(/\u00a0/gu, " ")).toBe("R$ 1.000.000,00");
    expect(Number.parseFloat(value.style.fontSize)).toBeLessThan(18);
  });

  it("o cartão da emergência com o nome padrão mostra 'Emergência', sem mudar o nome gravado", () => {
    render(<ReservesPage state={STATE} today="2026-09-20" {...noop} />);
    const open = screen.getByRole("button", { name: /^Emergência/ });
    expect(open.textContent).toBe("Emergência");
    expect(STATE.reserves[EMERGENCY_ID]?.name).toBe("Reserva de emergência");
  });

  it("tocar na emergência abre o detalhe; Nova caixinha abre o formulário de caixinha", () => {
    const onOpen = vi.fn();
    const onNew = vi.fn();
    render(
      <ReservesPage state={STATE} today="2026-09-20" {...noop} onOpen={onOpen} onNew={onNew} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Emergência/ }));
    expect(onOpen).toHaveBeenCalledWith(EMERGENCY_ID);
    fireEvent.click(screen.getByRole("button", { name: "Nova caixinha" }));
    expect(onNew).toHaveBeenCalledWith("goal");
  });

  it("o cartão da emergência tem Guardar, Retirar e lápis que abrem os sheets", () => {
    const onDeposit = vi.fn();
    const onWithdraw = vi.fn();
    const onEdit = vi.fn();
    render(
      <ReservesPage
        state={STATE}
        today="2026-09-20"
        {...noop}
        onDeposit={onDeposit}
        onWithdraw={onWithdraw}
        onEdit={onEdit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onDeposit).toHaveBeenCalledWith(EMERGENCY_ID);
    fireEvent.click(screen.getByRole("button", { name: "Retirar" }));
    expect(onWithdraw).toHaveBeenCalledWith(EMERGENCY_ID);
    fireEvent.click(screen.getByRole("button", { name: "Editar reserva de emergência" }));
    expect(onEdit).toHaveBeenCalledWith(EMERGENCY_ID);
    expect(screen.getByRole("img", { name: "3,9 meses guardados, meta: 6 meses" })).toBeDefined();
  });

  it("emergência duplicada vira caixinha com aviso", () => {
    const state = {
      ...STATE,
      reserves: {
        ...STATE.reserves,
        Z: reserve("01J9F3K2M7QX8YB4TVWZ0DCEZZ", { kind: "emergency", multiple: 6 }),
      },
    };
    render(<ReservesPage state={state} today="2026-09-20" {...noop} />);
    expect(
      screen.getByText("Reserva de emergência duplicada (criada em outro aparelho)"),
    ).toBeDefined();
  });

  it("vazio: sugere a meta pelos lançamentos e cria a emergência com o múltiplo", () => {
    const onCreateEmergency = vi.fn();
    render(
      <ReservesPage
        state={ONLY_TRANSACTIONS}
        today="2026-09-20"
        {...noop}
        onCreateEmergency={onCreateEmergency}
      />,
    );
    expect(screen.getByText("Comece pela reserva de emergência")).toBeDefined();
    expect(screen.getByTestId("suggested-target").textContent).toContain("23.700");
    fireEvent.click(screen.getByRole("radio", { name: "12 meses" }));
    expect(screen.getByTestId("suggested-target").textContent).toContain("47.400");
    fireEvent.click(screen.getByRole("button", { name: "Criar reserva de emergência" }));
    expect(onCreateEmergency).toHaveBeenCalledWith(12, null);
  });

  it("vazio: criar só uma caixinha chama onNew('goal')", () => {
    const onNew = vi.fn();
    render(<ReservesPage state={ONLY_TRANSACTIONS} today="2026-09-20" {...noop} onNew={onNew} />);
    fireEvent.click(screen.getByRole("button", { name: "Criar só uma caixinha" }));
    expect(onNew).toHaveBeenCalledWith("goal");
  });

  it("vazio sem histórico: pede o custo à mão", () => {
    const onCreateEmergency = vi.fn();
    render(
      <ReservesPage
        state={stateOf({})}
        today="2026-09-20"
        {...noop}
        onCreateEmergency={onCreateEmergency}
      />,
    );
    const create = screen.getByRole("button", { name: "Criar reserva de emergência" });
    expect((create as HTMLButtonElement).disabled).toBe(true);
    fireEvent.input(screen.getByLabelText("Quanto você gasta com o essencial por mês?"), {
      target: { value: "300000" },
    });
    fireEvent.click(create);
    expect(onCreateEmergency).toHaveBeenCalledWith(6, 300_000);
  });
});

describe("ReservesPage — vazio explica o custo essencial (RSV-9)", () => {
  afterEach(cleanup);

  const LIST = "Moradia, Alimentação, Transporte, Contas e Saúde";

  it("a régua tem título", () => {
    render(<ReservesPage state={stateOf({})} today="2026-09-20" {...noop} />);
    expect(screen.getByText("Meses de gasto essencial guardados")).toBeDefined();
  });

  it("com custo pelos lançamentos, diz de quais categorias e que só entram meses fechados", () => {
    render(<ReservesPage state={ONLY_TRANSACTIONS} today="2026-09-20" {...noop} />);
    expect(
      screen.getByText(
        `Calculamos pelo que você gastou em ${LIST} nos meses já fechados; o mês atual fica de fora.`,
      ),
    ).toBeDefined();
  });

  it("só lançamentos do mês atual: explica que ainda não há mês fechado, não importa quantos", () => {
    const state = stateOf({
      transactions: Array.from({ length: 31 }, (_, i) =>
        tx(`c${i}`, "expense", 10_000, "2026-09-05", MOR),
      ),
    });
    render(<ReservesPage state={withCategory(state)} today="2026-09-20" {...noop} />);
    expect(
      screen.getByText(/ainda não há um mês fechado com gastos em .*, então digite o valor/),
    ).toBeDefined();
    expect(screen.getByLabelText("Quanto você gasta com o essencial por mês?")).toBeDefined();
  });

  it("mês fechado sem gasto essencial: o motivo é outro", () => {
    const state = stateOf({
      transactions: [tx("x1", "expense", 50_000, "2026-05-05", "OUTRA")],
    });
    render(<ReservesPage state={state} today="2026-09-20" {...noop} />);
    expect(
      screen.getByText(`Não há gastos em ${LIST} nos meses já fechados, então digite o valor.`),
    ).toBeDefined();
    expect(screen.queryByText(/ainda não há um mês fechado/)).toBeNull();
  });

  it("conta comercial: texto e pergunta do negócio, sem a lista da casa", () => {
    render(<ReservesPage state={stateOf({})} today="2026-09-20" {...noop} business />);
    expect(screen.getByText(/segura o negócio num imprevisto/)).toBeDefined();
    expect(screen.queryByText(/um mês sem renda/)).toBeNull();
    expect(screen.getByLabelText("Quanto o negócio gasta por mês para funcionar?")).toBeDefined();
    expect(
      screen.getByText(/O negócio ainda não tem uma categoria de gasto essencial/),
    ).toBeDefined();
    expect(screen.queryByText(new RegExp(LIST))).toBeNull();
    expect(screen.queryByText(/da casa/)).toBeNull();
  });

  describe("conta comercial com a categoria Contas", () => {
    const CONTAS_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH4";
    const CONTAS: Category = {
      ...ALIVE,
      id: CONTAS_ID,
      name: "Contas",
      icon: "receipt",
      color: "sky",
      kind: "expense",
    };
    const withContas = (state: ReturnType<typeof stateOf>) => ({
      ...state,
      categories: { [CONTAS_ID]: CONTAS },
    });

    it("com mês fechado e gasto em Contas, lista só o que o negócio tem", () => {
      const state = withContas(
        stateOf({ transactions: [tx("c1", "expense", 80_000, "2026-08-05", CONTAS_ID)] }),
      );
      render(<ReservesPage state={state} today="2026-09-20" {...noop} business />);
      expect(
        screen.getByText(
          "Calculamos pelo que o negócio gastou em Contas nos meses já fechados; o mês atual fica de fora.",
        ),
      ).toBeDefined();
      expect(screen.queryByText(/Moradia|Saúde|Alimentação/)).toBeNull();
    });

    it("sem mês fechado, o motivo é esse e não que a categoria não vale", () => {
      const state = withContas(
        stateOf({ transactions: [tx("c1", "expense", 80_000, "2026-09-05", CONTAS_ID)] }),
      );
      render(<ReservesPage state={state} today="2026-09-20" {...noop} business />);
      expect(
        screen.getByText(
          /Só meses fechados entram na conta, e ainda não há um mês fechado com gastos em Contas/,
        ),
      ).toBeDefined();
      expect(screen.queryByText(/não valem para o negócio/)).toBeNull();
    });

    it("mês fechado sem gasto em Contas: diz que não há gasto nelas", () => {
      const state = withContas(
        stateOf({ transactions: [tx("x1", "expense", 50_000, "2026-05-05", "OUTRA")] }),
      );
      render(<ReservesPage state={state} today="2026-09-20" {...noop} business />);
      expect(
        screen.getByText(/Não há gastos do negócio em Contas nos meses já fechados/),
      ).toBeDefined();
    });
  });
});

describe("ReservesPage — bordas", () => {
  afterEach(cleanup);

  it("histórico sem gasto essencial cai no campo manual", () => {
    const onCreateEmergency = vi.fn();
    const state = stateOf({
      transactions: [tx("x1", "expense", 50_000, "2026-05-05", "OUTRA")],
    });
    render(
      <ReservesPage
        state={state}
        today="2026-09-20"
        {...noop}
        onCreateEmergency={onCreateEmergency}
      />,
    );
    fireEvent.input(screen.getByLabelText("Quanto você gasta com o essencial por mês?"), {
      target: { value: "200000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Criar reserva de emergência" }));
    expect(onCreateEmergency).toHaveBeenCalledWith(6, 200_000);
  });

  it("retirada líquida no mês mostra 'retirados'", () => {
    const state = stateOf({
      reserves: [reserve(GOAL_ID, { name: "Caixa" })],
      movements: [
        movement("a", GOAL_ID, 100_000, "2026-08-01"),
        movement("b", GOAL_ID, -30_000, "2026-09-02"),
      ],
    });
    render(<ReservesPage state={state} today="2026-09-20" {...noop} />);
    expect(screen.getByText(/−R\$\s?300,00 em setembro/)).toBeDefined();
    expect(screen.getByText("Sem meta")).toBeDefined();
  });

  it("emergência no custo máximo mostra 'Emergência coberta'", () => {
    const state = {
      ...STATE,
      reserveMovements: {
        ...STATE.reserveMovements,
        big: movement("big", EMERGENCY_ID, 2_000_000, "2026-08-20"),
      },
    };
    render(<ReservesPage state={state} today="2026-09-20" {...noop} />);
    expect(screen.getByText("Emergência coberta")).toBeDefined();
  });

  it("o chip de situação quebra para a linha de baixo em vez de estourar o card (262,5 meses em 360px)", () => {
    const state = {
      ...STATE,
      reserveMovements: {
        ...STATE.reserveMovements,
        big: movement("big", EMERGENCY_ID, 2_000_000, "2026-08-20"),
      },
    };
    render(<ReservesPage state={state} today="2026-09-20" {...noop} />);
    const chip = screen.getByText("Emergência coberta");
    // O happy-dom não faz layout: vale a regra que a produz (linha que quebra, chip à direita).
    expect(chip.className).toContain("ml-auto");
    expect(chip.parentElement?.className).toContain("flex-wrap");
  });

  it("emergência sem custo calculável pede para definir o custo essencial", () => {
    const state = stateOf({
      reserves: [
        reserve(EMERGENCY_ID, { kind: "emergency", multiple: 6, essentialCategoryIds: [] }),
      ],
    });
    render(<ReservesPage state={state} today="2026-09-20" {...noop} />);
    expect(screen.getByText("Defina o custo essencial")).toBeDefined();
  });
});
