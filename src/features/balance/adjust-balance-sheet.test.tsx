import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeFinanceDb } from "../../data/db";
import { openTestDb, testSessionDeps } from "../../data/test-db.fake";
import { card, purchase } from "../../domain/cards/fixtures.fake";
import type { AppState } from "../../domain/model/app-state";
import { ALIVE } from "../../domain/model/row.fake";
import type { User } from "../../domain/model/user";
import { adjustment, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { createSession, type Session } from "../session/session";
import { HOLD_MS } from "../ui/hold-button";
import { AdjustBalanceSheet } from "./adjust-balance-sheet";
import { type BalanceStore, createBalanceStore } from "./store";

afterEach(cleanup);

const amount = () => screen.getByRole("textbox", { name: "Valor" }) as HTMLInputElement;
const next = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
const finish = () => fireEvent.click(screen.getByRole("button", { name: "Ajustar saldo" }));
const type = (digits: string) => fireEvent.input(amount(), { target: { value: digits } });
/** Texto corrido sem espaços rígidos, para comparar valores como "R$ 5.000,00". */
const text = (node: HTMLElement) => node.textContent?.replace(/\s/gu, " ") ?? "";

describe("AdjustBalanceSheet (props soltas)", () => {
  const STATE = stateOf({ transactions: [tx("sal", "income", 300_000, "2026-12-01")] });

  function setup(state = STATE) {
    const props = {
      state,
      today: "2026-12-07",
      onAdjust: vi.fn().mockResolvedValue(undefined),
      onRemove: vi.fn().mockResolvedValue(undefined),
      onClose: vi.fn(),
    };
    render(<AdjustBalanceSheet {...props} />);
    return props;
  }

  const withCard: AppState = {
    ...STATE,
    paymentMethods: { NU: card("NU") },
    transactions: {
      ...STATE.transactions,
      C: purchase("C", "NU", "2026-12-06", 50_000),
    },
  };

  it("desconta o cartão a pagar do saldo digitado, e a prévia mostra a conta", async () => {
    const { onAdjust } = setup(withCard);
    type("200000");
    next();
    expect(text(screen.getByTestId("card-discount"))).toBe(
      "R$ 2.000,00 na conta, menos R$ 500,00 do cartão",
    );
    fireEvent.click(screen.getByRole("button", { name: "Ajustar saldo" }));
    await waitFor(() => expect(onAdjust).toHaveBeenCalledWith(150_000));
  });

  it("desligado, grava o valor digitado", async () => {
    const { onAdjust } = setup(withCard);
    type("200000");
    fireEvent.click(screen.getByRole("checkbox", { name: /Descontar o cartão a pagar/ }));
    next();
    expect(screen.queryByTestId("card-discount")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ajustar saldo" }));
    await waitFor(() => expect(onAdjust).toHaveBeenCalledWith(200_000));
  });

  it("duas etapas: o saldo digitado vira a prévia 'de X para Y' e o botão nomeia a ação", async () => {
    const { onAdjust, onClose } = setup();
    expect(screen.getByRole("list", { name: "Etapas" }).children).toHaveLength(2);
    expect(text(screen.getByText(/Saldo atual no app:/))).toContain("R$ 3.000,00");

    type("500000");
    next();

    const preview = screen.getByText(/Seu saldo vai de/);
    expect(text(preview)).toBe("Seu saldo vai de R$ 3.000,00 para R$ 5.000,00");
    expect(text(screen.getByText(/Será gravado um ajuste de/))).toContain("+R$ 2.000,00");
    expect(screen.getByText(/Não conta como receita nem despesa/)).toBeDefined();

    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onAdjust).toHaveBeenCalledExactlyOnceWith(500_000);
  });

  it("a prévia destaca quando o novo saldo é dez vezes menor (5000 em vez de 500000)", () => {
    setup();
    type("30000");
    next();
    expect(screen.getByText(/dez vezes menor/)).toBeDefined();
  });

  it("saldo comum não ganha o destaque de dez vezes", () => {
    setup();
    type("500000");
    next();
    expect(screen.queryByText(/dez vezes/)).toBeNull();
  });

  it("saldo negativo pelo segmentado: o campo continua só com dígitos", async () => {
    const { onAdjust } = setup();
    fireEvent.click(screen.getByRole("radio", { name: "Negativo" }));
    type("-10000");
    expect(amount().value).toBe("100,00");
    next();

    expect(text(screen.getByText(/Seu saldo vai de/))).toBe(
      "Seu saldo vai de R$ 3.000,00 para −R$ 100,00",
    );
    expect(text(screen.getByText(/Será gravado um ajuste de/))).toContain("−R$ 3.100,00");
    finish();
    await waitFor(() => expect(onAdjust).toHaveBeenCalledWith(-10_000));
  });

  it("campo vazio não avança; 'Saldo zerado' permite ajustar até zero", async () => {
    const { onAdjust } = setup();
    next();
    expect(screen.getByText("Digite o saldo que você tem hoje")).toBeDefined();
    expect(screen.queryByText(/Seu saldo vai de/)).toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: "Saldo zerado" }));
    next();
    expect(text(screen.getByText(/Seu saldo vai de/))).toBe(
      "Seu saldo vai de R$ 3.000,00 para R$ 0,00",
    );
    finish();
    await waitFor(() => expect(onAdjust).toHaveBeenCalledWith(0));
  });

  it("diferença zero: a prévia avisa que nada será gravado e a store nem é chamada", async () => {
    const { onAdjust, onClose } = setup();
    type("300000");
    next();

    expect(screen.getByText("Seu saldo já é esse. Nada será gravado.")).toBeDefined();
    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onAdjust).not.toHaveBeenCalled();
  });

  it("falha ao gravar mantém o sheet aberto com o motivo", async () => {
    const { onAdjust, onClose } = setup();
    onAdjust.mockRejectedValue(new Error("Disco cheio"));
    type("500000");
    next();
    finish();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Disco cheio"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("lista os ajustes anteriores, do mais recente ao mais antigo, ignorando os excluídos", () => {
    setup(
      stateOf({
        transactions: [tx("sal", "income", 300_000, "2026-12-01")],
        adjustments: [
          adjustment("A1", 100_000, "2026-11-20"),
          adjustment("A2", -25_000, "2026-12-05"),
          adjustment("A3", 7_000, "2026-12-06", { deletedAt: "1754568000001-0000-X" }),
        ],
      }),
    );
    const rows = within(screen.getByRole("list", { name: "Ajustes anteriores" }))
      .getAllByRole("listitem")
      .map((li) => text(li));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("−R$ 250,00");
    expect(rows[0]).toContain("5 dez");
    expect(rows[1]).toContain("+R$ 1.000,00");
  });

  it("sem ajustes anteriores, a lista nem aparece", () => {
    setup();
    expect(screen.queryByText("Ajustes anteriores")).toBeNull();
  });

  it("falha ao excluir mostra o motivo e não fecha o sheet", async () => {
    const { onRemove, onClose } = setup(
      stateOf({ adjustments: [adjustment("A1", 100_000, "2026-11-20")] }),
    );
    onRemove.mockRejectedValue(new Error("Banco indisponível"));
    // Só o setTimeout do segurar: fingir também setImmediate/queueMicrotask travaria o IndexedDB falso.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.pointerDown(screen.getByRole("button", { name: /Excluir ajuste/ }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOLD_MS);
    });
    vi.useRealTimers();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Não foi excluído."),
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("AdjustBalanceSheet: linhas que degradam e autoria", () => {
  const holdDelete = async (name: RegExp) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.pointerDown(screen.getByRole("button", { name }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOLD_MS);
    });
    vi.useRealTimers();
  };

  const user = (id: string, name: string): User => ({
    ...ALIVE,
    id,
    name,
    color: "teal",
    avatar: null,
  });

  const renderSheet = (state: AppState, currentUserId: string | null = null) => {
    const onRemove = vi.fn().mockResolvedValue(undefined);
    render(
      <AdjustBalanceSheet
        state={state}
        today="2026-12-07"
        currentUserId={currentUserId}
        onAdjust={vi.fn()}
        onRemove={onRemove}
        onClose={vi.fn()}
      />,
    );
    return onRemove;
  };

  it.each([
    ["ausente", undefined],
    ["não-string", 20_261_207],
    ["malformada", "07/12/2026"],
    ["inexistente no calendário", "2026-02-30"],
  ])(
    "data %s: mostra 'Sem data' e a linha segue listada e excluível",
    async (_nome, occurredOn) => {
      const broken = { ...adjustment("A1", 100_000, "2026-11-20"), occurredOn } as never;
      const onRemove = renderSheet(stateOf({ adjustments: [broken] }));

      const row = within(screen.getByRole("list", { name: "Ajustes anteriores" })).getByRole(
        "listitem",
      );
      expect(text(row)).toContain("+R$ 1.000,00");
      expect(text(row)).toContain("Sem data");
      expect(text(row)).not.toContain("NaN");

      await holdDelete(/Excluir ajuste/);
      expect(onRemove).toHaveBeenCalledWith("A1");
    },
  );

  it("com mais de um perfil mostra o autor: Você para o do aparelho, o primeiro nome dos outros", () => {
    const state: AppState = {
      ...stateOf({
        adjustments: [
          adjustment("A1", 100_000, "2026-12-05", { userId: "U1" }),
          adjustment("A2", 50_000, "2026-12-04", { userId: "U2" }),
          adjustment("A3", 20_000, "2026-12-03", { userId: null }),
          adjustment("A4", 10_000, "2026-12-02", { userId: "DESCONHECIDO" }),
        ],
      }),
      users: { U1: user("U1", "Luiz Fernando"), U2: user("U2", "Ana Souza") },
    };
    renderSheet(state, "U1");

    const rows = within(screen.getByRole("list", { name: "Ajustes anteriores" }))
      .getAllByRole("listitem")
      .map((li) => text(li));
    expect(rows[0]).toContain("5 dez · Você");
    expect(rows[1]).toContain("4 dez · Ana");
    // Autor nulo ou desconhecido não mostra nada.
    expect(rows[2]).toMatch(/3 dez$/u);
    expect(rows[3]).toMatch(/2 dez$/u);
  });

  it("com um perfil só, o autor não aparece", () => {
    const state: AppState = {
      ...stateOf({ adjustments: [adjustment("A1", 100_000, "2026-12-05", { userId: "U1" })] }),
      users: { U1: user("U1", "Luiz") },
    };
    renderSheet(state, "U1");
    const list = screen.getByRole("list", { name: "Ajustes anteriores" });
    expect(text(list)).toContain("5 dez");
    expect(text(list)).not.toContain("Você");
  });
});

describe("AdjustBalanceSheet (com a sessão e a store de verdade)", () => {
  let db: HomeFinanceDb;
  let session: Session;
  let store: BalanceStore;

  beforeEach(async () => {
    db = openTestDb();
    session = createSession(testSessionDeps(db));
    await session.init();
    await session.putRows(
      { transactions: [tx("sal", "income", 300_000, "2026-12-01")] },
      { localUserId: "U1" },
    );
    store = createBalanceStore(session);
  });

  afterEach(async () => {
    cleanup();
    await db.delete();
  });

  function Harness({ onClose }: { onClose: () => void }) {
    return (
      <AdjustBalanceSheet
        state={session.state.value}
        today="2026-12-07"
        onAdjust={(target) => store.adjust(target, "2026-12-07")}
        onRemove={store.remove}
        onClose={onClose}
      />
    );
  }

  it("ajustar grava a diferença; diferença zero não grava nada", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    type("300000");
    next();
    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await db.balanceAdjustments.count()).toBe(0);

    cleanup();
    const again = vi.fn();
    render(<Harness onClose={again} />);
    type("450000");
    next();
    finish();
    await waitFor(() => expect(again).toHaveBeenCalled());
    const rows = await db.balanceAdjustments.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amountMinor: 150_000, occurredOn: "2026-12-07", userId: "U1" });
    // Não virou lançamento: a única transação continua sendo o salário.
    expect(await db.transactions.count()).toBe(1);
  });

  it("excluir um ajuste devolve o saldo anterior", async () => {
    await store.adjust(900_000, "2026-12-01");
    render(<Harness onClose={vi.fn()} />);
    expect(text(screen.getByText(/Saldo atual no app:/))).toContain("R$ 9.000,00");

    // Só o setTimeout do segurar: fingir também setImmediate/queueMicrotask travaria o IndexedDB falso.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.pointerDown(screen.getByRole("button", { name: /Excluir ajuste/ }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOLD_MS);
    });
    vi.useRealTimers();

    await waitFor(() =>
      expect(text(screen.getByText(/Saldo atual no app:/))).toContain("R$ 3.000,00"),
    );
    expect(screen.queryByText("Ajustes anteriores")).toBeNull();
    const [row] = await db.balanceAdjustments.toArray();
    expect(row?.deletedAt).not.toBeNull();
  });

  it("ajuste que mudou no disco: excluir mostra o aviso na tela e não grava por cima", async () => {
    const row = await store.adjust(900_000, "2026-12-01");
    const ahead = { ...row, updatedAt: "9999999999999-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ", dirty: 0 };
    await db.balanceAdjustments.put(ahead as never);
    render(<Harness onClose={vi.fn()} />);

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.pointerDown(screen.getByRole("button", { name: /Excluir ajuste/ }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOLD_MS);
    });
    vi.useRealTimers();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Os dados mudaram em outra aba"),
    );
    expect(await db.balanceAdjustments.get(row?.id ?? "")).toEqual(ahead);
  });
});
