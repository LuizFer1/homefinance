import { signal } from "@preact/signals";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { User } from "../../domain/model/user";
import type { SyncStore } from "../sync/store";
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
    profile: PROFILE,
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

/** O único `<dialog>` aberto; falha se houver dois. */
function aberto(): HTMLDialogElement {
  const open = Array.from(document.querySelectorAll("dialog")).filter((item) => item.open);
  expect(open).toHaveLength(1);
  return open[0] as HTMLDialogElement;
}

function abrirDados(): HTMLDialogElement {
  fireEvent.click(screen.getByRole("button", { name: /^Backup e dados/ }));
  return aberto();
}

describe("SettingsPage", () => {
  it("tem sete linhas e o tema, sem o que mudou de tela", () => {
    montar({ cardCount: 2, budgetCount: 3, onImportPdf: vi.fn(), onSwitchBook: vi.fn() });
    const page = screen.getByRole("region", { name: "Configurações" });
    const rows = within(page)
      .getAllByRole("button")
      .filter((button) => button.querySelector('[data-testid="icon-caret-right"]') !== null)
      .map((button) => button.textContent);
    expect(rows).toEqual([
      "AEditar perfil: AnaRosa",
      "Conta: CasaTrocar ou criar conta do negócio",
      "Categorias15 cadastradas",
      "Formas de pagamento8 cadastradas",
      "Sincronizar com o hubUm programa no seu computador — nunca um servidor de terceiros.",
      "Backup e dadosExportar, restaurar ou apagar",
      "Ajuda e versão",
    ]);
    expect(screen.getByRole("radio", { name: "Sistema" })).toBeTruthy();
    for (const gone of [/Orçamento/, /Faturas/, /Importar PDF/, /Atualização/]) {
      expect(screen.queryByText(gone)).toBeNull();
    }
  });

  it("singular com um cadastro só", () => {
    montar({ categoryCount: 1, paymentMethodCount: 1 });
    expect(screen.getAllByText("1 cadastrada")).toHaveLength(2);
  });

  it.each([
    [/^Categorias/, "category"],
    [/^Formas de pagamento/, "paymentMethod"],
    [/^Ajuda e versão/, "help"],
  ])("%s abre a tela dela", (name, section) => {
    const props = montar();
    fireEvent.click(screen.getByRole("button", { name }));
    expect(props.onOpen).toHaveBeenCalledWith(section);
  });

  it("com onBack é sub-tela e volta; sem ele não há Voltar", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    // Não há dinheiro na tela: nada para o olho esconder.
    expect(screen.queryByRole("button", { name: "Ocultar valores" })).toBeNull();
    cleanup();
    const onBack = vi.fn();
    montar({ onBack });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("Backup e dados: exportar, restaurar, o guardado e apagar por último, em vermelho", () => {
    montar();
    const items = within(abrirDados()).getAllByRole("listitem");
    expect(items.map((item) => item.querySelector(".font-medium")?.textContent)).toEqual([
      "Exportar uma cópia",
      "Restaurar backup",
      "Guardados neste aparelho",
      "Apagar tudo deste aparelho",
    ]);
    expect(items.map((item) => item.querySelector(".text-danger-fg") !== null)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it.each([
    [/^Exportar uma cópia/, "Exportar dados"],
    [/^Restaurar backup/, "Restaurar backup"],
    [/^Apagar tudo deste aparelho/, "Apagar tudo deste aparelho"],
  ])("%s fecha o sheet de dados e o close atrasado dele não fecha a ação", (name, title) => {
    montar();
    const data = abrirDados();
    // No navegador o `close` sai numa tarefa depois; aqui ele é segurado e solto à mão.
    const hold = (event: Event) => event.stopImmediatePropagation();
    window.addEventListener("close", hold, true);
    fireEvent.click(within(data).getByRole("button", { name }));
    window.removeEventListener("close", hold, true);

    expect(data.open).toBe(false);
    expect(aberto().getAttribute("aria-label")).toBe(title);
    fireEvent(data, new Event("close"));
    expect(aberto().getAttribute("aria-label")).toBe(title);

    fireEvent.click(within(aberto()).getByRole("button", { name: "Fechar" }));
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("apagar continua pedindo a palavra exata", () => {
    const props = montar();
    fireEvent.click(within(abrirDados()).getByRole("button", { name: /^Apagar tudo/ }));
    const confirm = () =>
      fireEvent.click(within(aberto()).getByRole("button", { name: "Apagar tudo deste aparelho" }));
    confirm();
    expect(props.onReset).not.toHaveBeenCalled();
    fireEvent.input(screen.getByLabelText(/digite APAGAR/), { target: { value: "APAGAR" } });
    confirm();
    expect(props.onReset).toHaveBeenCalledOnce();
  });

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

  it("mostra lancamentos, tamanho e sem nuvem", async () => {
    montar({ transactionCount: 1284, estimate: async () => 3.2 * 1024 * 1024 });
    abrirDados();
    await waitFor(() =>
      expect(screen.getByText("1.284 lançamentos · 3,2 MB · sem nuvem")).toBeTruthy(),
    );
  });

  it("sem estimate o MB some", async () => {
    montar({ transactionCount: 1, estimate: async () => null });
    abrirDados();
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

  it("conta comercial ativa: nome, ícone, aviso do escopo e contagem das duas contas", () => {
    const onSwitchBook = vi.fn();
    montar({
      book: "business",
      businessName: "Padaria",
      businessIcon: "scissors",
      transactionCount: 30,
      onSwitchBook,
    });
    const row = screen.getByRole("button", { name: /Conta: Padaria/ });
    expect(row.querySelector('[data-testid="icon-scissors"]')).not.toBeNull();
    expect(row.textContent).toContain("Comercial · Cadastros e limites são desta conta.");
    fireEvent.click(row);
    expect(onSwitchBook).toHaveBeenCalledOnce();
    abrirDados();
    expect(screen.getByText("30 lançamentos nas duas contas · sem nuvem")).toBeTruthy();
  });

  it("na Casa, com conta comercial: a linha é da Casa e o aviso continua", () => {
    montar({ book: "personal", businessName: "Padaria", transactionCount: 30 });
    const row = screen.getByRole("button", { name: /Conta: Casa/ });
    expect(row.querySelector('[data-testid="icon-house"]')).not.toBeNull();
    expect(row.textContent).toContain("Pessoal · Cadastros e limites são desta conta.");
    abrirDados();
    expect(screen.getByText("30 lançamentos nas duas contas · sem nuvem")).toBeTruthy();
  });

  it("sem conta comercial a linha convida a criar e a contagem não fala em contas", () => {
    const onSwitchBook = vi.fn();
    // O App pode passar a conta ativa mesmo sem comercial: quem decide é o nome dela.
    montar({ book: "personal", transactionCount: 30, onSwitchBook });
    const row = screen.getByRole("button", { name: /Trocar ou criar conta do negócio/ });
    fireEvent.click(row);
    expect(onSwitchBook).toHaveBeenCalledOnce();
    abrirDados();
    expect(screen.getByText("30 lançamentos · sem nuvem")).toBeTruthy();
  });
});
