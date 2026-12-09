import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stableEntityIdV1 } from "../../domain/ids/stable-id";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Recurrence } from "../../domain/model/recurrence";
import type { RecurrenceAdjustment } from "../../domain/model/recurrence-adjustment";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { formatBRL } from "../../domain/money/money";
import { adjustmentId } from "../../domain/recurrence/adjustments";
import { occurrenceKey } from "../../domain/recurrence/schedule";
import { HOLD_MS } from "../ui/hold-button";
import { type SeriesChange, SeriesSheet } from "./series-sheet";

afterEach(cleanup);

// `Intl` separa "R$" do número com espaço inseparável; o texto do DOM chega
// normalizado pelo Testing Library, a string do matcher não.
function brl(minor: number): string {
  return formatBRL(minor).replace(/\s/g, " ");
}

const SALARIO: Recurrence = {
  ...ALIVE,
  id: "SERIE-1",
  kind: "income",
  description: "Salário",
  amountMinor: 300_000,
  currency: "BRL",
  categoryId: null,
  paymentMethodId: null,
  cashbackMinor: null,
  frequency: "monthly",
  scheduleType: "dayOfMonth",
  scheduleN: 5,
  startOn: "2026-06-05",
  endOn: null,
  active: true,
};

function ocorrencia(period: string, amountMinor = 300_000): Transaction {
  const key = occurrenceKey(SALARIO.id, period);
  return {
    ...ALIVE,
    id: stableEntityIdV1(key),
    kind: "income",
    description: "Salário",
    amountMinor,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    occurredOn: `${period}-05`,
    userId: null,
    recurrenceId: SALARIO.id,
    occurrenceKey: key,
  };
}

function estado(transactions: Transaction[], adjustments: RecurrenceAdjustment[] = []): AppState {
  return {
    ...EMPTY_APP_STATE,
    recurrences: { [SALARIO.id]: SALARIO },
    transactions: Object.fromEntries(transactions.map((t) => [t.id, t])),
    recurrenceAdjustments: Object.fromEntries(adjustments.map((a) => [a.id, a])),
  };
}

function reajuste(fromPeriod: string, amountMinor: number): RecurrenceAdjustment {
  return {
    ...ALIVE,
    id: adjustmentId(SALARIO.id, fromPeriod),
    recurrenceId: SALARIO.id,
    fromPeriod,
    amountMinor,
  };
}

const LANCADAS = [ocorrencia("2026-06"), ocorrencia("2026-07"), ocorrencia("2026-08")];

/** O reajuste é um modo da etapa Valor do "Ajustar recorrência": abre o sheet e escolhe "Reajustar". */
function montar(state: AppState) {
  const onSave = vi.fn<(change: SeriesChange) => Promise<void>>(async () => {});
  const onRemoveAdjustment = vi.fn();
  const onClose = vi.fn();
  const ultima = LANCADAS[LANCADAS.length - 1] as Transaction;
  render(
    <SeriesSheet
      state={state}
      record={ultima}
      today="2026-08-10"
      paymentMethods={[]}
      onSave={onSave}
      onRemoveAdjustment={onRemoveAdjustment}
      onClose={onClose}
    />,
  );
  fireEvent.click(screen.getByRole("radio", { name: "Reajustar" }));
  return { onSave, onRemoveAdjustment, onClose };
}

const continuar = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

/** Da etapa Valor à prévia e confirma. */
async function confirmar() {
  continuar();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Confirmar reajuste" }));
  });
}

describe("Reajustar (modo da etapa Valor)", () => {
  it("abre na próxima competência sem lançamento e mostra o valor vigente", () => {
    montar(estado(LANCADAS));

    expect((screen.getByRole("radio", { name: "set/2026" }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(screen.getByText(brl(300_000))).toBeTruthy();
  });

  it("valor novo mostra o percentual na prévia e confirma em centavos", async () => {
    const { onSave } = montar(estado(LANCADAS));

    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "3500,00" } });
    continuar();
    expect(screen.getByText("(+16,67%)")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar reajuste" }));
    });
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      scope: "readjust",
      readjust: { recurrenceId: SALARIO.id, fromPeriod: "2026-09", amountMinor: 350_000 },
    });
  });

  it("valor novo dez vezes menor que o vigente avisa na prévia, sem bloquear", async () => {
    const { onSave } = montar(estado(LANCADAS));

    // Salário de R$ 3.000,00: 30000 com a máscara de centavos é R$ 300,00.
    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "30000" } });
    continuar();
    expect(screen.getByRole("status").textContent).toContain("dez vezes menor");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar reajuste" }));
    });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("reajuste normal não mostra o aviso de dez vezes", () => {
    montar(estado(LANCADAS));

    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "3500,00" } });
    continuar();

    expect(screen.queryByText(/dez vezes/)).toBeNull();
  });

  it("percentual calcula o valor novo", async () => {
    const { onSave } = montar(estado(LANCADAS));

    fireEvent.click(screen.getByRole("radio", { name: "Percentual" }));
    fireEvent.input(screen.getByLabelText("Percentual (%)"), { target: { value: "12" } });
    continuar();
    expect(screen.getByText(brl(336_000))).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar reajuste" }));
    });
    expect(onSave.mock.calls[0]?.[0].readjust).toEqual({
      recurrenceId: SALARIO.id,
      fromPeriod: "2026-09",
      amountMinor: 336_000,
    });
  });

  it("retroativo resume o que atualiza e o que mantém", () => {
    montar(estado([ocorrencia("2026-06"), ocorrencia("2026-07"), ocorrencia("2026-08", 310_000)]));

    fireEvent.click(screen.getByRole("radio", { name: "jul/2026" }));
    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "3500,00" } });
    continuar();

    expect(screen.getByText("Atualiza 1 lançamento já feito")).toBeTruthy();
    expect(screen.getByText("Mantém 1 editado à mão")).toBeTruthy();
  });

  it("valor igual ao vigente não passa da etapa Valor e diz por quê", () => {
    const { onSave } = montar(estado(LANCADAS));

    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "3000,00" } });
    continuar();

    expect(screen.getByText("O valor novo é igual ao atual.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar reajuste" })).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("sem valor novo, continuar pede o valor", () => {
    montar(estado(LANCADAS));

    continuar();

    expect(screen.getByText("Informe o valor novo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar reajuste" })).toBeNull();
  });

  it("histórico remove o reajuste segurando a lixeira", () => {
    vi.useFakeTimers();
    const setembro = reajuste("2026-09", 350_000);
    const { onRemoveAdjustment } = montar(estado(LANCADAS, [setembro]));

    const lixeira = screen.getByRole("button", {
      name: "Excluir reajuste de set/2026 (segure para confirmar)",
    });
    fireEvent.pointerDown(lixeira);
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });

    expect(onRemoveAdjustment).toHaveBeenCalledWith(setembro.id);
    vi.useRealTimers();
  });

  it("percentual acima do teto da máscara não passa da etapa Valor", () => {
    montar(estado(LANCADAS));

    fireEvent.click(screen.getByRole("radio", { name: "Percentual" }));
    fireEvent.input(screen.getByLabelText("Percentual (%)"), {
      target: { value: "99999999999" },
    });
    continuar();

    expect(screen.queryByRole("button", { name: "Confirmar reajuste" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("Valor acima do permitido.");
  });

  it("histórico lista do reajuste mais novo para o mais antigo", () => {
    montar(estado(LANCADAS, [reajuste("2026-09", 350_000), reajuste("2026-11", 400_000)]));

    const nomes = screen
      .getAllByRole("button", { name: /Excluir reajuste/ })
      .map((botao) => botao.getAttribute("aria-label"));
    expect(nomes).toEqual([
      "Excluir reajuste de nov/2026 (segure para confirmar)",
      "Excluir reajuste de set/2026 (segure para confirmar)",
    ]);
  });

  it("competência com duas linhas vivas aparece uma vez, com o valor que vale", () => {
    // Aparelho velho regravou setembro no lugar v1 depois de um novo gravar noutro
    // id: a regra R escolhe a de `updatedAt` maior, e só ela é listada.
    const velha = { ...reajuste("2026-09", 350_000), updatedAt: "1793000000000-0000-DV1" };
    const nova = {
      ...reajuste("2026-09", 360_000),
      id: "01JZ000000000000000000ADJB",
      updatedAt: "1793000000000-0001-DV2",
    };
    montar(estado(LANCADAS, [velha, nova]));

    const botoes = screen.getAllByRole("button", { name: /Excluir reajuste de set\/2026/ });
    expect(botoes).toHaveLength(1);
    expect(screen.getByText(brl(360_000))).toBeTruthy();
    expect(screen.queryByText(brl(350_000))).toBeNull();
  });

  it("percentual parte do valor já reajustado antes da competência", async () => {
    const { onSave } = montar(estado(LANCADAS, [reajuste("2026-09", 350_000)]));

    fireEvent.click(screen.getByRole("radio", { name: "out/2026" }));
    fireEvent.click(screen.getByRole("radio", { name: "Percentual" }));
    fireEvent.input(screen.getByLabelText("Percentual (%)"), { target: { value: "10" } });
    continuar();

    const resumo = within(document.querySelector("[aria-live]") as HTMLElement);
    expect(resumo.getByText(brl(350_000))).toBeTruthy();
    expect(resumo.getByText(brl(385_000))).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar reajuste" }));
    });
    expect(onSave.mock.calls[0]?.[0].readjust).toEqual({
      recurrenceId: SALARIO.id,
      fromPeriod: "2026-10",
      amountMinor: 385_000,
    });
  });

  it("o reajuste não leva o rascunho da ocorrência nem dados da série", async () => {
    const { onSave } = montar(estado(LANCADAS));
    fireEvent.input(screen.getByLabelText("Valor novo"), { target: { value: "3500,00" } });
    await confirmar();

    expect(onSave.mock.calls[0]?.[0].extras).toEqual({});
    expect(onSave.mock.calls[0]?.[0].scope).toBe("readjust");
  });
});
