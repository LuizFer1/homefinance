import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Asset } from "../../domain/model/asset";
import type { Debt } from "../../domain/model/debt";
import { ALIVE, DELETED_AT } from "../../domain/model/row.fake";
import { hideValues } from "../privacy/privacy";
import { BusinessPage, dueChip, paidPercent } from "./business-page";

afterEach(cleanup);

const TODAY = "2026-11-11";

/** O `Intl` separa "R$" do número com espaço rígido. */
const nb = (text: string) => text.replace(/ /g, " ");

function asset(id: string, kind: string, name: string, valueMinor: number, acquiredOn: string) {
  return {
    ...ALIVE,
    id,
    kind: kind as Asset["kind"],
    name,
    valueMinor,
    acquiredOn,
    book: "business" as const,
  } satisfies Asset;
}

function debt(id: string, name: string, extra: Partial<Debt> = {}): Debt {
  return {
    ...ALIVE,
    id,
    name,
    principalMinor: 900_000,
    balanceMinor: 700_000,
    book: "business",
    ...extra,
  };
}

function stateOf(assets: Asset[], debts: Debt[]): AppState {
  return {
    ...EMPTY_APP_STATE,
    assets: Object.fromEntries(assets.map((a) => [a.id, a])),
    debts: Object.fromEntries(debts.map((d) => [d.id, d])),
  };
}

function renderPage(state: AppState) {
  const handlers = {
    onNewAsset: vi.fn(),
    onEditAsset: vi.fn(),
    onNewDebt: vi.fn(),
    onEditDebt: vi.fn(),
    onSwitchBook: vi.fn(),
  };
  render(<BusinessPage state={state} today={TODAY} businessName="Ateliê" {...handlers} />);
  return handlers;
}

const FULL = stateOf(
  [
    asset("a1", "investment", "CDB", 1_000_000, "2026-09-01"),
    asset("a2", "inventory", "Farinha", 300_000, "2026-10-20"),
    asset("a3", "equipment", "Forno", 450_000, "2026-08-01"),
    asset("a4", "equipment", "Batedeira", 50_000, "2025-12-05"),
    asset("a5", "equipment", "Apagado", 999_999, "2026-08-01"),
  ].map((a) => (a.id === "a5" ? { ...a, deletedAt: DELETED_AT } : a)),
  [
    debt("d1", "Financiamento do forno", {
      creditor: "Banco do Povo",
      dueOn: "2026-12-10",
    }),
    debt("d2", "Fornecedor", {
      creditor: "Moinho",
      dueOn: "2026-10-01",
      principalMinor: 50_000,
      balanceMinor: 20_000,
    }),
    debt("d3", "Cheque especial", { principalMinor: 10_000, balanceMinor: 0 }),
    debt("d4", "Apagada", { deletedAt: DELETED_AT }),
  ],
);

describe("cabeçalho", () => {
  it("com onBack é sub-tela e volta; sem ele não há Voltar", () => {
    renderPage(EMPTY_APP_STATE);
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    cleanup();

    const onBack = vi.fn();
    render(
      <BusinessPage
        state={EMPTY_APP_STATE}
        today={TODAY}
        businessName="Ateliê"
        onNewAsset={vi.fn()}
        onEditAsset={vi.fn()}
        onNewDebt={vi.fn()}
        onEditDebt={vi.fn()}
        onSwitchBook={vi.fn()}
        onBack={onBack}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(onBack).toHaveBeenCalledOnce();
    // Há valores na tela: o olho continua ao lado do título.
    expect(screen.getByRole("button", { name: "Ocultar valores" })).toBeDefined();
  });
});

describe("BusinessPage", () => {
  it("resume o capital e as dívidas totais, ignorando o que foi apagado", () => {
    renderPage(FULL);
    // 1.000.000 + 300.000 + (450.000 + 50.000) = 1.800.000
    expect(screen.getByTestId("business-capital-total").textContent).toContain("18.000");
    // Saldos: 700.000 + 20.000 + 0
    expect(screen.getByTestId("business-debt-total").textContent).toContain("7.200,00");
    expect(screen.getByText("Soma do valor atual dos 4 bens")).toBeDefined();
    expect(screen.getByRole("button", { name: /Ateliê · Comercial/ })).toBeDefined();
  });

  it("mostra Sobra (tem − deve) como o que tem menos o que deve, sem a frase quando positivo", () => {
    renderPage(FULL);
    // 1.800.000 - 720.000 = 1.080.000
    const tile = screen.getByTestId("business-free-of-debt");
    expect(tile.textContent).toContain("10.800,00");
    expect(tile.textContent).not.toContain("−");
    expect(screen.getByText("Sobra (tem − deve)")).toBeDefined();
    expect(screen.getByText("O que o negócio tem")).toBeDefined();
    expect(screen.getByText("O que deve")).toBeDefined();
    expect(screen.queryByText(/Capital aplicado|Livre de dívidas|Dívidas totais/)).toBeNull();
    expect(screen.queryByText("As dívidas passam do capital")).toBeNull();
  });

  it("dívidas acima do capital: valor negativo em expense-fg e a frase", () => {
    renderPage(
      stateOf([asset("a1", "inventory", "Farinha", 10_000, "2026-10-20")], [debt("d1", "Banco")]),
    );
    // 10.000 - 700.000 = -690.000
    const tile = screen.getByTestId("business-free-of-debt");
    expect(tile.textContent).toContain("−");
    expect(tile.textContent).toContain("6.900,00");
    expect(tile.parentElement?.className).toContain("text-on-highlight-negative");
    expect(screen.getByText("As dívidas passam do capital")).toBeDefined();
  });

  it("valor de 7 dígitos encolhe para caber no tile", () => {
    renderPage(
      stateOf(
        [asset("a1", "inventory", "Estoque", 5_000, "2026-10-20")],
        [debt("d1", "Banco", { principalMinor: 123_456_700, balanceMinor: 123_456_700 })],
      ),
    );
    expect(screen.getByTestId("business-free-of-debt").textContent).toContain("1.234.517,00");
    expect(screen.getByTestId("business-debt-total").getAttribute("style")).toContain("14px");
  });

  it("com valores ocultos o tile não vaza o número", () => {
    hideValues.value = true;
    renderPage(FULL);
    expect(screen.getByTestId("business-free-of-debt").textContent).not.toContain("10.800");
    hideValues.value = false;
  });

  it("lista os bens numa lista só, com nome, tipo, mês e valor", () => {
    renderPage(FULL);
    const rows = within(screen.getByRole("region", { name: "Bens" })).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    const forno = rows.find((r) => r.textContent?.includes("Forno"));
    expect(forno?.textContent).toContain(nb("R$ 4.500,00"));
    expect(forno?.textContent).toContain("Equipamento · ago 2026");
    const batedeira = rows.find((r) => r.textContent?.includes("Batedeira"));
    expect(batedeira?.textContent).toContain("Equipamento · dez 2025");
    expect(screen.queryByText("Apagado")).toBeNull();
  });

  it("nome longo quebra em até duas linhas e o valor fica abaixo do nome, em bens e dívidas", () => {
    renderPage(
      stateOf(
        [asset("a1", "equipment", "Notebook Dell Precision 5570 da loja", 450_000, "2026-08-01")],
        [debt("d1", "Financiamento do equipamento da cozinha industrial", { creditor: "Banco" })],
      ),
    );
    for (const [regiao, nome, valor] of [
      ["Bens", "Notebook Dell Precision 5570 da loja", /4\.500,00/],
      ["Dívidas", "Financiamento do equipamento da cozinha industrial", /7\.000,00/],
    ] as const) {
      const linha = within(screen.getByRole("region", { name: regiao })).getByRole("listitem");
      const titulo = within(linha).getByText(nome);
      expect(titulo.className).toContain("line-clamp-2");
      expect(titulo.className).not.toContain("truncate");
      // O valor mora na mesma coluna do nome, depois dele, e não numa coluna à direita.
      const valorEl = within(linha).getByText(valor);
      expect(titulo.parentElement?.contains(valorEl)).toBe(true);
      expect(
        titulo.compareDocumentPosition(valorEl) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it("lista dívidas com credor, saldo, progresso e vencimento; a que vence antes vem primeiro", () => {
    renderPage(FULL);
    const rows = within(screen.getByRole("region", { name: "Dívidas" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Fornecedor"),
      expect.stringContaining("Financiamento do forno"),
      expect.stringContaining("Cheque especial"),
    ]);
    // Vencida: "venceu" (texto e chip); no prazo: "vence"; saldo zero: "Quitada".
    expect(rows[0]?.textContent).toContain("Moinho");
    expect(rows[0]?.textContent).toContain("60% pago");
    expect(rows[0]?.textContent).toContain("venceu 1 out");
    expect(rows[0]?.textContent).toContain(nb("R$ 200,00"));
    expect(rows[1]?.textContent).toContain("Banco do Povo");
    expect(rows[1]?.textContent).toContain("22% pago");
    expect(rows[1]?.textContent).toContain("vence em 29 dias");
    expect(rows[1]?.textContent).toContain(nb("R$ 7.000,00"));
    expect(rows[2]?.textContent).toContain("Quitada");
    expect(screen.queryByText("Apagada")).toBeNull();
  });

  it("estado vazio explica o que cadastrar e os botões abrem o cadastro", () => {
    const handlers = renderPage(stateOf([], []));
    expect(screen.getByText(/Nenhum bem ainda/)).toBeDefined();
    expect(screen.getByText(/Nenhuma dívida cadastrada/)).toBeDefined();
    expect(screen.getByTestId("business-debt-total").textContent).toContain("0,00");
    expect(screen.queryByText(/Soma do valor atual/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Novo bem" }));
    fireEvent.click(screen.getByRole("button", { name: "Nova dívida" }));
    expect(handlers.onNewAsset).toHaveBeenCalledOnce();
    expect(handlers.onNewDebt).toHaveBeenCalledOnce();
  });

  it("tocar numa linha abre a edição daquela linha", () => {
    const handlers = renderPage(FULL);
    fireEvent.click(screen.getByRole("button", { name: /Forno/ }));
    expect(handlers.onEditAsset).toHaveBeenCalledWith(expect.objectContaining({ id: "a3" }));

    fireEvent.click(screen.getByRole("button", { name: /Financiamento do forno/ }));
    expect(handlers.onEditDebt).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
  });

  it("tipo de uma versão futura aparece como Bem, sem entrar no capital nem na contagem", () => {
    renderPage(stateOf([asset("a1", "vehicle", "Furgão", 8_000_000, "2026-01-01")], []));
    const row = within(screen.getByRole("region", { name: "Bens" })).getByText("Furgão");
    expect(row).toBeDefined();
    expect(screen.getByTestId("business-capital-total").textContent).toContain("0,00");
    expect(screen.queryByText(/Soma do valor atual/)).toBeNull();
  });
});

describe("paidPercent", () => {
  it("fica entre 0 e 100", () => {
    expect(paidPercent(1000, 400)).toBe(60);
    expect(paidPercent(1000, 1500)).toBe(0);
    expect(paidPercent(1000, -200)).toBe(100);
    expect(paidPercent(0, 0)).toBe(0);
  });
});

describe("dueChip", () => {
  it("conta dias só até 30 e marca a data passada em vermelho", () => {
    expect(dueChip("2026-11-11", TODAY)).toEqual({ text: "vence hoje", tone: "warning" });
    expect(dueChip("2026-11-12", TODAY)).toEqual({ text: "vence amanhã", tone: "warning" });
    expect(dueChip("2026-12-11", TODAY)).toEqual({ text: "vence em 30 dias", tone: "warning" });
    expect(dueChip("2026-12-12", TODAY)).toBeNull();
    expect(dueChip("2026-10-01", TODAY)).toEqual({ text: "venceu 1 out", tone: "danger" });
  });
});
