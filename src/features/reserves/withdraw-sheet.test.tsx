import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Reserve } from "../../domain/model/reserve";
import { movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { HOLD_MS } from "../ui/hold-button";
import { WithdrawSheet, type WithdrawSheetProps } from "./withdraw-sheet";

afterEach(cleanup);

const EMERGENCY_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH1";

const EMERGENCY: Reserve = reserve(EMERGENCY_ID, {
  kind: "emergency",
  name: "Reserva de emergência",
  icon: "lifebuoy",
  multiple: 6,
  essentialOverrideMinor: 395_000,
});

const WITHDRAWAL = movement("w1", EMERGENCY_ID, -64_000, "2026-08-18", {
  description: "Conserto da geladeira",
  reason: "home",
});

// Saldo da reserva: R$ 15.420,00 (já descontada a retirada de R$ 640,00).
const STATE = stateOf({
  reserves: [EMERGENCY],
  movements: [movement("m1", EMERGENCY_ID, 1_606_000, "2026-05-10"), WITHDRAWAL],
});

function setup(extra: Partial<WithdrawSheetProps> = {}) {
  const props: WithdrawSheetProps = {
    state: STATE,
    reserve: EMERGENCY,
    today: "2026-09-20",
    editing: null,
    onSubmit: vi.fn(),
    onDelete: vi.fn(),
    onClose: vi.fn(),
    ...extra,
  };
  render(<WithdrawSheet {...props} />);
  return props;
}

const amount = () => screen.getByRole("textbox", { name: "Valor" }) as HTMLInputElement;
const next = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
const withdraw = () => screen.getByRole("button", { name: /Retirar R\$/ }) as HTMLButtonElement;

describe("WithdrawSheet", () => {
  it("sem motivo não passa dos detalhes; com motivo retira na prévia", () => {
    const { onSubmit } = setup();
    fireEvent.input(amount(), { target: { value: "38000" } });
    next();
    next();
    expect(screen.getByText("Escolha para quê é a retirada")).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Troca de pneu" } });
    next();
    expect(screen.getByText("Cobre 3,8 meses")).toBeDefined();
    expect(screen.getByText(/volta R\$\s?380 ao saldo de setembro/)).toBeDefined();
    fireEvent.click(withdraw());
    expect(onSubmit).toHaveBeenCalledWith({
      amountMinor: 38_000,
      description: "Troca de pneu",
      occurredOn: "2026-09-20",
      reason: "car",
      reserveId: EMERGENCY_ID,
      expense: null,
    });
  });

  it("emergência duplicada: sem medidor nem meses, como caixinha", () => {
    const dup: Reserve = { ...EMERGENCY, id: "01J9F3K2M7QX8YB4TVWZ0DCEH9" };
    const state = stateOf({
      reserves: [EMERGENCY, dup],
      movements: [movement("d1", dup.id, 500_000, "2026-05-10")],
    });
    setup({ state, reserve: dup });
    fireEvent.input(amount(), { target: { value: "1000" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));
    next();
    expect(screen.queryByText(/Cobre/)).toBeNull();
  });

  it("descrição vazia vai como null", () => {
    const { onSubmit } = setup();
    fireEvent.input(amount(), { target: { value: "1000" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: "Saúde" }));
    next();
    fireEvent.click(withdraw());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ description: null, reason: "health" }),
    );
  });

  it("acima do saldo da reserva: erro e não avança", () => {
    setup();
    fireEvent.input(amount(), { target: { value: "9999999" } });
    // RSV-2: o aviso ao vivo é o único; o toque em "Continuar" não o repete sob os atalhos.
    expect(screen.getAllByText("Maior que o saldo da reserva")).toHaveLength(1);
    expect(amount().getAttribute("aria-invalid")).toBe("true");
    next();
    expect(screen.getAllByText("Maior que o saldo da reserva")).toHaveLength(1);
    expect(screen.queryByLabelText("Descrição")).toBeNull();
    // Corrigir o valor apaga o aviso e libera o avanço.
    fireEvent.input(amount(), { target: { value: "1000" } });
    expect(screen.queryByText("Maior que o saldo da reserva")).toBeNull();
    next();
    expect(screen.getByLabelText("Descrição")).toBeDefined();
  });

  it("sem valor, o erro do toque fica sob o valor, com o campo marcado e focado", () => {
    setup();
    next();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Digite o valor a retirar");
    expect(amount().getAttribute("aria-invalid")).toBe("true");
    expect(amount().getAttribute("aria-describedby")).toContain(alert.id);
    expect(document.activeElement).toBe(amount());
    // Digitar apaga o erro sem novo toque.
    fireEvent.input(amount(), { target: { value: "1000" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Metade e Tudo usam o saldo da reserva", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /Tudo/ }));
    expect(amount().value).toBe("15.420,00");
    fireEvent.click(screen.getByRole("button", { name: "Metade" }));
    expect(amount().value).toBe("7.710,00");
  });

  it("em edição vem preenchido, soma a retirada original ao disponível e permite excluir", async () => {
    const { onSubmit, onDelete } = setup({ editing: WITHDRAWAL });
    expect(screen.getByRole("heading", { name: "Editar retirada" })).toBeDefined();
    expect(amount().value).toBe("640,00");

    // Disponível = 15.420 + 640 = 16.060: 16.060,00 passa e 16.060,01 não.
    fireEvent.input(amount(), { target: { value: "1606000" } });
    next();
    expect(screen.getByLabelText("Descrição")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Etapa anterior" }));
    fireEvent.input(amount(), { target: { value: "1606001" } });
    next();
    expect(screen.queryByLabelText("Descrição")).toBeNull();

    fireEvent.input(amount(), { target: { value: "70000" } });
    next();
    expect((screen.getByRole("radio", { name: "Casa" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe(
      "Conserto da geladeira",
    );
    next();
    fireEvent.click(withdraw());
    expect(onSubmit).toHaveBeenCalledWith({
      amountMinor: 70_000,
      description: "Conserto da geladeira",
      occurredOn: "2026-08-18",
      reason: "home",
      reserveId: EMERGENCY_ID,
      expense: null,
    });
    await act(async () => {});

    vi.useFakeTimers();
    fireEvent.pointerDown(screen.getByRole("button", { name: /excluir retirada/i }));
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    vi.useRealTimers();
    expect(onDelete).toHaveBeenCalled();
  });

  it("trocar de reserva refaz o teto de Tudo e vai no submit", () => {
    const TRIP_ID = "01J9F3K2M7QX8YB4TVWZ0DCEH2";
    const TRIP = reserve(TRIP_ID, { kind: "goal", name: "Viagem de férias" });
    const state = stateOf({
      reserves: [EMERGENCY, TRIP],
      movements: [
        movement("m1", EMERGENCY_ID, 1_542_000, "2026-05-10"),
        movement("t1", TRIP_ID, 648_000, "2026-05-10"),
      ],
    });
    const { onSubmit } = setup({ state });
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    fireEvent.click(screen.getByRole("button", { name: /Reserva de emergência/ }));
    fireEvent.click(screen.getByRole("button", { name: /Viagem de férias/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));
    fireEvent.click(screen.getByRole("button", { name: "Etapa anterior" }));
    fireEvent.click(screen.getByRole("button", { name: /Tudo/ }));
    expect(amount().value).toBe("6.480,00");
    next();
    next();
    fireEvent.click(withdraw());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 648_000, reserveId: TRIP_ID }),
    );
  });

  it("data futura não passa: o calendário bloqueia amanhã", () => {
    setup();
    fireEvent.input(amount(), { target: { value: "1000" } });
    next();
    fireEvent.click(screen.getByRole("button", { name: /^Data/ }));
    const tomorrow = screen.getByRole("button", { name: "21 de setembro de 2026" });
    expect((tomorrow as HTMLButtonElement).disabled).toBe(true);
  });

  it("a frase volta ao saldo usa o mês da data escolhida", () => {
    setup();
    fireEvent.input(amount(), { target: { value: "1000" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));
    fireEvent.click(screen.getByRole("button", { name: /^Data/ }));
    fireEvent.click(screen.getByRole("button", { name: "30 de agosto de 2026" }));
    next();
    expect(screen.getByText(/volta R\$\s?10 ao saldo de agosto/)).toBeDefined();
  });

  it("prévia: data prevista passa para o mês novo, com medidor e meta", () => {
    const recurring = {
      ...EMERGENCY,
      recurring: { amountMinor: 50_000, day: 6, since: "2026-05" },
    };
    const state = stateOf({
      reserves: [recurring],
      movements: [movement("m1", EMERGENCY_ID, 1_000_000, "2026-05-10")],
    });
    const { container } = render(
      <WithdrawSheet
        state={state}
        reserve={recurring}
        today="2026-09-20"
        editing={null}
        onSubmit={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.input(amount(), { target: { value: "100000" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));
    next();
    expect(screen.getByText(/A data prevista passa para/)).toBeDefined();
    expect(container.querySelector("[data-goal-label]")?.textContent).toBe("meta 6");
  });
});

describe("WithdrawSheet: lançar como despesa", () => {
  it("ligado, pede a categoria e envia expense", () => {
    const { onSubmit } = setup();
    fireEvent.input(amount(), { target: { value: "10000" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Lançar também como despesa/ }));
    expect(screen.getByRole("radio", { name: "Sem categoria" })).toBeDefined();
    next();
    expect(screen.getByText(/Vira despesa de/)).toBeDefined();
    fireEvent.click(withdraw());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ expense: { categoryId: null } }),
    );
  });
});

describe("WithdrawSheet: edição com lançamento", () => {
  const LINKED = { ...WITHDRAWAL, expenseId: "x1" };
  const expenseTx = tx("x1", "expense", 64_000, "2026-08-18");

  it("lançamento vivo: mostra o aviso visível e o toggle ligado", () => {
    const state = { ...STATE, transactions: { x1: expenseTx } };
    setup({ state, editing: LINKED });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText(/Excluir a retirada não apaga o lançamento/)).toBeDefined();
    expect(
      (screen.getByRole("checkbox", { name: /Lançar também/ }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it("lançamento ainda não chegou: bloqueia a opção", () => {
    setup({ editing: LINKED });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("O lançamento ainda não chegou neste aparelho")).toBeDefined();
    expect(screen.queryByRole("checkbox", { name: /Lançar também/ })).toBeNull();
  });
});

describe("WithdrawSheet: aviso com a opção desligada", () => {
  it("lançamento vivo e toggle desligado avisa que será apagado", () => {
    const state = { ...STATE, transactions: { x1: tx("x1", "expense", 64_000, "2026-08-18") } };
    setup({ state, editing: { ...WITHDRAWAL, expenseId: "x1" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Lançar também/ }));
    expect(screen.getByText("Ao salvar, o lançamento de despesa é apagado.")).toBeDefined();
  });
});
