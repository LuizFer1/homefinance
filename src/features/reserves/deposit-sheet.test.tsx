import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Reserve } from "../../domain/model/reserve";
import { movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { HOLD_MS } from "../ui/hold-button";
import { DepositSheet, type DepositSheetProps } from "./deposit-sheet";

afterEach(cleanup);

const EMERGENCY_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH1";

// Custo essencial informado de R$ 3.950; saldo da reserva de R$ 15.420,00.
const EMERGENCY: Reserve = reserve(EMERGENCY_ID, {
  kind: "emergency",
  name: "Reserva de emergência",
  icon: "lifebuoy",
  multiple: 6,
  essentialOverrideMinor: 395_000,
  recurring: { amountMinor: 50_000, day: 6, since: "2026-05" },
});

const STATE = stateOf({
  transactions: [tx("salario", "income", 301_760, "2026-09-05")],
  reserves: [EMERGENCY],
  movements: [movement("m1", EMERGENCY_ID, 1_542_000, "2026-05-10")],
});

const SAVED = movement("m9", EMERGENCY_ID, 20_000, "2026-09-10", { description: "Bônus" });

function setup(extra: Partial<DepositSheetProps> = {}) {
  const props: DepositSheetProps = {
    state: STATE,
    reserve: EMERGENCY,
    today: "2026-09-20",
    editing: null,
    onSubmit: vi.fn(),
    onDelete: vi.fn(),
    onClose: vi.fn(),
    ...extra,
  };
  render(<DepositSheet {...props} />);
  return props;
}

const amount = () => screen.getByRole("textbox", { name: "Valor" }) as HTMLInputElement;
const next = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
/** Vai até a prévia (3ª etapa), onde mora o botão que grava. */
const toPreview = () => {
  next();
  next();
};
const save = () => screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement;
const dateButton = () => screen.getByRole("button", { name: /^Data/ });

describe("DepositSheet", () => {
  it("três etapas: Valor, Detalhes e Prévia, com o botão da última nomeando a ação", () => {
    const { onSubmit } = setup();
    expect(screen.getByRole("list", { name: "Etapas" }).children).toHaveLength(3);
    fireEvent.input(amount(), { target: { value: "50000" } });
    next();
    expect(screen.getByRole("button", { name: "Etapa anterior" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
    next();
    expect(screen.getByText(/Saldo do mês: de R\$\s?3\.017,60 para R\$\s?2\.517,60/)).toBeDefined();
    expect(screen.getByText(/cobre/).textContent).toContain("4,0 meses");
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith(
      {
        amountMinor: 50_000,
        description: null,
        occurredOn: "2026-09-20",
        reserveId: EMERGENCY_ID,
      },
      undefined,
    );
  });

  it("prévia com saldo total negativo: mostra os dois saldos e avisa, mas deixa guardar", () => {
    // Total do Início: 3.017,60 de setembro menos os 15.420,00 já guardados.
    const { onSubmit } = setup();
    fireEvent.input(amount(), { target: { value: "50000" } });
    toPreview();
    expect(
      screen.getByText(/Podemos gastar: de −R\$\s?12\.402,40 para −R\$\s?12\.902,40/),
    ).toBeDefined();
    expect(screen.getByRole("status").textContent).toContain("já está negativo");
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(onSubmit).toHaveBeenCalled();
  });

  it("editar guardado com data futura não devolve ao saldo o que ainda não saiu dele", () => {
    const future = movement("fut", EMERGENCY_ID, 20_000, "2026-09-28");
    const state = stateOf({
      transactions: [tx("salario", "income", 100_000, "2026-09-05")],
      reserves: [EMERGENCY],
      movements: [future],
    });
    setup({ state, editing: future });
    toPreview();
    expect(
      screen.getByText(/Podemos gastar: de R\$\s?1\.000,00 para R\$\s?1\.000,00/),
    ).toBeDefined();
  });

  it("saldo total que passa de positivo para negativo avisa que ficaria negativo", () => {
    const state = stateOf({
      transactions: [tx("salario", "income", 100_000, "2026-09-05")],
      reserves: [EMERGENCY],
      movements: [],
    });
    setup({ state });
    fireEvent.input(amount(), { target: { value: "150000" } });
    toPreview();
    expect(screen.getByText(/Podemos gastar: de R\$\s?1\.000,00 para −R\$\s?500,00/)).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("Podemos gastar ficaria negativo");
  });

  it("saldo total que continua positivo: sem aviso", () => {
    const state = stateOf({
      transactions: [tx("salario", "income", 500_000, "2026-09-05")],
      reserves: [EMERGENCY],
      movements: [],
    });
    setup({ state });
    fireEvent.input(amount(), { target: { value: "50000" } });
    toPreview();
    expect(
      screen.getByText(/Podemos gastar: de R\$\s?5\.000,00 para R\$\s?4\.500,00/),
    ).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("valor zero não avança da primeira etapa", () => {
    setup();
    next();
    expect(screen.getByText("Digite o valor a guardar")).toBeDefined();
    expect(screen.queryByLabelText("Descrição")).toBeNull();
  });

  it("acima do saldo do mês: aviso, mas dá para guardar", () => {
    setup();
    fireEvent.input(amount(), { target: { value: "999999" } });
    expect(screen.getByText("Maior que o saldo de setembro")).toBeDefined();
    toPreview();
    expect(save().disabled).toBe(false);
  });

  it("a frase do Depois é corrida (sem quebras) e meses e porcentagem truncam do mesmo jeito", () => {
    // Custo R$ 3.950 e meta de 6 meses (R$ 23.700): 15.420 + 50 = 15.470 -> 3,9 meses, 65%.
    setup();
    fireEvent.input(amount(), { target: { value: "5000" } });
    toPreview();
    const sentence = screen.getByText(/Depois:/);
    expect(sentence.querySelector("br")).toBeNull();
    expect(sentence.textContent).toMatch(
      /^Depois: R\$\s?15\.470,00, que cobre 3,9 meses do custo essencial e é 65% da meta; no ritmo atual/,
    );
  });

  it("porcentagem da meta nunca arredonda para cima: 99,9% não vira 100%", () => {
    const state = stateOf({
      transactions: [tx("salario", "income", 5_000_000, "2026-09-05")],
      reserves: [EMERGENCY],
      movements: [movement("m1", EMERGENCY_ID, 2_369_000, "2026-05-10")],
    });
    setup({ state });
    fireEvent.input(amount(), { target: { value: "50" } });
    toPreview();
    expect(screen.getByText(/Depois:/).textContent).toContain("é 99% da meta");
  });

  it("emergência duplicada: sem prévia de meses, como caixinha", () => {
    const dup: Reserve = { ...EMERGENCY, id: "01J9F3K2M7QX8YB4TVWZ0DCEH9" };
    const state = { ...STATE, reserves: { ...STATE.reserves, [dup.id]: dup } };
    setup({ state, reserve: dup });
    fireEvent.input(amount(), { target: { value: "50000" } });
    toPreview();
    expect(screen.getByText(/Depois:/).textContent).not.toContain("cobre");
  });

  it("chips somam; Sobra do mês preenche o saldo e fica desativado sem saldo", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "+100" }));
    fireEvent.click(screen.getByRole("button", { name: "+50" }));
    fireEvent.click(screen.getByRole("button", { name: "+500" }));
    expect(amount().value).toBe("650,00");
    fireEvent.click(screen.getByRole("button", { name: /Sobra do mês/ }));
    expect(amount().value).toBe("3.017,60");
    cleanup();

    setup({ state: stateOf({ reserves: [EMERGENCY] }) });
    const sobra = screen.getByRole("button", { name: /Sobra do mês/ }) as HTMLButtonElement;
    expect(sobra.disabled).toBe(true);
  });

  it("ligar Guardar todo mês manda setRecurring true", () => {
    const { onSubmit } = setup({ reserve: { ...EMERGENCY, recurring: null } });
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar todo mês/ }));
    next();
    fireEvent.click(save());
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 10_000 }), true);
  });

  it("desligar uma regra ativa manda setRecurring false", () => {
    const { onSubmit } = setup();
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar todo mês/ }));
    next();
    fireEvent.click(save());
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 10_000 }), false);
  });

  it("dica: próximo no mês seguinte quando o dia já passou", () => {
    setup();
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    expect(screen.getByText("Dia 6 · próximo em 6 out")).toBeDefined();
  });

  it("dica: com a regra ativa e o dia ainda por vir, é neste mês", () => {
    setup({ today: "2026-09-02" });
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    expect(screen.getByText("Dia 6 · próximo em 6 set")).toBeDefined();
  });

  it("dica: sem regra, o dia é o de hoje", () => {
    setup({ reserve: { ...EMERGENCY, recurring: null } });
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar todo mês/ }));
    expect(screen.getByText("Dia 20 · próximo em 20 out")).toBeDefined();
  });

  it("dica: regra com since futuro mostra o mês do since", () => {
    setup({
      reserve: { ...EMERGENCY, recurring: { amountMinor: 50_000, day: 6, since: "2026-11" } },
    });
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    expect(screen.getByText("Dia 6 · próximo em 6 nov")).toBeDefined();
  });

  it("dica: some com o toggle desligado", () => {
    setup();
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    fireEvent.click(screen.getByRole("checkbox", { name: /Guardar todo mês/ }));
    expect(screen.queryByText(/próximo em/)).toBeNull();
  });

  it("editar para valor que deixa a reserva negativa: erro e não avança", () => {
    // Saldo 15.420 + guardado 200: editar de 200 para 0,01 não cabe se já tirou o resto.
    const drained = stateOf({
      transactions: [tx("salario", "income", 301_760, "2026-09-05")],
      reserves: [EMERGENCY],
      movements: [SAVED, movement("w", EMERGENCY_ID, -20_000, "2026-09-12")],
    });
    setup({ state: drained, editing: SAVED });
    fireEvent.input(amount(), { target: { value: "10000" } });
    // Aviso ao vivo sob o valor, ligado ao campo; tocar "Continuar" não o repete.
    expect(amount().getAttribute("aria-describedby")).toBe("deposit-amount-error");
    expect(screen.getAllByText("A reserva ficaria negativa")).toHaveLength(1);
    next();
    expect(screen.getAllByText("A reserva ficaria negativa")).toHaveLength(1);
    expect(screen.queryByLabelText("Descrição")).toBeNull();
  });

  it("guardado já gasto por retirada: sem lixeira, com a dica do que fazer", () => {
    const drained = stateOf({
      transactions: [tx("salario", "income", 301_760, "2026-09-05")],
      reserves: [EMERGENCY],
      movements: [SAVED, movement("w", EMERGENCY_ID, -15_000, "2026-09-12")],
    });
    setup({ state: drained, editing: SAVED });
    expect(screen.queryByRole("button", { name: /excluir guardado/i })).toBeNull();
    expect(screen.getByText("Já foi retirado: exclua a retirada antes")).toBeDefined();
  });

  it("em edição: preenchido, sem toggle, mantém a data e tem Segure para excluir", async () => {
    const { onSubmit, onDelete } = setup({ editing: SAVED });
    expect(screen.getByRole("heading", { name: "Editar guardado" })).toBeDefined();
    expect(amount().value).toBe("200,00");

    fireEvent.input(amount(), { target: { value: "25000" } });
    next();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe("Bônus");
    next();
    fireEvent.click(save());
    expect(onSubmit).toHaveBeenCalledWith(
      {
        amountMinor: 25_000,
        description: "Bônus",
        occurredOn: "2026-09-10",
        reserveId: EMERGENCY_ID,
      },
      undefined,
    );
    // O sheet fica ocupado até a gravação assentar; só então a lixeira responde.
    await act(async () => {});

    vi.useFakeTimers();
    fireEvent.pointerDown(screen.getByRole("button", { name: /excluir guardado/i }));
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    vi.useRealTimers();
    expect(onDelete).toHaveBeenCalled();
  });

  describe("trocar a reserva e a data", () => {
    const TRIP_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH2";
    const TRIP: Reserve = reserve(TRIP_ID, { kind: "goal", name: "Viagem de férias" });
    const TWO = stateOf({
      transactions: [tx("salario", "income", 301_760, "2026-09-05")],
      reserves: [EMERGENCY, TRIP],
      movements: [
        movement("m1", EMERGENCY_ID, 1_542_000, "2026-05-10"),
        movement("t1", TRIP_ID, 648_000, "2026-05-10"),
      ],
    });

    it("a lista mostra o saldo de cada reserva e a troca vai no submit", () => {
      const { onSubmit } = setup({ state: TWO });
      fireEvent.input(amount(), { target: { value: "30000" } });
      next();
      fireEvent.click(screen.getByRole("button", { name: /Emergência/ }));
      const trip = screen.getByRole("button", { name: /Viagem de férias/ });
      expect(trip.textContent).toContain("6.480,00");
      fireEvent.click(trip);
      next();
      fireEvent.click(save());
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ amountMinor: 30_000, reserveId: TRIP_ID }),
        undefined,
      );
    });

    it("trocar a reserva refaz a prévia", () => {
      setup({ state: TWO });
      fireEvent.input(amount(), { target: { value: "30000" } });
      next();
      fireEvent.click(screen.getByRole("button", { name: /Emergência/ }));
      fireEvent.click(screen.getByRole("button", { name: /Viagem de férias/ }));
      next();
      // 6.480,00 + 300,00 e sem meses de cobertura (não é a emergência).
      expect(screen.getByText(/Depois:/).textContent).toContain("6.780,00");
      expect(screen.getByText(/Depois:/).textContent).not.toContain("cobre");
    });

    it("depósito automático fica em leitura, com a dica", () => {
      const auto = movement("auto", EMERGENCY_ID, 50_000, "2026-09-06", { recurring: true });
      setup({ state: TWO, editing: auto });
      next();
      expect(screen.getByText("Depósito automático de Reserva de emergência")).toBeDefined();
      const picker = screen.getByRole("button", { name: /Emergência/ });
      expect((picker as HTMLButtonElement).disabled).toBe(true);
    });

    it("data futura: o calendário bloqueia o dia seguinte a hoje", () => {
      setup();
      fireEvent.input(amount(), { target: { value: "10000" } });
      next();
      fireEvent.click(dateButton());
      const tomorrow = screen.getByRole("button", { name: "21 de setembro de 2026" });
      expect((tomorrow as HTMLButtonElement).disabled).toBe(true);
      const today = screen.getByRole("button", { name: "20 de setembro de 2026" });
      expect((today as HTMLButtonElement).disabled).toBe(false);
    });

    it("escolher outro dia vai no submit", () => {
      const { onSubmit } = setup();
      fireEvent.input(amount(), { target: { value: "10000" } });
      next();
      fireEvent.click(dateButton());
      fireEvent.click(screen.getByRole("button", { name: "18 de setembro de 2026" }));
      next();
      fireEvent.click(save());
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ occurredOn: "2026-09-18" }),
        undefined,
      );
    });
  });
});
