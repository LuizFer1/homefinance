import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stableEntityIdV1 } from "../../domain/ids/stable-id";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { PaymentMethod } from "../../domain/model/payment-method";
import type { Recurrence } from "../../domain/model/recurrence";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { occurrenceKey } from "../../domain/recurrence/schedule";
import { HOLD_MS } from "../ui/hold-button";
import { type SeriesChange, SeriesSheet } from "./series-sheet";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const SERIE: Recurrence = {
  ...ALIVE,
  id: "SERIE-1",
  kind: "expense",
  description: "Conta de água",
  amountMinor: 9_600,
  currency: "BRL",
  categoryId: null,
  paymentMethodId: null,
  cashbackMinor: null,
  frequency: "monthly",
  scheduleType: "dayOfMonth",
  scheduleN: 28,
  startOn: "2026-09-28",
  endOn: null,
  active: true,
};

const BOLETO: PaymentMethod = {
  ...ALIVE,
  id: "PM-BOLETO",
  name: "Boleto",
  icon: "barcode",
  color: "violet",
  kind: "other",
} as PaymentMethod;

function ocorrencia(period: string, over: Partial<Transaction> = {}): Transaction {
  const key = occurrenceKey(SERIE.id, period);
  return {
    ...ALIVE,
    id: stableEntityIdV1(key),
    kind: "expense",
    description: "Conta de água",
    amountMinor: 9_600,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    occurredOn: `${period}-28`,
    userId: "AUTOR",
    recurrenceId: SERIE.id,
    occurrenceKey: key,
    ...over,
  };
}

const OUT = ocorrencia("2026-10");
const NOV = ocorrencia("2026-11");
const DEZ = ocorrencia("2026-12");

function estado(rows: Transaction[], series: Recurrence = SERIE): AppState {
  return {
    ...EMPTY_APP_STATE,
    recurrences: { [series.id]: series },
    transactions: Object.fromEntries(rows.map((row) => [row.id, row])),
    paymentMethods: { [BOLETO.id]: BOLETO },
  };
}

function montar(options: { rows?: Transaction[]; series?: Recurrence } = {}) {
  const rows = options.rows ?? [OUT, NOV, DEZ];
  const onSave = vi.fn<(change: SeriesChange) => Promise<void>>(async () => {});
  const onRemoveAdjustment = vi.fn();
  const onClose = vi.fn();
  render(
    <SeriesSheet
      state={estado(rows, options.series)}
      record={NOV}
      today="2026-11-27"
      paymentMethods={[BOLETO]}
      onSave={onSave}
      onRemoveAdjustment={onRemoveAdjustment}
      onClose={onClose}
    />,
  );
  return { onSave, onRemoveAdjustment, onClose };
}

function continuar(vezes = 1) {
  for (let i = 0; i < vezes; i += 1) {
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  }
}

describe("SeriesSheet", () => {
  it("tem cinco etapas em 'Este e os próximos', com o título e o subtítulo da prancha", () => {
    montar();
    const etapas = within(screen.getByRole("list", { name: "Etapas" }))
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label"));
    expect(etapas).toEqual(["Valor", "Vencimento", "Pagamento", "Encerrar", "Prévia"]);

    expect(screen.getByText("Ajustar recorrência")).toBeDefined();
    expect(screen.getByText("Conta de água · mensal")).toBeDefined();
    expect(screen.getByLabelText(/Valor a partir de novembro/)).toBeDefined();
    continuar();
    expect(screen.getByText("Vence no dia")).toBeDefined();
    continuar();
    expect(screen.getByText("Forma de pagamento")).toBeDefined();
    continuar();
    expect(screen.getByText("Encerrar esta recorrência")).toBeDefined();
  });

  it("'Só este mês' não tem a etapa Encerrar, e reajustar tem só Valor e Prévia", () => {
    montar();
    const etapas = () =>
      within(screen.getByRole("list", { name: "Etapas" }))
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label"));
    fireEvent.click(screen.getByRole("radio", { name: "Só este mês" }));
    expect(etapas()).toEqual(["Valor", "Vencimento", "Pagamento", "Prévia"]);
    fireEvent.click(screen.getByRole("radio", { name: "Reajustar" }));
    expect(etapas()).toEqual(["Valor", "Prévia"]);
  });

  it("o campo de valor é o AmountField, com R$ e a legenda dos centavos", () => {
    montar();
    fireEvent.input(screen.getByLabelText(/Valor a partir de novembro/), {
      target: { value: "5" },
    });

    expect(screen.getByText(/Digite com os centavos/)).toBeDefined();
    fireEvent.input(screen.getByLabelText(/Valor a partir de novembro/), {
      target: { value: "5000" },
    });
    expect(screen.queryByText(/Digite com os centavos/)).toBeNull();
  });

  it("a prévia avisa quando o novo valor é dez vezes maior, e não avisa na mudança comum", () => {
    montar();
    fireEvent.input(screen.getByLabelText(/Valor a partir de novembro/), {
      target: { value: "10235" },
    });
    continuar(4);
    expect(screen.queryByText(/dez vezes/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Valor" }));
    fireEvent.input(screen.getByLabelText(/Valor a partir de novembro/), {
      target: { value: "96000" },
    });
    continuar(4);
    expect(screen.getByText(/dez vezes maior/)).toBeDefined();
  });

  it("o valor variável troca o campo de valor pela estimativa em leitura", () => {
    montar();

    fireEvent.click(screen.getByRole("checkbox", { name: /O valor muda todo mês/ }));

    expect(screen.queryByLabelText(/Valor a partir de/)).toBeNull();
    expect(screen.getByText("Valor estimado · média")).toBeDefined();
    expect(screen.getByText("Valor estimado · média")).toBeDefined();
    // A série segue fixa até salvar: o reajuste continua à mão.
    expect(screen.getByRole("radio", { name: "Reajustar" })).toBeDefined();
  });

  it("série de valor variável não oferece Reajustar", () => {
    montar({ series: { ...SERIE, variable: true } });
    expect(screen.queryByRole("radio", { name: "Reajustar" })).toBeNull();
  });

  it("'Reajustar' é um modo da etapa Valor: o mesmo sheet, sem trocar nem fechar nada", () => {
    const { onClose } = montar();

    fireEvent.click(screen.getByRole("radio", { name: "Reajustar" }));

    expect(screen.getByText("Ajustar recorrência")).toBeDefined();
    expect(screen.getByLabelText("Valor novo")).toBeDefined();
    expect(screen.getByRole("radio", { name: "Percentual" })).toBeDefined();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("'Vence no dia' some na série semanal", () => {
    const semanal: Recurrence = { ...SERIE, frequency: "weekly" };
    montar({ series: semanal });
    continuar();

    expect(screen.queryByText("Vence no dia")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mais um dia" })).toBeNull();
  });

  it("'Só este mês' grava só a ocorrência e não leva nada à série", async () => {
    const { onSave } = montar();
    fireEvent.click(screen.getByRole("radio", { name: "Só este mês" }));
    fireEvent.input(screen.getByLabelText(/Valor de novembro/), { target: { value: "10235" } });
    continuar();
    continuar();
    continuar();

    expect(screen.getByText("Só novembro")).toBeDefined();
    expect(screen.getByText("A série e os outros meses ficam como estão.")).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Salvar ajustes" }));
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    const change = onSave.mock.calls[0]?.[0];
    expect(change?.scope).toBe("one");
    expect(change?.extras).toEqual({});
    expect(change?.draft.amountMinor).toBe(10_235);
  });

  it("o dia novo e a forma de pagamento vão para a série em 'Este e os próximos'", async () => {
    const { onSave } = montar();
    continuar();
    fireEvent.click(screen.getByRole("button", { name: "Menos um dia" }));
    fireEvent.click(screen.getByRole("button", { name: "Menos um dia" }));
    continuar();
    fireEvent.click(screen.getByRole("radio", { name: "Boleto" }));
    continuar(2);

    expect(screen.getByText("De novembro em diante")).toBeDefined();
    expect(screen.getByText("Vence no dia 26")).toBeDefined();
    expect(screen.getByText("Pagamento: Boleto")).toBeDefined();
    // Dezembro ainda cai no dia antigo e segue a série: atualiza 1 lançamento.
    expect(screen.getByText("Atualiza 1 lançamento já feito")).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Salvar ajustes" }));
    });

    const change = onSave.mock.calls[0]?.[0];
    expect(change?.scope).toBe("following");
    expect(change?.extras).toMatchObject({ scheduleN: 26, endOn: null, variable: false });
    expect(change?.draft.paymentMethodId).toBe("PM-BOLETO");
  });

  it("a prévia conta os atualizados e os mantidos", () => {
    const dezMovido = ocorrencia("2026-12", { occurredOn: "2026-12-20" });
    const jan = ocorrencia("2027-01");
    montar({ rows: [OUT, NOV, dezMovido, jan] });
    continuar();
    fireEvent.click(screen.getByRole("button", { name: "Menos um dia" }));
    continuar(3);

    expect(screen.getByText("Atualiza 1 lançamento já feito")).toBeDefined();
    expect(screen.getByText("Mantém 1 editado à mão")).toBeDefined();
  });

  it("encerrar exige segurar e grava o fim em hoje", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { onSave } = montar();
    // Encerrar mora na própria etapa, depois de Vencimento e Pagamento.
    continuar(3);

    const hold = screen.getByRole("button", { name: /Encerrar esta recorrência/ });
    fireEvent.pointerDown(hold);
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    expect(screen.getByText(/encerra hoje/)).toBeDefined();
    continuar();

    expect(
      screen.getByText("A recorrência deixa de gerar lançamentos depois de hoje"),
    ).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Encerrar recorrência" }));
    });

    expect(onSave.mock.calls[0]?.[0].extras).toMatchObject({ endOn: "2026-11-27" });
    expect(onSave.mock.calls[0]?.[0].scope).toBe("following");
  });

  it("sem nada mudado não chega à prévia", () => {
    montar();
    continuar(4);

    expect(screen.getByRole("alert").textContent).toContain("Nada mudou");
    expect(screen.queryByRole("button", { name: "Salvar ajustes" })).toBeNull();
  });

  it("rejeição da gravação mantém o sheet aberto com o motivo", async () => {
    const { onSave, onClose } = montar();
    onSave.mockRejectedValueOnce(new Error("A série mudou em outra aba"));
    fireEvent.input(screen.getByLabelText(/Valor a partir de/), { target: { value: "12000" } });
    continuar(4);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Salvar ajustes" }));
    });

    expect(screen.getByRole("alert").textContent).toContain("A série mudou em outra aba");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("última ocorrência da série: só o mês pode ser ajustado", () => {
    const encerrada: Recurrence = { ...SERIE, endOn: "2026-11-30" };
    montar({ series: encerrada, rows: [OUT, NOV] });

    expect(screen.queryByRole("radio", { name: "Este e os próximos" })).toBeNull();
    expect(screen.getByLabelText(/Valor de novembro/)).toBeDefined();
  });
});

describe("SeriesSheet: compra parcelada", () => {
  const PARCELADA: Recurrence = {
    ...SERIE,
    description: "Notebook Dell (6x)",
    installments: 6,
    startOn: "2026-09-28",
    endOn: "2027-02-28",
  };

  function montarParcelada() {
    const handlers = montar({ series: PARCELADA });
    return handlers;
  }

  it("chama-se Ajustar parcelas e diz qual parcela é", () => {
    montarParcelada();

    expect(screen.getByText("Ajustar parcelas")).toBeDefined();
    expect(screen.queryByText("Ajustar recorrência")).toBeNull();
    expect(screen.getByText("Notebook Dell (6x) · parcela 3 de 6")).toBeDefined();
  });

  it("não oferece percentual: Reajustar existe, mas só por valor", () => {
    montarParcelada();

    expect(screen.queryByRole("button", { name: "Reajustar por percentual" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Reajustar" }));

    expect(screen.getByLabelText("Valor novo")).toBeDefined();
    expect(screen.queryByRole("radio", { name: "Percentual" })).toBeNull();
    expect(screen.queryByLabelText("Percentual (%)")).toBeNull();
  });

  it("não oferece 'O valor muda todo mês': a parcela é fixa", () => {
    montarParcelada();
    expect(screen.queryByRole("checkbox", { name: /O valor muda todo mês/ })).toBeNull();
  });

  it("Encerrar é uma etapa própria, e a de Vencimento só tem o dia", () => {
    montarParcelada();
    continuar();

    expect(screen.getByText("Vence no dia")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Encerrar as parcelas/ })).toBeNull();

    continuar(2);
    expect(screen.getByRole("button", { name: /Encerrar as parcelas/ })).toBeDefined();
    expect(screen.getByText(/cancela as parcelas que ainda não foram lançadas/)).toBeDefined();
  });

  it("encerrar as parcelas exige segurar e a prévia e o botão falam de parcelas", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { onSave } = montarParcelada();
    continuar(3);

    fireEvent.pointerDown(screen.getByRole("button", { name: /Encerrar as parcelas/ }));
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    continuar();

    expect(
      screen.getByText("As parcelas que faltam deixam de ser lançadas depois de hoje"),
    ).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Encerrar parcelas" }));
    });
    expect(onSave.mock.calls[0]?.[0].scope).toBe("following");
    expect(onSave.mock.calls[0]?.[0].extras).toMatchObject({ endOn: "2026-11-27" });
  });
});
