import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stableEntityIdV1 } from "../../domain/ids/stable-id";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Asset } from "../../domain/model/asset";
import type { Budget } from "../../domain/model/budget";
import type { Category } from "../../domain/model/category";
import type { Debt } from "../../domain/model/debt";
import type { PaymentMethod } from "../../domain/model/payment-method";
import type { Recurrence } from "../../domain/model/recurrence";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import {
  GRAFITE_TODAY,
  grafiteState,
  ONE_OFF_TODAY,
  oneOffState,
} from "../../domain/projections/grafite.fake";
import { listTransactions } from "../../domain/projections/selectors";
import { occurrenceKey } from "../../domain/recurrence/schedule";
import { DashboardPage } from "./dashboard-page";

afterEach(cleanup);

const TODAY = "2026-08-10";

function record(overrides: Partial<Transaction> & { id: string }): Transaction {
  return {
    kind: "expense",
    description: "Mercado",
    amountMinor: 1000,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    occurredOn: TODAY,
    userId: null,
    recurrenceId: null,
    occurrenceKey: null,
    ...ALIVE,
    ...overrides,
  };
}

function stateWith(categories: Category[] = []): AppState {
  return {
    ...EMPTY_APP_STATE,
    categories: Object.fromEntries(categories.map((item) => [item.id, item])),
  };
}

function category(id: string, name: string): Category {
  return { id, name, icon: "house", color: "amber", kind: "expense", ...ALIVE };
}

function budget(categoryId: string, limitMinor: number): Budget {
  return { ...ALIVE, id: `B-${categoryId}`, categoryId, limitMinor };
}

function recurrence(overrides: Partial<Recurrence> & { id: string }): Recurrence {
  return {
    ...ALIVE,
    kind: "expense",
    description: "Aluguel",
    amountMinor: 23_000,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    frequency: "monthly",
    scheduleType: "dayOfMonth",
    scheduleN: 10,
    startOn: "2026-06-10",
    endOn: null,
    active: true,
    ...overrides,
  };
}

/** O sheet aberto com este título. Fechado, o `<dialog>` continua no DOM, então checa `open`. */
function openSheet(name: string): HTMLDialogElement | null {
  const dialogs = Array.from(document.querySelectorAll("dialog"));
  return dialogs.find((item) => item.open && item.getAttribute("aria-label") === name) ?? null;
}

function tap(name: string | RegExp): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("DashboardPage", () => {
  it("chama a tela de Resumo, no título e na região", () => {
    render(<DashboardPage items={[record({ id: "a" })]} state={stateWith()} today={TODAY} />);

    expect(screen.getByRole("heading", { level: 1, name: "Resumo" })).toBeDefined();
    expect(screen.getByRole("region", { name: "Resumo" })).toBeDefined();
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("Quem lançou só aparece com mais de um autor, e nunca na conta comercial", () => {
    const users = {
      A: { ...ALIVE, id: "A", name: "Ana", color: "teal" as const, avatar: null },
      B: { ...ALIVE, id: "B", name: "Bruno", color: "rose" as const, avatar: null },
    };
    const state = { ...stateWith(), users };
    const items = [record({ id: "a", userId: "A" }), record({ id: "b", userId: "B" })];
    const block = () => screen.queryByRole("region", { name: "Quem lançou" });

    const { rerender } = render(<DashboardPage items={items} state={state} today={TODAY} />);
    expect(block()?.textContent).toContain("Ana");
    rerender(<DashboardPage items={items.slice(0, 1)} state={state} today={TODAY} />);
    expect(block()).toBeNull();
    rerender(<DashboardPage items={items} state={state} today={TODAY} business />);
    expect(block()).toBeNull(); // "Sem autor" não conta como segundo autor.
    const orphan = [items[0], record({ id: "c", userId: null })].filter((row) => row !== undefined);
    rerender(<DashboardPage items={orphan} state={state} today={TODAY} />);
    expect(block()).toBeNull();
  });

  it("organiza a tela em três blocos, e o terceiro só existe com algo a caminho", () => {
    render(<DashboardPage items={[record({ id: "a" })]} state={stateWith()} today={TODAY} />);

    expect(screen.getByRole("heading", { level: 2, name: "Como estou" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "Para onde foi" })).toBeDefined();
    // Sem recorrência não há o que vir: um bloco só com título seria ruído.
    expect(screen.queryByRole("heading", { level: 2, name: "O que vem" })).toBeNull();
  });

  it("diz quando não há lançamento nenhum", () => {
    const { container } = render(<DashboardPage items={[]} state={stateWith()} today={TODAY} />);

    expect(screen.getByRole("heading", { name: "O resumo de agosto aparece aqui" })).toBeDefined();
    // Esqueleto tracejado no lugar da ilustração genérica.
    expect(container.querySelector("img")).toBeNull();
  });

  it("com dados nao mostra a ilustracao de vazio", () => {
    const { container } = render(
      <DashboardPage items={[record({ id: "a" })]} state={stateWith()} today={TODAY} />,
    );

    expect(container.querySelector("img")).toBeNull();
  });

  it("anuncia o mês por extenso", () => {
    render(<DashboardPage items={[record({ id: "a" })]} state={stateWith()} today={TODAY} />);

    expect(screen.getByText("agosto de 2026")).toBeDefined();
  });

  it("distingue mês sem despesa de mês sem lançamento", () => {
    // Quem só lançou receita tem um dashboard com números e uma rosca vazia;
    // a linha explica por quê em vez de deixar um buraco na tela.
    render(
      <DashboardPage
        items={[record({ id: "a", kind: "income", amountMinor: 5000 })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.getByText(/Nenhuma despesa em agosto de 2026/)).toBeDefined();
  });

  it("deixa fora do mês o que aconteceu em outro mês, mas mantém nas barras", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 1000, occurredOn: "2026-08-05" }),
          record({ id: "b", amountMinor: 7000, occurredOn: "2026-06-05" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    // Só a despesa de agosto entra no total do mês...
    expect(screen.getByTestId("total-expense").textContent).toContain("10,00");
    expect(screen.getByTestId("total-expense").textContent).not.toContain("70,00");
    // ...mas junho continua na série de seis meses, que agora mora num sheet.
    expect(screen.queryByTestId("bar-expense-2026-06")).toBeNull();
    tap("Últimos 6 meses");
    expect(openSheet("Últimos 6 meses")).not.toBeNull();
    expect(screen.getByTestId("bar-expense-2026-06")).toBeDefined();
  });

  it("chama o saldo de saldo do mês, e não do período", () => {
    render(<DashboardPage items={[record({ id: "a" })]} state={stateWith()} today={TODAY} />);

    expect(screen.getByText("Saldo do mês")).toBeDefined();
  });

  it("diz que não houve movimento em seis meses", () => {
    // Lançamento de 2020 existe, então não é o vazio geral — mas está fora da
    // janela, e a série inteira sai zerada.
    render(
      <DashboardPage
        items={[record({ id: "a", occurredOn: "2020-01-05" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");

    expect(screen.getByText("Sem movimento nos últimos seis meses")).toBeDefined();
  });

  it("os últimos seis meses trazem a sobra média e fecham pelo botão", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", kind: "income", amountMinor: 60_000, occurredOn: "2026-07-02" }),
          record({ id: "b", amountMinor: 30_000, occurredOn: "2026-07-05" }),
          // Agosto é o mês corrente: não entra na média dos fechados.
          record({ id: "c", amountMinor: 99_999, occurredOn: "2026-08-02" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");
    const sheet = within(openSheet("Últimos 6 meses") as HTMLElement);
    // Só julho é fechado e tem dado: (600 − 300) / 1 = 300. Frase curta, sem ponto final.
    expect(sheet.getByText(/^Sobrou em média R\$\s300 por mês nos meses fechados$/u)).toBeDefined();

    fireEvent.click(sheet.getByRole("button", { name: "Fechar" }));
    expect(openSheet("Últimos 6 meses")).toBeNull();
    expect(screen.queryByTestId("bar-income-2026-08")).toBeNull();
  });

  it("a sobra média cobre os meses fechados dos últimos 12, não só os 6 das barras", () => {
    render(
      <DashboardPage
        items={[
          // Dezembro de 2025 abre o histórico: de dezembro a julho são 8 meses fechados.
          record({ id: "a", kind: "income", amountMinor: 80_000, occurredOn: "2025-12-05" }),
          // Agosto é o corrente: põe barra na janela de 6, mas fica fora da média.
          record({ id: "b", amountMinor: 99_999, occurredOn: "2026-08-02" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");
    const sheet = within(openSheet("Últimos 6 meses") as HTMLElement);
    // 800 / 8 = 100, como o hub. Só com as barras (março a julho) daria R$ 0.
    expect(sheet.getByText(/^Sobrou em média R\$\s100 por mês nos meses fechados$/u)).toBeDefined();
    expect(screen.queryByTestId("bar-income-2025-12")).toBeNull();
  });

  it("a média diz que faltou quando os meses fechados gastaram mais que entrou", () => {
    render(
      <DashboardPage
        items={[record({ id: "b", amountMinor: 30_000, occurredOn: "2026-07-05" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");
    const sheet = within(openSheet("Últimos 6 meses") as HTMLElement);
    expect(sheet.getByText(/^Faltou em média R\$\s300 por mês nos meses fechados$/u)).toBeDefined();
  });

  it("o histórico tem uma entrada só: a linha do card, sem o ícone ao lado do seletor (RES-8)", () => {
    render(
      <DashboardPage
        items={[record({ id: "a", amountMinor: 30_000, occurredOn: "2026-07-05" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.queryByRole("button", { name: "Histórico dos meses" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Últimos 6 meses" })).toHaveLength(1);
  });

  it("mês sem lançamento mostra '—' e 'sem lançamentos', não 'R$ 0,00 sobrou'", () => {
    render(
      <DashboardPage
        items={[record({ id: "a", amountMinor: 30_000, occurredOn: "2026-07-05" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");
    const sheet = openSheet("Últimos 6 meses") as HTMLElement;
    const june = within(within(sheet).getByTestId("bar-row-2026-06"));
    expect(june.getByText("—")).toBeDefined();
    expect(june.getByText("sem lançamentos")).toBeDefined();
    expect(june.queryByText(/sobrou|faltou/)).toBeNull();
    expect(june.queryByRole("button")).toBeNull();
    // Mês com dado segue como era.
    const july = within(within(sheet).getByTestId("bar-row-2026-07"));
    expect(july.getByText("faltou")).toBeDefined();
  });

  it("tocar nas barras mostra receita e despesa do mês, e tocar de novo esconde", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", kind: "income", amountMinor: 60_000, occurredOn: "2026-07-02" }),
          record({ id: "b", amountMinor: 30_000, occurredOn: "2026-07-05" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");
    const sheet = within(openSheet("Últimos 6 meses") as HTMLElement);
    expect(sheet.queryByTestId("bar-detail-2026-07")).toBeNull();

    fireEvent.click(sheet.getByTestId("bar-pick-2026-07"));
    const detail = sheet.getByTestId("bar-detail-2026-07").textContent ?? "";
    expect(detail).toMatch(/Receita R\$\s600,00/u);
    expect(detail).toMatch(/Despesa R\$\s300,00/u);

    fireEvent.click(sheet.getByTestId("bar-pick-2026-07"));
    expect(sheet.queryByTestId("bar-detail-2026-07")).toBeNull();
  });

  it("sem mês fechado a série não mostra média", () => {
    render(
      <DashboardPage
        items={[record({ id: "a", kind: "income", amountMinor: 60_000, occurredOn: "2026-08-02" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    tap("Últimos 6 meses");
    const sheet = within(openSheet("Últimos 6 meses") as HTMLElement);
    expect(sheet.getByText("Ainda não há mês fechado")).toBeDefined();
    expect(sheet.queryByText(/em média/)).toBeNull();
  });

  it("marca o saldo do mês em vermelho quando fecha negativo", () => {
    // A única cor com significado nesta tela. Sem teste, uma refatoração de
    // classes a apagaria sem nada acusar.
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 9000 }),
          record({ id: "b", kind: "income", amountMinor: 1000 }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    const saldo = screen.getByTestId("dashboard-balance");

    expect(saldo.className).toContain("text-expense-fg");
    expect(saldo.textContent).toContain("80,00");
  });

  it("não pinta o saldo quando o mês fecha positivo", () => {
    render(
      <DashboardPage
        items={[record({ id: "a", kind: "income", amountMinor: 5000 })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.getByTestId("dashboard-balance").className).not.toContain("text-expense-fg");
  });

  it("mostra os vazios do mês e da série juntos quando o histórico está fora da janela", () => {
    // Decisão registrada, não acidente: as duas frases falam de recortes
    // diferentes e nenhuma cede lugar para a outra.
    render(
      <DashboardPage
        items={[record({ id: "a", occurredOn: "2020-01-05" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.getByText(/Nenhuma despesa em agosto de 2026/)).toBeDefined();
    expect(screen.getByText(/0 lançamentos no mês/)).toBeDefined();
    // Sem despesa no mês não há calendário para abrir; a série continua alcançável.
    expect(screen.queryByRole("button", { name: "Saídas por dia" })).toBeNull();
    tap("Últimos 6 meses");
    expect(screen.getByText("Sem movimento nos últimos seis meses")).toBeDefined();
  });

  it("conta lançamento datado para frente, desde que no mês corrente", () => {
    // O recorte é por prefixo de mês, não uma comparação com hoje: uma conta
    // agendada para o dia 28 já pesa no mês em que vai ser paga.
    render(
      <DashboardPage
        items={[record({ id: "a", amountMinor: 4000, occurredOn: "2026-08-28" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.getByTestId("total-expense").textContent).toContain("40,00");
  });

  describe("chip Parcial e lançamento com data futura", () => {
    it("com lançamentos datados para frente, o chip diz quanto deles está nos totais", () => {
      render(
        <DashboardPage
          items={[
            record({ id: "a", amountMinor: 4000, occurredOn: "2026-08-05" }),
            record({ id: "b", amountMinor: 4000, occurredOn: "2026-08-12" }),
            record({ id: "c", kind: "income", amountMinor: 2560, occurredOn: "2026-08-20" }),
          ]}
          state={stateWith()}
          today={TODAY}
        />,
      );

      // Soma em módulo de receita e despesa futuras, como o hub: 40,00 + 25,60.
      expect(screen.getByTestId("partial-chip").textContent).toMatch(
        /^Inclui R\$\s65,60 com data futura$/u,
      );
      // Os totais não mudaram: continuam sendo o mês inteiro.
      expect(screen.getByTestId("total-expense").textContent).toContain("80,00");
    });

    it("sem nada à frente continua 'Parcial · até D mmm'", () => {
      render(
        <DashboardPage
          items={[record({ id: "a", amountMinor: 4000, occurredOn: "2026-08-05" })]}
          state={stateWith()}
          today={TODAY}
        />,
      );
      expect(screen.getByTestId("partial-chip").textContent).toBe("Parcial · até 10 ago");
    });

    it("transferência datada para frente não conta nos totais e não vira aviso", () => {
      render(
        <DashboardPage
          items={[
            record({ id: "a", amountMinor: 4000, occurredOn: "2026-08-05" }),
            record({
              id: "t",
              amountMinor: 9000,
              occurredOn: "2026-08-20",
              reportState: "transfer",
            }),
          ]}
          state={stateWith()}
          today={TODAY}
        />,
      );
      expect(screen.getByTestId("partial-chip").textContent).toBe("Parcial · até 10 ago");
    });

    it("mês fechado não leva chip, mesmo com lançamento datado depois do mês", () => {
      render(
        <DashboardPage
          items={[
            record({ id: "a", amountMinor: 4000, occurredOn: "2026-07-05" }),
            record({ id: "b", amountMinor: 4000, occurredOn: "2026-08-12" }),
          ]}
          state={stateWith()}
          today={TODAY}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
      expect(screen.queryByTestId("partial-chip")).toBeNull();
    });
  });

  it("o seletor de mês recalcula os cards e não anda para o futuro", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 1000, occurredOn: "2026-08-05" }),
          record({ id: "b", amountMinor: 7000, occurredOn: "2026-07-05" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.getByRole("button", { name: "Próximo mês" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));

    expect(screen.getByText("julho de 2026")).toBeDefined();
    expect(screen.getByTestId("total-expense").textContent).toContain("70,00");
  });

  it("num mês fechado compara o saldo com o seu normal", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", kind: "income", amountMinor: 50_000, occurredOn: "2026-07-02" }),
          record({ id: "b", kind: "income", amountMinor: 8800, occurredOn: "2026-06-02" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));

    // Só junho é referência (o primeiro lançamento é de junho): 500 − 88 = 412.
    expect(screen.getByText(/412,00 a mais que o seu normal/).className).toContain(
      "text-income-fg",
    );
  });

  it("no mês corrente o saldo não compara: parcial contra mês inteiro engana", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", kind: "income", amountMinor: 50_000, occurredOn: "2026-08-02" }),
          record({ id: "b", kind: "income", amountMinor: 8800, occurredOn: "2026-07-02" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.queryByText(/que o seu normal/)).toBeNull();
    expect(screen.queryByText(/a (mais|menos) que/)).toBeNull();
  });

  it("o ritmo compara com o mês anterior no mesmo dia", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 9200, occurredOn: "2026-08-03" }),
          record({ id: "b", amountMinor: 10_000, occurredOn: "2026-07-04" }),
          record({ id: "c", amountMinor: 99_999, occurredOn: "2026-07-25" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    // Julho até o dia 10 tem só R$ 100,00 (o de 99.999 é do dia 25): 92 contra 100 = 8% abaixo.
    expect(screen.getByTestId("pace-sentence").textContent).toMatch(
      /^R\$\s92,00 até o dia 10 — 8% abaixo de julho$/u,
    );
    expect(screen.getByText(/8% abaixo/).className).toContain("text-income-fg");
    expect(screen.getByText("Até hoje, dia 10")).toBeDefined();
    expect(screen.getByText("Julho, no dia 10")).toBeDefined();
    expect(screen.getByTestId("pace-chip").getAttribute("data-text")).toBe("8% abaixo de julho");
    expect(screen.getByText("mesmo dia do mês")).toBeDefined();
    expect(screen.getByTestId("pace-previous")).toBeDefined();
    // Legenda: mês escolhido, mês anterior (sem previsão: Agosto ainda tem poucos dias).
    expect(screen.getByText("Agosto")).toBeDefined();
    expect(screen.getByText("Julho")).toBeDefined();
  });

  it("dia 31 contra fevereiro: o tile do mês anterior usa o último dia dele", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 5000, occurredOn: "2026-03-05" }),
          record({ id: "b", amountMinor: 10_000, occurredOn: "2026-02-04" }),
        ]}
        state={stateWith()}
        today="2026-03-31"
      />,
    );
    expect(screen.getByText("Fevereiro, no dia 28")).toBeDefined();
    expect(screen.queryByText(/no dia 31$/)).toBe(null);
  });

  it("mês fechado compara o mês inteiro e não diz 'mesmo dia do mês'", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 5000, occurredOn: "2026-07-05" }),
          record({ id: "b", amountMinor: 10_000, occurredOn: "2026-06-04" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getByText("Junho, no mês")).toBeDefined();
    expect(screen.queryByText("mesmo dia do mês")).toBe(null);
  });

  it("fixture grafite: acima do mês anterior, em atenção", () => {
    const state = grafiteState();
    render(<DashboardPage items={listTransactions(state)} state={state} today={GRAFITE_TODAY} />);

    expect(screen.getByTestId("pace-sentence").textContent).toMatch(
      /^R\$\s3\.113,41 até o dia 19 — 15% acima de outubro$/u,
    );
    // Acima do mês anterior é atenção, não erro: `warning`, não `expense-fg`.
    expect(screen.getByText("15% acima").className).toContain("text-warning");
  });

  describe("previsão, fechar no zero e taxa de poupança (fixture grafite)", () => {
    function renderGrafite(today = GRAFITE_TODAY) {
      const state = grafiteState();
      render(<DashboardPage items={listTransactions(state)} state={state} today={today} />);
    }

    it("no lugar da comparação, diz quanto vai faltar no fim do mês, em atenção", () => {
      renderGrafite();
      const line = screen.getByTestId("forecast-line");
      expect(line.textContent).toMatch(
        /^Vão faltar ~R\$\s960 no fim do mês, se continuar no ritmo atual$/u,
      );
      expect(line.className).toContain("text-warning");
    });

    it("sem gasto único a frase não ganha complemento", () => {
      renderGrafite();
      expect(screen.getByTestId("forecast-line").textContent).not.toContain("gastos únicos");
      expect(screen.getByTestId("zero-box").textContent).not.toContain("gastos únicos");
    });

    it("taxa de poupança do mês (sem prometer corte em hoje), o alvo e a taxa no ritmo atual", () => {
      renderGrafite();
      expect(screen.getByTestId("savings-rate").textContent).toBe(
        "Taxa de poupança 11% no mês · alvo: 20% da renda",
      );
      expect(screen.getByTestId("savings-pace").textContent).toBe(
        "No ritmo atual você gastaria 27% a mais do que ganha",
      );
    });

    it("taxa positiva no ritmo atual: 'guardaria N% do que ganha', sem sinal", () => {
      const state = oneOffState();
      render(<DashboardPage items={listTransactions(state)} state={state} today={ONE_OFF_TODAY} />);
      // Sobra 162311 de 600000: round(27,05) = 27%.
      expect(screen.getByTestId("savings-pace").textContent).toBe(
        "No ritmo atual você guardaria 27% do que ganha",
      );
    });

    it("aluguel e mensalidade avulsos não geram 'vão faltar': a frase diz o que ficou de fora", () => {
      const state = oneOffState();
      render(<DashboardPage items={listTransactions(state)} state={state} today={ONE_OFF_TODAY} />);
      const line = screen.getByTestId("forecast-line");
      expect(line.textContent).not.toContain("Vão faltar");
      expect(line.textContent).toMatch(
        /^Vão sobrar ~R\$\s1\.620 no fim do mês, se continuar no ritmo atual \(sem contar R\$\s3\.099 de gastos únicos\)$/u,
      );
      // A despesa lançada continua com tudo.
      expect(screen.getByTestId("total-expense").textContent).toMatch(/3\.470,00/u);
      // O fechar no zero usa a média sem os únicos.
      expect(screen.getByTestId("zero-box").textContent).toMatch(
        /~R\$\s41 por dia no gasto do dia a dia \(avulso, sem os gastos únicos\)/u,
      );
    });

    it("o líquido das reservas: Voltou das reservas, com centavos como no Início", () => {
      renderGrafite();
      expect(screen.getByTestId("reserves-line").textContent).toMatch(
        /^Voltou das reservas: R\$\s200,00$/u,
      );
    });

    it("fechar no zero com piso em reais e a média avulsa", () => {
      renderGrafite();
      const box = screen.getByTestId("zero-box").textContent ?? "";
      expect(box).toMatch(/Para fechar no zero: ~R\$\s30 por dia até o dia 30/u);
      expect(box).toMatch(
        /Sua média até aqui: ~R\$\s118 por dia no gasto do dia a dia \(avulso\)/u,
      );
    });

    it("o gráfico do ritmo prolonga a previsão tracejada até o fim do mês", () => {
      renderGrafite();
      expect(screen.getByTestId("pace-forecast")).toBeDefined();
      expect(screen.getByText("previsão")).toBeDefined();
    });

    it("até o dia 5 não há previsão: fica o ritmo", () => {
      renderGrafite("2026-11-05");
      expect(screen.queryByTestId("forecast-line")).toBeNull();
      expect(screen.queryByTestId("zero-box")).toBeNull();
      expect(screen.queryByTestId("savings-pace")).toBeNull();
      expect(screen.queryByTestId("pace-forecast")).toBeNull();
      expect(screen.getByTestId("pace-sentence")).toBeDefined();
    });

    it("mês fechado: taxa do mês, sem previsão nem fechar no zero", () => {
      renderGrafite();
      fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
      expect(screen.getByTestId("savings-rate").textContent).toBe(
        "Taxa de poupança 28% no mês · alvo: 20% da renda",
      );
      expect(screen.queryByTestId("forecast-line")).toBeNull();
      expect(screen.queryByTestId("zero-box")).toBeNull();
      expect(screen.queryByTestId("savings-pace")).toBeNull();
    });

    it("para onde foi: fixos e variáveis do mês e Compras acima do normal", () => {
      renderGrafite();
      expect(screen.getByTestId("fixed-variable").textContent).toMatch(
        /^R\$\s876 fixos · R\$\s2\.237 variáveis$/u,
      );
      const marks = screen.getAllByTestId("above-normal");
      expect(marks.map((mark) => mark.textContent)).toEqual(["↑ 38% do normal"]);
      expect(screen.getByTestId("category-row-CAT-COMPRAS").textContent).toContain(
        "↑ 38% do normal",
      );
    });

    it("próximas saídas: a fatura vem antes das recorrentes, aberta com til e % da renda", () => {
      renderGrafite();
      const card = screen.getByRole("region", { name: "Próximas saídas" });
      const rows = card.querySelectorAll("li");
      expect(rows[0]?.getAttribute("data-testid")).toBe("upcoming-invoice");
      expect(rows[0]?.textContent).toContain("Fatura Mercado Pago");
      expect(screen.getByTestId("invoice-when").textContent).toBe(
        "vence ter, 8 dez · em 19 dias · fatura aberta",
      );
      expect(screen.getByTestId("invoice-amount").textContent).toMatch(
        /^aproximadamente ~R\$\s515,15$/u,
      );
      const note = screen.getByTestId("invoice-note");
      expect(note.textContent).toBe(
        "15% da renda. Já está nas despesas: é o dinheiro que precisa estar na conta no vencimento.",
      );
      // 15% não passa de 30%: sem atenção.
      expect(note.querySelector(".text-warning")).toBeNull();
      // 1 fatura + 8 recorrentes em (19/11, 19/12]: Cadeira 21/11, Prime, Meli+, Mesada, Salário,
      // Contas, Spotify e Claude code de dezembro.
      expect(within(card).getByRole("button", { name: "Ver todas as 9" })).toBeDefined();
    });

    it("fatura fechada vai sem til; acima de 30% da renda a porcentagem fica em atenção", () => {
      const nubank: PaymentMethod = {
        ...ALIVE,
        id: "NU",
        name: "Nubank",
        icon: "credit-card",
        color: "violet",
        kind: "credit",
        bank: "Nubank",
        closingDay: 5,
        dueDay: 20,
      };
      const salary = recurrence({
        id: "SAL",
        kind: "income",
        amountMinor: 100_000,
        scheduleN: 5,
        startOn: "2026-06-05",
      });
      const state: AppState = {
        ...stateWith(),
        paymentMethods: { NU: nubank },
        recurrences: { SAL: salary },
      };
      const items = [
        record({ id: "a", amountMinor: 50_000, occurredOn: "2026-08-03", paymentMethodId: "NU" }),
      ];
      state.transactions = { a: items[0] as Transaction };
      render(<DashboardPage items={items} state={state} today={TODAY} />);

      expect(screen.getByTestId("invoice-when").textContent).toBe(
        "vence qui, 20 ago · em 10 dias · fatura fechada",
      );
      expect(screen.getByTestId("invoice-amount").textContent).toMatch(/^R\$\s500,00$/u);
      expect(screen.getByText("50% da renda.").className).toContain("text-warning");
    });

    it("a fatura nunca soma: despesas do mês continuam R$ 3.113,41", () => {
      renderGrafite();
      expect(screen.getByTestId("total-expense").textContent).toMatch(/^R\$\s3\.113,41$/u);
    });

    it("livre em dezembro: 25% da renda fixa já comprometido, com as marcas de 50% e 70%", () => {
      renderGrafite();
      expect(screen.getByTestId("free-money-expense").textContent).toMatch(
        /^R\$\s876,00 já comprometido · 25% da renda fixa$/u,
      );
      expect(screen.getByTestId("committed-mark-50")).toBeDefined();
      expect(screen.getByTestId("committed-mark-70")).toBeDefined();
    });

    it("sem receita no mês não mostra taxa", () => {
      render(
        <DashboardPage
          items={[record({ id: "a", amountMinor: 9200, occurredOn: "2026-08-03" })]}
          state={stateWith()}
          today={TODAY}
        />,
      );
      expect(screen.queryByTestId("savings-rate")).toBeNull();
    });
  });

  it("num mês fechado o ritmo fala do mês inteiro", () => {
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 9200, occurredOn: "2026-07-03" }),
          record({ id: "b", amountMinor: 9200, occurredOn: "2026-06-04" }),
        ]}
        state={stateWith()}
        today={TODAY}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));

    expect(screen.getByTestId("pace-sentence").textContent).toMatch(
      /^R\$\s92,00 no mês — igual a junho$/u,
    );
  });

  it("sem mês de referência o ritmo não compara nem desenha o normal", () => {
    render(
      <DashboardPage
        items={[record({ id: "a", amountMinor: 9200, occurredOn: "2026-08-03" })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.getByTestId("pace-sentence").textContent).toMatch(/^R\$\s92,00 até o dia 10$/u);
    expect(screen.queryByTestId("pace-previous")).toBeNull();
    expect(screen.queryByText(/no dia 10$/)).toBeNull();
    expect(screen.getByRole("img", { name: "Gasto acumulado por dia" })).toBeDefined();
  });

  it("sem despesa no mês o ritmo não aparece", () => {
    render(
      <DashboardPage
        items={[record({ id: "a", kind: "income", amountMinor: 5000 })]}
        state={stateWith()}
        today={TODAY}
      />,
    );

    expect(screen.queryByTestId("pace-sentence")).toBeNull();
  });

  it("para onde foi lista as categorias com a parte de cada uma", () => {
    const casa: Category = {
      id: "casa",
      name: "Moradia",
      icon: "house",
      color: "amber",
      kind: "expense",
      ...ALIVE,
    };
    render(
      <DashboardPage
        items={[
          record({ id: "a", amountMinor: 7500, categoryId: "casa" }),
          record({ id: "b", amountMinor: 2500 }),
        ]}
        state={stateWith([casa])}
        today={TODAY}
      />,
    );

    expect(screen.getByText("2 categorias")).toBeDefined();
    expect(screen.getByText("Sem categoria")).toBeDefined();
    // Só o valor à direita: a fatia do mês ("75%") fica no sheet "Todas as categorias".
    expect(screen.queryByText("75%")).toBeNull();
    // Duas linhas cabem inteiras: não há o que "ver todas".
    expect(screen.queryByRole("button", { name: /Ver todas/ })).toBeNull();
  });

  describe("para onde foi", () => {
    // Sete categorias, de 70 a 10 reais; G é a menor e fica fora das cinco.
    const names = ["A", "B", "C", "D", "E", "F", "G"];
    const cats = names.map((id) => category(id, `Cat ${id}`));
    const spend = names.map((id, index) =>
      record({ id: `t-${id}`, categoryId: id, amountMinor: (7 - index) * 1000 }),
    );
    const withBudgets = (...budgets: Budget[]): AppState => ({
      ...stateWith(cats),
      budgets: Object.fromEntries(budgets.map((row) => [row.id, row])),
    });
    const rows = () =>
      within(screen.getByRole("region", { name: "Para onde foi" }))
        .getAllByRole("listitem")
        .map((item) => item.getAttribute("data-testid"));

    it("mostra as cinco maiores e abre a lista inteira em um toque", () => {
      render(<DashboardPage items={spend} state={stateWith(cats)} today={TODAY} />);

      expect(screen.getByText("7 categorias")).toBeDefined();
      expect(rows()).toEqual(["A", "B", "C", "D", "E"].map((id) => `category-row-${id}`));

      tap("Ver todas as 7");
      const sheet = within(openSheet("Todas as categorias") as HTMLElement);
      expect(sheet.getAllByRole("listitem")).toHaveLength(7);
      expect(sheet.getByText("Cat G")).toBeDefined();
    });

    describe("links do rodapé (#171)", () => {
      const footer = (name: string) =>
        screen.getByRole("button", { name }).parentElement as HTMLElement;

      it("com dois links: largura pelo conteúdo, quebra de linha e rótulos inteiros", () => {
        render(
          <DashboardPage
            items={spend}
            state={withBudgets(budget("A", 100_000))}
            today={TODAY}
            onOpenBudgets={() => {}}
          />,
        );

        const links = footer("Ver todas as 7");
        expect(links.className).toContain("flex-wrap");
        // Duas colunas fixas cortavam o rótulo ("Ver todas a…", "Ver orçame…").
        expect(links.className).not.toContain("grid");
        expect(
          within(links)
            .getAllByRole("button")
            .map((b) => b.textContent),
        ).toEqual(["Ver todas as 7", "Ver orçamento"]);
      });

      it("um link sozinho ocupa o lugar natural, sem coluna vazia", () => {
        render(<DashboardPage items={spend} state={stateWith(cats)} today={TODAY} />);

        const links = footer("Ver todas as 7");
        expect(links.className).toContain("flex-wrap");
        expect(links.querySelectorAll("button")).toHaveLength(1);
        // Nada de `<span />` segurando a coluna da esquerda.
        expect(links.children).toHaveLength(1);
      });

      it("só 'Ver orçamento' (mês sem excesso de categorias) também fica à esquerda", () => {
        render(
          <DashboardPage
            items={[record({ id: "a", categoryId: "A", amountMinor: 5000 })]}
            state={withBudgets(budget("A", 100_000))}
            today={TODAY}
            onOpenBudgets={() => {}}
          />,
        );

        const links = footer("Ver orçamento");
        expect(links.children).toHaveLength(1);
        expect(links.className).toContain("flex-wrap");
      });
    });

    it("categoria fora das cinco entra quando a limite está em atenção ou estourada", () => {
      // G gastou 10 de um limite de 11 (90%): atenção. F tem meta folgada e fica de fora.
      render(
        <DashboardPage
          items={spend}
          state={withBudgets(budget("G", 1100), budget("F", 100_000))}
          today={TODAY}
        />,
      );

      expect(rows()).toEqual(["A", "B", "C", "D", "E", "G"].map((id) => `category-row-${id}`));
      expect(screen.getByRole("button", { name: "Ver todas as 7" })).toBeDefined();
    });

    it("a limite vira traço de limite e legenda na linha da categoria", () => {
      // B: 60 de 50 (estourou). C: 50 de 60 (83%, atenção). D: 40 de 400 (10%).
      render(
        <DashboardPage
          items={spend}
          state={withBudgets(budget("B", 5000), budget("C", 6000), budget("D", 40_000))}
          today={TODAY}
        />,
      );
      const over = within(screen.getByTestId("category-row-B"));
      const warning = within(screen.getByTestId("category-row-C"));
      const plain = within(screen.getByTestId("category-row-A"));

      expect(over.getByText("120% · passou do limite").className).toContain("text-warning");
      expect(over.getByTestId("category-fill").className).toContain("bg-expense");
      expect(warning.getByText("83% · perto do limite").className).toContain("text-warning-fg");
      expect(warning.getByTestId("category-fill").className).toContain("bg-warning");
      // Sem meta: barra neutra, sem traço, e a legenda é a fatia do total.
      expect(plain.getByTestId("category-fill").className).toContain("bg-chart-neutral");
      expect(plain.queryByTestId("category-limit")).toBeNull();
      expect(plain.queryByRole("progressbar")).toBeNull();
      // A fatia do total não aparece na linha: só o valor, e a porcentagem é a da meta.
      expect(plain.queryByText("25%")).toBeNull();
      expect(plain.getByText(/R\$\s70,00/u)).toBeDefined();
    });

    it("o traço do limite ganha uma legenda, e só quando alguma categoria tem limite (RES-10)", () => {
      const { unmount } = render(
        <DashboardPage items={spend} state={withBudgets(budget("B", 5000))} today={TODAY} />,
      );
      expect(screen.getByTestId("limit-legend").textContent).toBe(
        "O traço na barra marca o limite da categoria",
      );
      unmount();

      render(<DashboardPage items={spend} state={withBudgets()} today={TODAY} />);
      expect(screen.queryByTestId("limit-legend")).toBeNull();
    });

    it("a fatia do mês fica no sheet 'Todas as categorias'", () => {
      render(<DashboardPage items={spend} state={withBudgets()} today={TODAY} />);

      tap("Ver todas as 7");
      const sheet = within(openSheet("Todas as categorias") as HTMLElement);
      // A: 7 de 28 mil → 25,0% do mês.
      expect(sheet.getByText(/25,0% do mês/u)).toBeDefined();
    });

    const block = () => screen.getByRole("region", { name: "Para onde foi" });
    const widthOf = (id: string, scope: HTMLElement = block()) =>
      within(within(scope).getByTestId(`category-row-${id}`)).getByTestId("category-fill").style
        .width;
    const limitOf = (id: string) =>
      within(within(block()).getByTestId(`category-row-${id}`)).getByTestId("category-limit").style
        .left;
    const SALARY = "01J9F3K2M7QX8YB4TVWZ0DCEH1";
    /** Estado com uma entrada recorrente mensal no dia 10, desde junho de 2026. */
    const withSalary = (amountMinor: number, ...budgets: Budget[]): AppState => {
      const salary = recurrence({
        id: SALARY,
        kind: "income",
        description: "Salário",
        amountMinor,
      });
      return { ...withBudgets(...budgets), recurrences: { [salary.id]: salary } };
    };

    it("a escala das barras é a entrada recorrente do mês", () => {
      // Salário de 1.000: A (70) ocupa 7% da renda; o limite de B (50) fica em 5%
      // e o de D (400) em 40%, mesmo sendo o maior número entre as linhas.
      render(
        <DashboardPage
          items={spend}
          state={withSalary(100_000, budget("D", 40_000), budget("B", 5000))}
          today={TODAY}
        />,
      );

      expect(widthOf("A")).toBe("7%");
      expect(widthOf("D")).toBe("4%");
      expect(limitOf("D")).toBe("40%");
      expect(limitOf("B")).toBe("5%");
    });

    it("categoria miúda perto da renda mantém o piso de 2% da barra", () => {
      // E gastou 30 de uma renda de 10.000: 0,3% sumiria do trilho.
      render(<DashboardPage items={spend} state={withSalary(1_000_000)} today={TODAY} />);

      expect(widthOf("E")).toBe("2%");
    });

    it("o sheet de todas as categorias lista todas, com a fatia do mês e sem barra", () => {
      render(<DashboardPage items={spend} state={withSalary(100_000)} today={TODAY} />);

      tap("Ver todas as 7");
      const sheet = within(openSheet("Todas as categorias") as HTMLElement);
      // A prancha não desenha barra na lista inteira: a fatia vem escrita na linha.
      expect(sheet.queryAllByTestId("category-fill")).toHaveLength(0);
      expect(sheet.getByTestId("category-row-A").textContent).toMatch(/% do mês/u);
      expect(sheet.getByTestId("category-row-G")).toBeDefined();
    });

    it("a escala é a entrada recorrente do mês selecionado, não a de hoje", () => {
      // Julho já materializado com outro valor (2.000): a barra de julho mede contra ele.
      // Id e chave determinísticos, como a materialização grava: é por eles que a
      // projeção sabe que julho já tem linha e não soma a regra por cima.
      const key = occurrenceKey(SALARY, "2026-07");
      const july = record({
        id: stableEntityIdV1(key),
        kind: "income",
        amountMinor: 200_000,
        occurredOn: "2026-07-10",
        recurrenceId: SALARY,
        occurrenceKey: key,
      });
      const julySpend = record({
        id: "t-jul",
        categoryId: "A",
        amountMinor: 10_000,
        occurredOn: "2026-07-15",
      });
      render(
        <DashboardPage
          items={[...spend, july, julySpend]}
          state={{ ...withSalary(100_000), transactions: { [july.id]: july } }}
          today={TODAY}
        />,
      );

      tap("Mês anterior");
      expect(widthOf("A")).toBe("5%");
    });

    it("gasto ou limite acima da entrada recorrente trava em 100%, sem vazar do trilho", () => {
      // Renda fixa de 50: A (70) e o limite de D (400) passam dela.
      render(
        <DashboardPage
          items={spend}
          state={withSalary(5000, budget("D", 40_000), budget("B", 5000))}
          today={TODAY}
        />,
      );

      expect(widthOf("A")).toBe("100%");
      expect(limitOf("D")).toBe("100%");
      expect(limitOf("B")).toBe("100%");
      expect(widthOf("E")).toBe("60%");
    });

    it("sem entrada recorrente no mês, a escala é o maior gasto ou o maior limite mostrado", () => {
      // O limite de D (400) é o maior número entre as linhas: ele vira os 100%.
      render(
        <DashboardPage
          items={spend}
          state={withBudgets(budget("D", 40_000), budget("B", 5000))}
          today={TODAY}
        />,
      );

      expect(widthOf("A")).toBe("17.5%");
      expect(widthOf("D")).toBe("10%");
      expect(limitOf("D")).toBe("100%");
      expect(limitOf("B")).toBe("12.5%");
    });

    it("saída recorrente sozinha não vira escala", () => {
      const rent = recurrence({ id: "01J9F3K2M7QX8YB4TVWZ0DCEH2" });
      render(
        <DashboardPage
          items={spend}
          state={{ ...stateWith(cats), recurrences: { [rent.id]: rent } }}
          today={TODAY}
        />,
      );

      expect(widthOf("A")).toBe("100%");
    });

    it("a barra de limite fala só em porcentagem, como a BudgetBar", () => {
      render(
        <DashboardPage
          items={spend}
          state={withBudgets(budget("B", 5000), budget("C", 6000))}
          today={TODAY}
        />,
      );

      const over = screen.getByRole("progressbar", { name: "Limite de Cat B" });
      expect(over.getAttribute("aria-valuetext")).toBe("Passou do limite: 120% usado");
      expect(over.getAttribute("aria-valuenow")).toBe("100");
      expect(
        screen.getByRole("progressbar", { name: "Limite de Cat C" }).getAttribute("aria-valuetext"),
      ).toBe("83% do limite usada");
    });

    it("leva ao orçamento quando há limite e para onde ir", () => {
      const onOpen = vi.fn();
      const view = render(
        <DashboardPage
          items={spend}
          state={withBudgets(budget("B", 5000))}
          today={TODAY}
          onOpenBudgets={onOpen}
        />,
      );

      tap("Ver orçamento");
      expect(onOpen).toHaveBeenCalledTimes(1);

      view.rerender(
        <DashboardPage
          items={spend}
          state={stateWith(cats)}
          today={TODAY}
          onOpenBudgets={onOpen}
        />,
      );
      expect(screen.queryByRole("button", { name: "Ver orçamento" })).toBeNull();
    });
  });

  describe("cashback", () => {
    const card: PaymentMethod = {
      ...ALIVE,
      id: "pm",
      name: "Cartão",
      icon: "credit-card",
      color: "sky",
      kind: "credit",
    };
    const state: AppState = { ...stateWith(), paymentMethods: { pm: card } };

    it("some quando o total do mês é zero, mesmo com compra no cartão", () => {
      render(
        <DashboardPage
          items={[record({ id: "a", paymentMethodId: "pm" })]}
          state={state}
          today={TODAY}
        />,
      );

      expect(screen.queryByTestId("cashback-line")).toBeNull();
      expect(screen.queryByText(/cashback/)).toBeNull();
    });

    it("com cashback, é uma linha de texto no fim do card do saldo", () => {
      render(
        <DashboardPage
          items={[
            record({ id: "a", paymentMethodId: "pm", cashbackMinor: 1230 }),
            record({ id: "b", paymentMethodId: "pm" }),
          ]}
          state={state}
          today={TODAY}
        />,
      );

      const line = within(screen.getByRole("region", { name: "Saldo do mês" })).getByTestId(
        "cashback-line",
      );
      expect(line.textContent).toMatch(/^R\$\s12,30 de cashback · 2 compras no crédito e débito$/u);
    });
  });

  describe("mapa de calor", () => {
    const month = [
      record({ id: "a", occurredOn: "2026-08-03", amountMinor: 10_000 }),
      record({ id: "b", occurredOn: "2026-08-03", amountMinor: 20_000, description: "Feira" }),
      record({ id: "c", occurredOn: "2026-08-05", amountMinor: 5_000 }),
      record({ id: "t", occurredOn: "2026-08-06", amountMinor: 99_000, reportState: "transfer" }),
    ];

    it("mora num sheet: a página não carrega o calendário até pedirem", () => {
      render(<DashboardPage items={month} state={stateWith()} today={TODAY} />);

      expect(screen.queryByTestId("heat-day-3")).toBeNull();
      tap("Saídas por dia");
      expect(openSheet("Saídas por dia")).not.toBeNull();
      expect(screen.getByTestId("heat-day-3")).toBeDefined();
    });

    it("mostra a intensidade e os tres numeros de apoio", () => {
      render(<DashboardPage items={month} state={stateWith()} today={TODAY} />);
      tap("Saídas por dia");

      expect(screen.getByTestId("heat-day-3").getAttribute("data-level")).toBe("4");
      expect(screen.getByTestId("heat-day-5").getAttribute("data-level")).toBe("1");
      // A transferência não conta: o dia 6 fica sem saída.
      expect(screen.getByTestId("heat-day-6").getAttribute("data-level")).toBe("0");
      // Até o dia 10: 350 / 10 = 35 por dia; saídas em 2 dias, 8 sem saída.
      expect(screen.getByTestId("heat-average").textContent).toContain("35");
      expect(screen.getByTestId("heat-peak").textContent).toContain("300");
      expect(screen.getByTestId("heat-empty").textContent).toBe("8");
    });

    it("dia futuro é só contorno, diferente do dia passado sem saída (RES-9)", () => {
      render(<DashboardPage items={month} state={stateWith()} today={TODAY} />);
      tap("Saídas por dia");

      const past = screen.getByTestId("heat-day-6"); // passado, sem saída
      const future = screen.getByTestId("heat-day-20");
      expect(past.className).toContain("bg-surface-2");
      expect(past.getAttribute("data-future")).toBeNull();
      expect(future.getAttribute("data-future")).toBe("true");
      expect(future.className).not.toContain("bg-surface-2");
      expect(future.className).toContain("inset_0_0_0_1px");
      // Hoje não é futuro.
      expect(screen.getByTestId("heat-day-10").getAttribute("data-future")).toBeNull();
      expect(future.getAttribute("aria-label")).toBe("Dia 20: ainda não chegou");
    });

    it("a legenda diz menos → mais e o que é o contorno; a célula não repete o valor", () => {
      render(<DashboardPage items={month} state={stateWith()} today={TODAY} />);
      tap("Saídas por dia");

      const legend = screen.getByTestId("heat-legend");
      expect(legend.textContent).toContain("menos");
      expect(legend.textContent).toContain("mais");
      expect(legend.textContent).toContain("dia que ainda não chegou");
      expect(legend.querySelectorAll("[data-testid^='heat-legend-']")).toHaveLength(5);
      // O valor sai da célula (a ~9 px não se lia): fica no rótulo e no sheet do dia.
      const cell = screen.getByTestId("heat-day-3");
      expect(cell.textContent).toBe("3");
      expect(cell.getAttribute("aria-label")).toMatch(/^Dia 3: saída de R\$\s300,00$/u);
    });

    it("tocar no dia fecha o calendario e lista os lancamentos dele", () => {
      render(<DashboardPage items={month} state={stateWith()} today={TODAY} />);
      tap("Saídas por dia");

      fireEvent.click(screen.getByTestId("heat-day-3"));

      // Um sheet por vez: dois <dialog> modais empilhados deixariam o calendário por baixo.
      expect(openSheet("Saídas por dia")).toBeNull();
      expect(screen.getByRole("button", { name: "Editar Feira" })).toBeDefined();
      expect(screen.getByText(/2 saídas/)).toBeDefined();
    });

    it("fechar o dia volta ao calendario", () => {
      render(<DashboardPage items={month} state={stateWith()} today={TODAY} />);
      tap("Saídas por dia");
      fireEvent.click(screen.getByTestId("heat-day-3"));

      const day = Array.from(document.querySelectorAll("dialog")).find(
        (item) => item.open,
      ) as HTMLElement;
      fireEvent.click(within(day).getByRole("button", { name: "Fechar" }));

      expect(screen.queryByRole("button", { name: "Editar Feira" })).toBeNull();
      expect(openSheet("Saídas por dia")).not.toBeNull();
      expect(screen.getByTestId("heat-day-3")).toBeDefined();
    });

    it("tocar numa linha do dia abre a edicao", () => {
      const edited: string[] = [];
      render(
        <DashboardPage
          items={month}
          state={stateWith()}
          today={TODAY}
          onEdit={(row) => edited.push(row.id)}
        />,
      );
      tap("Saídas por dia");

      fireEvent.click(screen.getByTestId("heat-day-3"));
      fireEvent.click(screen.getByRole("button", { name: "Editar Feira" }));

      expect(edited).toEqual(["b"]);
      // Quem foi editar não volta para o calendário por baixo do formulário.
      expect(document.querySelectorAll("dialog[open]")).toHaveLength(0);
    });
  });

  describe("dinheiro livre mês que vem", () => {
    const series = [
      recurrence({
        id: "01J9F3K2M7QX8YB4TVWZ0DCEH1",
        kind: "income",
        description: "Salário",
        amountMinor: 100_000,
      }),
      recurrence({ id: "01J9F3K2M7QX8YB4TVWZ0DCEH2" }),
    ];
    const state: AppState = {
      ...stateWith(),
      recurrences: Object.fromEntries(series.map((row) => [row.id, row])),
    };

    it("mostra o que sobra das entradas recorrentes depois das saídas", () => {
      render(<DashboardPage items={[record({ id: "a" })]} state={state} today={TODAY} />);

      expect(screen.getByRole("heading", { level: 2, name: "O que vem" })).toBeDefined();
      const card = screen.getByRole("region", { name: "Dinheiro livre mês que vem" });
      expect(within(card).getByText("Livre em setembro")).toBeDefined();
      expect(screen.getByTestId("free-money").textContent).toContain("770");
      expect(screen.getByTestId("free-money-of").textContent).toMatch(/de R\$\s1\.000,00/u);
      expect(screen.getByTestId("free-money-expense").textContent).toMatch(
        /^R\$\s230,00 já comprometido · 23% da renda fixa$/u,
      );
    });

    const onlyExpense: AppState = {
      ...stateWith(),
      recurrences: { [series[1]?.id ?? ""]: series[1] as Recurrence },
    };

    it("sem entrada recorrente: 'Já comprometido' em positivo, sem barra, com o convite", () => {
      const onRegisterIncome = vi.fn();
      render(
        <DashboardPage
          items={[record({ id: "a" })]}
          state={onlyExpense}
          today={TODAY}
          onRegisterIncome={onRegisterIncome}
        />,
      );

      const card = within(screen.getByRole("region", { name: "Comprometido no mês que vem" }));
      expect(card.getByRole("heading", { name: "Já comprometido em setembro" })).toBeDefined();
      // Positivo e sem "~": nenhuma série é variável.
      expect(card.getByTestId("committed-money").textContent).toMatch(/230,00/u);
      expect(card.getByTestId("committed-money").textContent).not.toContain("-");
      expect(card.getByTestId("committed-money").textContent).not.toContain("−");
      // Sem o número negativo que lia como sentença, sem barra nem marcas.
      expect(screen.queryByTestId("free-money")).toBeNull();
      expect(screen.queryByText(/Livre em/)).toBeNull();
      expect(card.queryByRole("img")).toBeNull();
      expect(screen.queryByTestId("committed-mark-50")).toBeNull();
      expect(card.getByText(/Cadastre o salário como recorrente/)).toBeDefined();

      fireEvent.click(card.getByRole("button", { name: "Cadastrar salário" }));
      expect(onRegisterIncome).toHaveBeenCalledTimes(1);
    });

    it("sem a ação de cadastrar, o convite fica só no texto", () => {
      render(<DashboardPage items={[record({ id: "a" })]} state={onlyExpense} today={TODAY} />);

      expect(screen.queryByRole("button", { name: "Cadastrar salário" })).toBeNull();
      expect(screen.getByText(/Cadastre o salário como recorrente/)).toBeDefined();
    });

    it("com salário recorrente nada muda: Livre em, barra e sem botão de cadastrar", () => {
      render(
        <DashboardPage
          items={[record({ id: "a" })]}
          state={state}
          today={TODAY}
          onRegisterIncome={() => {}}
        />,
      );

      expect(screen.getByText("Livre em setembro")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Cadastrar salário" })).toBeNull();
      expect(screen.queryByRole("region", { name: "Comprometido no mês que vem" })).toBeNull();
      expect(screen.getByTestId("committed-mark-50")).toBeDefined();
    });

    it("o '~' da estimativa fica do tamanho do número, junto dele", () => {
      const variable: AppState = {
        ...stateWith(),
        recurrences: {
          X: recurrence({ id: "X", description: "Luz", amountMinor: 12_000, variable: true }),
        },
      };
      render(<DashboardPage items={[record({ id: "a" })]} state={variable} today={TODAY} />);

      const card = screen.getByRole("region", { name: "Comprometido no mês que vem" });
      expect(within(card).getByText("~").style.fontSize).toBe("36px");
      expect(within(card).getByTestId("committed-money").style.fontSize).toBe("36px");
    });

    it("a barra do comprometido é neutra e fala só em porcentagem", () => {
      render(<DashboardPage items={[record({ id: "a" })]} state={state} today={TODAY} />);

      const bar = within(
        screen.getByRole("region", { name: "Dinheiro livre mês que vem" }),
      ).getByRole("img");
      expect(bar.getAttribute("aria-label")).toBe("23% das entradas recorrentes já comprometidos");
      expect(bar.outerHTML).not.toMatch(/bg-(income|expense)/);
    });

    it("avisa da estimativa, sem ponto final, quando há série de valor variável", () => {
      const variable: AppState = {
        ...state,
        recurrences: {
          ...state.recurrences,
          "01J9F3K2M7QX8YB4TVWZ0DCEH3": recurrence({
            id: "01J9F3K2M7QX8YB4TVWZ0DCEH3",
            description: "Luz",
            amountMinor: 12_000,
            variable: true,
          }),
        },
      };
      render(<DashboardPage items={[record({ id: "a" })]} state={variable} today={TODAY} />);

      expect(screen.getByText("Inclui a estimativa de contas com valor variável")).toBeDefined();
    });

    it("não existe fora do mês corrente", () => {
      render(
        <DashboardPage
          items={[record({ id: "a" }), record({ id: "b", occurredOn: "2026-07-05" })]}
          state={state}
          today={TODAY}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));

      expect(screen.queryByRole("heading", { level: 2, name: "O que vem" })).toBeNull();
    });

    it("some sem nenhuma recorrência", () => {
      render(<DashboardPage items={[record({ id: "a" })]} state={stateWith()} today={TODAY} />);

      expect(screen.queryByRole("region", { name: "Dinheiro livre mês que vem" })).toBeNull();
    });

    describe("próximas recorrentes", () => {
      // Cinco séries mensais nos dias 11 a 15; hoje é dia 10.
      const many = [
        recurrence({
          id: "01J9F3K2M7QX8YB4TVWZ0DCEH1",
          kind: "income",
          description: "Salário",
          amountMinor: 100_000,
          scheduleN: 11,
        }),
        recurrence({ id: "01J9F3K2M7QX8YB4TVWZ0DCEH2", scheduleN: 12 }),
        recurrence({
          id: "01J9F3K2M7QX8YB4TVWZ0DCEH3",
          description: "Luz",
          amountMinor: 17_991,
          scheduleN: 13,
          variable: true,
        }),
        recurrence({ id: "01J9F3K2M7QX8YB4TVWZ0DCEH4", description: "Internet", scheduleN: 14 }),
        recurrence({ id: "01J9F3K2M7QX8YB4TVWZ0DCEH5", description: "Academia", scheduleN: 15 }),
      ];
      const busy: AppState = {
        ...stateWith(),
        recurrences: Object.fromEntries(many.map((row) => [row.id, row])),
      };

      it("mostra as três primeiras e abre todas em um toque", () => {
        render(<DashboardPage items={[record({ id: "a" })]} state={busy} today={TODAY} />);

        const card = within(screen.getByRole("region", { name: "Próximas saídas" }));
        expect(card.getAllByRole("listitem")).toHaveLength(3);
        expect(card.queryByText("Internet")).toBeNull();

        fireEvent.click(card.getByRole("button", { name: "Ver todas as 5" }));
        const sheet = within(openSheet("Próximas saídas") as HTMLElement);
        expect(sheet.getAllByRole("listitem")).toHaveLength(5);
        expect(sheet.getByText("Academia")).toBeDefined();
      });

      it("série parcelada diz parcela k de N, e a comum segue com a frequência", () => {
        const method = {
          ...ALIVE,
          id: "01J9F3K2M7QX8YB4TVWZ0DCEM1",
          name: "Nubank",
        } as unknown as AppState["paymentMethods"][string];
        const parcel = recurrence({
          id: "01J9F3K2M7QX8YB4TVWZ0DCEH6",
          description: "Geladeira",
          scheduleN: 12,
          startOn: "2026-03-12",
          endOn: "2026-12-12",
          installments: 10,
          paymentMethodId: method.id,
        });
        const plain = recurrence({
          id: "01J9F3K2M7QX8YB4TVWZ0DCEH7",
          description: "Aluguel",
          scheduleN: 13,
          paymentMethodId: method.id,
        });
        const state: AppState = {
          ...stateWith(),
          paymentMethods: { [method.id]: method },
          recurrences: { [parcel.id]: parcel, [plain.id]: plain },
        };
        render(<DashboardPage items={[record({ id: "a" })]} state={state} today={TODAY} />);

        const card = screen.getByRole("region", { name: "Próximas saídas" });
        expect(card.textContent).toContain("Nubank · parcela 6 de 10");
        expect(card.textContent).toContain("Nubank · ↻ mensal");
        expect(card.textContent).not.toContain("parcela 7");
      });

      describe("parcela no cartão de crédito (RES-12)", () => {
        const METHOD = "01J9F3K2M7QX8YB4TVWZ0DCEM1";
        const parcel = recurrence({
          id: "01J9F3K2M7QX8YB4TVWZ0DCEH6",
          description: "Geladeira",
          scheduleN: 12,
          startOn: "2026-03-12",
          endOn: "2026-12-12",
          installments: 10,
          paymentMethodId: METHOD,
        });
        const withMethod = (method: PaymentMethod): AppState => ({
          ...stateWith(),
          paymentMethods: { [METHOD]: method },
          recurrences: { [parcel.id]: parcel },
        });
        const nubank = (extra: Partial<PaymentMethod>): PaymentMethod => ({
          ...ALIVE,
          id: METHOD,
          name: "Nubank",
          icon: "credit-card",
          color: "violet",
          kind: "credit",
          mergedInto: null,
          bank: "Nubank",
          closingDay: 5,
          dueDay: 12,
          ...extra,
        });
        const upcomingText = (state: AppState) => {
          render(<DashboardPage items={[record({ id: "a" })]} state={state} today={TODAY} />);
          return screen.getByRole("region", { name: "Próximas saídas" }).textContent ?? "";
        };

        it("diz de que fatura é a parcela: depois do fechamento cai na do mês seguinte", () => {
          // Parcela de 12/ago, fechamento dia 5: entra na fatura que fecha em setembro.
          expect(upcomingText(withMethod(nubank({})))).toContain(
            "Nubank · parcela 6 de 10 · entra na fatura de set",
          );
        });

        it("antes do fechamento é a fatura do próprio mês", () => {
          expect(upcomingText(withMethod(nubank({ closingDay: 20, dueDay: 28 })))).toContain(
            "parcela 6 de 10 · entra na fatura de ago",
          );
        });

        it("a lista não muda: a parcela segue na data dela, uma vez só", () => {
          render(
            <DashboardPage
              items={[record({ id: "a" })]}
              state={withMethod(nubank({}))}
              today={TODAY}
            />,
          );
          const card = within(screen.getByRole("region", { name: "Próximas saídas" }));
          expect(card.getAllByText("Geladeira")).toHaveLength(1);
          expect(card.getByText("em 2 dias")).toBeDefined();
        });

        it("com a fatura aberta a parcela futura não entra nela: a lista não repete nada", () => {
          // Reproduzido antes de decidir: a 1ª parcela (jul) está na fatura que fecha em agosto;
          // a 2ª (12/ago) só vira lançamento no dia 12 e entra na de setembro. Não há duas linhas
          // da mesma parcela, então a lista de Próximas saídas fica como está (o hub faz igual).
          const key = occurrenceKey(parcel.id, "2026-07");
          const first = record({
            id: stableEntityIdV1(key),
            description: "Geladeira",
            amountMinor: 20_000,
            occurredOn: "2026-07-12",
            paymentMethodId: METHOD,
            recurrenceId: parcel.id,
            occurrenceKey: key,
          });
          const state = withMethod(nubank({ closingDay: 5, dueDay: 12 }));
          render(
            <DashboardPage
              items={[first]}
              state={{ ...state, transactions: { [first.id]: first } }}
              today={TODAY}
            />,
          );

          const card = within(screen.getByRole("region", { name: "Próximas saídas" }));
          // Fatura de agosto (aberta) com só a 1ª parcela, e a 2ª como saída própria.
          expect(card.getAllByTestId("upcoming-invoice")).toHaveLength(1);
          expect(card.getByTestId("invoice-amount").textContent).toMatch(/200,00/u);
          expect(card.getAllByText("Geladeira")).toHaveLength(1);
        });

        it("débito, cartão por completar e série comum não ganham o texto", () => {
          expect(upcomingText(withMethod(nubank({ kind: "debit" })))).not.toContain(
            "entra na fatura",
          );
          cleanup();
          expect(
            upcomingText(withMethod(nubank({ bank: undefined, closingDay: null, dueDay: null }))),
          ).not.toContain("entra na fatura");
          cleanup();
          const plain = recurrence({
            id: "01J9F3K2M7QX8YB4TVWZ0DCEH7",
            description: "Aluguel",
            scheduleN: 13,
            paymentMethodId: METHOD,
          });
          const state: AppState = {
            ...stateWith(),
            paymentMethods: { [METHOD]: nubank({}) },
            recurrences: { [plain.id]: plain },
          };
          expect(upcomingText(state)).not.toContain("entra na fatura");
        });
      });

      it("com três ou menos não oferece ver todas", () => {
        const few: AppState = {
          ...stateWith(),
          recurrences: Object.fromEntries(many.slice(0, 3).map((row) => [row.id, row])),
        };
        render(<DashboardPage items={[record({ id: "a" })]} state={few} today={TODAY} />);

        const card = within(screen.getByRole("region", { name: "Próximas saídas" }));
        expect(card.getAllByRole("listitem")).toHaveLength(3);
        expect(card.queryByRole("button", { name: /Ver todas/ })).toBeNull();
      });

      it("despesa vai sem sinal, receita com + e verde, estimada com til", () => {
        // `~−R$` era lido como "~~R$": a despesa perde o sinal, o til fica só na estimativa.
        render(<DashboardPage items={[record({ id: "a" })]} state={busy} today={TODAY} />);

        const amounts = screen
          .getAllByTestId("upcoming-amount")
          .map((item) => ({ text: item.textContent, income: item.className.includes("income") }));
        expect(amounts[0]?.text).toMatch(/^\+R\$\s1\.000,00$/u);
        expect(amounts[0]?.income).toBe(true);
        expect(amounts[1]?.text).toMatch(/^R\$\s230,00$/u);
        expect(amounts[1]?.income).toBe(false);
        expect(amounts[2]?.text).toMatch(/^aproximadamente ~R\$\s179,91$/u);
        expect(screen.getByRole("region", { name: "Próximas saídas" }).textContent).not.toContain(
          "−",
        );
      });
    });
  });
});

describe("DashboardPage: bloco Negócio", () => {
  const asset = (id: string, kind: Asset["kind"], valueMinor: number): Asset => ({
    ...ALIVE,
    id,
    kind,
    name: id,
    valueMinor,
    acquiredOn: "2026-07-01",
    book: "business",
  });
  const debt = (id: string, balanceMinor: number): Debt => ({
    ...ALIVE,
    id,
    name: id,
    principalMinor: 9_999_999,
    balanceMinor,
    book: "business",
  });
  const withPatrimony: AppState = {
    ...stateWith(),
    assets: Object.fromEntries(
      [
        asset("a1", "investment", 1_000_000),
        asset("a2", "inventory", 300_000),
        asset("a3", "equipment", 450_000),
        {
          ...asset("a4", "equipment", 7_777_777),
          deletedAt: "1754568000001-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
        },
      ].map((a) => [a.id, a]),
    ),
    debts: Object.fromEntries([debt("d1", 700_000), debt("d2", 20_000)].map((d) => [d.id, d])),
  };
  const sales = record({ id: "s", kind: "income", description: "Venda", amountMinor: 200_000 });
  const supply = record({ id: "f", amountMinor: 80_000 });

  const blockText = (testId: string) =>
    (screen.getByTestId(testId).textContent ?? "").replace(/ /g, " ");

  it("o resultado diz a variação contra o mês anterior no mesmo dia", () => {
    const july = record({
      id: "j",
      kind: "income",
      description: "Venda",
      amountMinor: 100_000,
      occurredOn: "2026-07-05",
    });
    render(
      <DashboardPage items={[july, sales, supply]} state={withPatrimony} today={TODAY} business />,
    );
    // Saldo até o dia 10: 1.200 contra 1.000 em julho.
    expect(blockText("business-change")).toBe("+20% vs. jul");
  });

  it("base negativa: sair de prejuízo para lucro é variação positiva", () => {
    const loss = record({ id: "l", amountMinor: 50_000, occurredOn: "2026-07-05" });
    render(
      <DashboardPage items={[loss, sales, supply]} state={withPatrimony} today={TODAY} business />,
    );
    // De -500 para +1.200: (1200 + 500) / 500 = +340%.
    expect(blockText("business-change")).toBe("+340% vs. jul");
  });

  it("sem mês anterior o resultado não leva variação", () => {
    render(<DashboardPage items={[sales, supply]} state={withPatrimony} today={TODAY} business />);
    expect(screen.queryByTestId("business-change")).toBeNull();
  });

  it("na conta comercial mostra o bloco com resultado, capital por tipo, total aplicado e dívidas", () => {
    render(<DashboardPage items={[sales, supply]} state={withPatrimony} today={TODAY} business />);

    expect(screen.getByRole("heading", { level: 2, name: "Negócio" })).toBeDefined();
    expect(blockText("business-income")).toBe("R$ 2.000,00");
    expect(blockText("business-expense")).toBe("R$ 800,00");
    expect(blockText("business-investment")).toBe("R$ 10.000,00");
    expect(blockText("business-inventory")).toBe("R$ 3.000,00");
    expect(blockText("business-equipment")).toBe("R$ 4.500,00");
    expect(blockText("business-capital")).toBe("R$ 17.500,00");
    expect(blockText("business-debt")).toBe("R$ 7.200,00");
  });

  it("o bloco do negócio nomeia os totais em português corrente, sem capital nem estoque contábil", () => {
    render(<DashboardPage items={[sales, supply]} state={withPatrimony} today={TODAY} business />);
    const bloco = within(screen.getByRole("region", { name: "Resultado e patrimônio do negócio" }));
    for (const rotulo of [
      "O que o negócio tem",
      "O que deve",
      "Investimentos",
      "Estoque",
      "Equipamentos",
    ]) {
      expect(bloco.getByText(rotulo)).toBeDefined();
    }
    expect(bloco.queryByText(/Capital (aplicado|em )/)).toBeNull();
  });

  it("o resultado é o mesmo número do card do saldo e bens e dívidas não o mexem", () => {
    render(<DashboardPage items={[sales, supply]} state={withPatrimony} today={TODAY} business />);
    expect(blockText("business-result")).toBe(blockText("dashboard-balance"));
    expect(blockText("business-result")).toContain("R$ 1.200,00");
    expect(blockText("total-income")).toBe("R$ 2.000,00");
    expect(blockText("total-expense")).toBe("R$ 800,00");
  });

  it('um só "hoje", no título do patrimônio; resultado, receitas e despesas continuam do mês', () => {
    render(
      <DashboardPage
        items={[sales, supply, record({ id: "j", amountMinor: 5_000, occurredOn: "2026-07-03" })]}
        state={withPatrimony}
        today={TODAY}
        business
      />,
    );
    const block = within(screen.getByRole("region", { name: "Resultado e patrimônio do negócio" }));
    expect(block.getAllByText("hoje")).toHaveLength(1);
    expect(block.getByTestId("business-today").textContent).toBe("hoje");
    expect(block.getByRole("heading", { name: /^Patrimônio/ })).toBeDefined();
    expect(block.getByRole("heading", { name: /^Resultado de \p{L}+$/u })).toBeDefined();

    // Em julho o resultado muda; capital e dívidas, não (são de hoje).
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(blockText("business-expense")).toBe("R$ 50,00");
    expect(blockText("business-capital")).toBe("R$ 17.500,00");
    expect(blockText("business-debt")).toBe("R$ 7.200,00");
    expect(block.getByTestId("business-today").textContent).toBe("hoje");
  });

  it('fica acima de "Como estou"', () => {
    render(<DashboardPage items={[sales]} state={withPatrimony} today={TODAY} business />);
    const negocio = screen.getByRole("heading", { level: 2, name: "Negócio" });
    const como = screen.getByRole("heading", { level: 2, name: "Como estou" });
    expect(negocio.compareDocumentPosition(como) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("sem lançamento nenhum, o patrimônio continua aparecendo acima do vazio", () => {
    render(<DashboardPage items={[]} state={withPatrimony} today={TODAY} business />);
    expect(blockText("business-capital")).toBe("R$ 17.500,00");
    expect(blockText("business-debt")).toBe("R$ 7.200,00");
    expect(blockText("business-result")).toContain("R$ 0,00");
    expect(screen.getByRole("heading", { name: "O resumo de agosto aparece aqui" })).toBeDefined();
  });

  it("conta comercial recém-criada, sem bem nem dívida, mostra o bloco zerado", () => {
    render(<DashboardPage items={[sales]} state={stateWith()} today={TODAY} business />);
    expect(blockText("business-capital")).toBe("R$ 0,00");
    expect(blockText("business-debt")).toBe("R$ 0,00");
  });

  it("na conta pessoal o Resumo não tem o bloco, mesmo com bens no estado", () => {
    render(<DashboardPage items={[sales, supply]} state={withPatrimony} today={TODAY} />);
    expect(screen.queryByRole("heading", { level: 2, name: "Negócio" })).toBeNull();
    expect(screen.queryByTestId("business-capital")).toBeNull();
    expect(screen.queryByText("Dívidas totais")).toBeNull();
  });
});

describe("DashboardPage: cabeçalho dos cards (#143)", () => {
  it("Resumo do mês, Gastos por categoria e Próximas saídas truncam o título e protegem o aside", () => {
    const grafite = grafiteState();
    render(
      <DashboardPage
        items={listTransactions(grafite)}
        state={grafite}
        today={GRAFITE_TODAY}
        onOpenBudgets={() => {}}
      />,
    );

    for (const name of ["Resumo do mês", "Gastos por categoria", "Próximas saídas"]) {
      const title = screen.getByRole("heading", { level: 3, name });
      expect(title.className, name).toContain("truncate");
      expect(title.className, name).toContain("min-w-0");
    }
    // O chip, o total do mês e "próximos 30 dias" ficam inteiros, na própria linha se preciso.
    for (const aside of screen.getAllByTestId("card-aside")) {
      expect(aside.className).toContain("shrink-0");
      expect(aside.className).toContain("whitespace-nowrap");
    }
    expect(screen.getAllByTestId("card-aside").length).toBeGreaterThanOrEqual(3);
  });
});

describe("DashboardPage: Como estou e Para onde vai em dois cards (#167)", () => {
  /**
   * Tamanhos de texto do corpo do card. Regra aplicada: o cabeçalho (título e aside) e a
   * etiqueta "Parcial" são moldura e ficam de fora; o "R$" do valor grande (`0.6em`) é parte
   * do número, não um tamanho à parte. Conta o corpo em px do `Money` (o saldo, 36) e as
   * classes `text-*` dos textos soltos.
   */
  function bodySizes(card: HTMLElement): string[] {
    const sizes = new Set<string>();
    for (const el of Array.from(card.querySelectorAll<HTMLElement>("*"))) {
      if (el.closest("[data-testid='card-title']") || el.closest("[data-testid='partial-chip']")) {
        continue;
      }
      if (el.closest("[data-testid='card-aside']") || el.classList.contains("sr-only")) continue;
      // Ícone do título e círculo do cabeçalho não têm texto.
      if (el.tagName === "svg" || el.closest("svg")) continue;
      // O valor grande é um <span> sem texto próprio (o texto está nos filhos): conta pelo px.
      if (el.style.fontSize.endsWith("px") && (el.textContent ?? "").trim() !== "") {
        sizes.add(el.style.fontSize);
      }
      const own = Array.from(el.childNodes).some(
        (node) => node.nodeType === 3 && (node.textContent ?? "").trim() !== "",
      );
      if (!own) continue;
      for (const token of Array.from(el.classList)) {
        if (/^text-(xs|sm|base|lg|xl|\dxl|\[\d+px\])$/u.test(token)) sizes.add(token);
      }
    }
    return [...sizes];
  }

  function renderGrafite(today = GRAFITE_TODAY) {
    const state = grafiteState();
    render(<DashboardPage items={listTransactions(state)} state={state} today={today} />);
  }

  it("mês corrente depois do dia 5: o presente e a previsão ficam em cards separados", () => {
    renderGrafite();
    const now = screen.getByRole("region", { name: "Saldo do mês" });
    const ahead = screen.getByRole("region", { name: "Para onde vai" });

    // Presente: saldo, receitas, despesas, poupança e reservas.
    for (const id of ["dashboard-balance", "total-income", "total-expense", "savings-rate"]) {
      expect(within(now).getByTestId(id), id).toBeDefined();
    }
    expect(within(now).getByTestId("reserves-line")).toBeDefined();
    // Futuro: previsão, "no ritmo atual" e a meta diária.
    for (const id of ["forecast-line", "savings-pace", "zero-box"]) {
      expect(within(ahead).getByTestId(id), id).toBeDefined();
      expect(within(now).queryByTestId(id), id).toBeNull();
    }
    expect(within(ahead).queryByTestId("total-income")).toBeNull();
  });

  it("cada card tem no máximo dois tamanhos de texto no corpo", () => {
    renderGrafite();
    for (const name of ["Saldo do mês", "Para onde vai"]) {
      const card = screen.getByRole("region", { name });
      expect(bodySizes(card).length, `${name}: ${bodySizes(card).join(", ")}`).toBeLessThanOrEqual(
        2,
      );
      if (name === "Saldo do mês") expect(bodySizes(card)).toContain("36px");
    }
  });

  it("até o dia 5 não há 'Para onde vai': só o card do presente", () => {
    renderGrafite("2026-11-05");
    expect(screen.queryByRole("region", { name: "Para onde vai" })).toBeNull();
    expect(screen.getByRole("region", { name: "Saldo do mês" })).toBeDefined();
  });

  it("mês passado (sem previsão) mostra só o card do presente", () => {
    renderGrafite();
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.queryByRole("region", { name: "Para onde vai" })).toBeNull();
    expect(screen.getByTestId("savings-rate")).toBeDefined();
  });

  it("os números não mudam: a previsão é a mesma frase de antes, só em outro card", () => {
    renderGrafite();
    const ahead = within(screen.getByRole("region", { name: "Para onde vai" }));
    expect(ahead.getByTestId("forecast-line").textContent).toMatch(/^Vão faltar ~R\$\s960 /u);
    expect(ahead.getByTestId("zero-box").textContent).toMatch(/~R\$\s30 por dia até o dia 30/u);
  });
});
