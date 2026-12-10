import { signal } from "@preact/signals";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { User } from "../../domain/model/user";
import type { SyncStore } from "../sync/store";
import { createUpdateStore } from "../update/store";
import { SettingsPage, type SettingsPageProps } from "./settings-page";

afterEach(cleanup);

const PROFILE = {
  id: "U",
  name: "Ana",
  color: "rose",
  avatar: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "h",
  deletedAt: null,
  dirty: 0,
} as unknown as User;

const SYNC = {
  link: signal(null),
  status: signal("idle"),
  revoked: signal(false),
  lastError: signal(null),
  lastSyncAt: signal(null),
  sync: vi.fn(),
} as unknown as SyncStore;

function montar(over: Partial<SettingsPageProps> = {}) {
  const props: SettingsPageProps = {
    categoryCount: 15,
    paymentMethodCount: 8,
    cardCount: 1,
    budgetCount: 1,
    profile: PROFILE,
    update: createUpdateStore({ reload: () => {}, now: () => 0 }),
    onOpen: vi.fn(),
    onReset: vi.fn(async () => {}),
    state: EMPTY_APP_STATE,
    today: "2026-11-30",
    onExport: vi.fn(async () => {}),
    onImportPrepare: vi.fn(),
    onImportApply: vi.fn(),
    sync: SYNC,
    ...over,
  };
  render(<SettingsPage {...props} />);
  return props;
}

describe("SettingsPage", () => {
  it("o cartao do perfil mostra o nome do aparelho inteiro, sem a cor que a bolinha ja diz", () => {
    montar({ deviceName: "Pixel 8 do quarto da Ana, com capa verde" });
    const sub = screen.getByText("Pixel 8 do quarto da Ana, com capa verde");
    // Quebra em vez de cortar: nada de truncate no nome do aparelho.
    expect(sub.className).not.toContain("truncate");
    expect(sub.className).toContain("[overflow-wrap:anywhere]");
    expect(screen.queryByText(/Rosa/)).toBeNull();
  });

  it("sem nome de aparelho o cartao do perfil mostra so a cor", () => {
    montar();
    expect(screen.getByText("Rosa")).toBeTruthy();
  });

  it("o cartao do perfil e so a seta, sem o texto Editar, mas o nome acessivel diz editar", () => {
    const props = montar({ deviceName: "Pixel 8" });
    const card = screen.getByRole("button", { name: /Editar perfil: Ana/ });
    expect(Array.from(card.querySelectorAll("span")).some((s) => s.textContent === "Editar")).toBe(
      false,
    );
    expect(card.querySelector("svg")).not.toBeNull();
    fireEvent.click(card);
    expect(props.onOpen).toHaveBeenCalledWith("profile");
  });

  it("as linhas de Dados e Cadastros cabem numa linha: Importar PDF sem selo e Faturas", () => {
    montar({ onImportPdf: vi.fn() });
    const pdf = screen.getByRole("button", { name: "Importar PDF" });
    expect(pdf.textContent).toBe("Importar PDF");
    const faturas = screen.getByRole("button", { name: /^Faturas/ });
    expect(faturas.textContent).toBe("Faturas1 cartão");
    expect(screen.queryByText("Faturas dos cartões")).toBeNull();
    expect(screen.queryByText("Importar fatura ou extrato")).toBeNull();
  });

  it("plurais certos de metas e cartoes", () => {
    montar({ budgetCount: 1, cardCount: 1 });
    expect(screen.getByText("1 limite · valem todo mês")).toBeTruthy();
    expect(screen.getByText("1 cartão")).toBeTruthy();
    cleanup();
    montar({ budgetCount: 5, cardCount: 2 });
    expect(screen.getByText("5 limites · valem todo mês")).toBeTruthy();
    expect(screen.getByText("2 cartões")).toBeTruthy();
  });

  it("mostra lancamentos, tamanho e sem nuvem", async () => {
    montar({ transactionCount: 1284, estimate: async () => 3.2 * 1024 * 1024 });
    await waitFor(() =>
      expect(screen.getByText("1.284 lançamentos · 3,2 MB · sem nuvem")).toBeTruthy(),
    );
  });

  it("sem estimate o MB some", async () => {
    montar({ transactionCount: 1, estimate: async () => null });
    await waitFor(() => expect(screen.getByText("1 lançamento · sem nuvem")).toBeTruthy());
  });

  it("linha do hub pareado: status curto, seta e sem Sincronizar agora na linha", () => {
    const link = {
      address: "192.168.0.5:7777",
      name: "HubFinance",
      key: "k",
      epoch: "E",
      deviceName: "Pixel",
      cursor: 0,
      tables: "",
      lastSyncAt: null,
      revoked: false,
    };
    const sync = {
      ...SYNC,
      link: signal(link),
      lastSyncAt: signal(new Date(2026, 10, 30, 12, 51).toISOString()),
    } as unknown as SyncStore;
    const props = montar({ sync });
    const row = screen.getByRole("button", { name: /Sincronizar com o hub/ });
    expect(row.querySelector('[role="status"]')?.textContent).toMatch(
      /^Sincronizado hoje, \d\d:\d\d$/,
    );
    // A seta continua: a linha abre o painel, e nada de botão solto ao lado.
    expect(row.querySelector("svg")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^Sincronizar( agora)?$/ })).toBeNull();
    fireEvent.click(row);
    expect(props.onOpen).toHaveBeenCalledWith("hub");
  });

  it("com conta comercial: etiqueta da conta atual e contagem com o escopo dito", async () => {
    const onSwitchBook = vi.fn();
    montar({
      book: "business",
      businessName: "Padaria",
      transactionCount: 30,
      estimate: async () => null,
      onSwitchBook,
    });
    fireEvent.click(screen.getByRole("button", { name: /Padaria · Comercial/ }));
    expect(onSwitchBook).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(screen.getByText("30 lançamentos nas duas contas · sem nuvem")).toBeTruthy(),
    );
  });

  it("sem conta comercial nada muda: sem etiqueta e contagem sem escopo", async () => {
    montar({ transactionCount: 30, estimate: async () => null });
    expect(screen.queryByRole("button", { name: /trocar de conta/i })).toBeNull();
    await waitFor(() => expect(screen.getByText("30 lançamentos · sem nuvem")).toBeTruthy());
  });

  it("a linha de PDF chama onImportPdf", () => {
    const onImportPdf = vi.fn();
    montar({ onImportPdf });
    fireEvent.click(screen.getByRole("button", { name: "Importar PDF" }));
    expect(onImportPdf).toHaveBeenCalledOnce();
    expect(screen.getByText("Exportar dados")).toBeTruthy();
    expect(screen.getByText("Restaurar backup")).toBeTruthy();
  });
});
