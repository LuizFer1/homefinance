import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { card, purchase } from "../../domain/cards/fixtures.fake";
import type { AppState } from "../../domain/model/app-state";
import { category } from "../../domain/model/books.fake";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { listTransactions } from "../../domain/projections/selectors";
import { adjustment, movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { hideValues } from "../privacy/privacy";
import { LEAVE_ROW_MS } from "../ui/leaving-list";
import { Modal } from "../ui/modal";
import { HomePage, type HomePageProps } from "./home-page";

afterEach(() => {
  cleanup();
  hideValues.value = false;
});

type Parts = Parameters<typeof stateOf>[0];
type Extra = Partial<Omit<HomePageProps, "state" | "items">> & {
  more?: Partial<AppState>;
};

const calls = () => ({
  onCompose: vi.fn(),
  onImport: vi.fn(),
  onEdit: vi.fn(),
  onConfirm: vi.fn(),
  onOpenSettings: vi.fn(),
  onOpenStatement: vi.fn(),
  onOpenBills: vi.fn(),
  onOpenInvoices: vi.fn(),
  onOpenSummary: vi.fn(),
});

/** A tela e um `update`: a mesma tela com outros dados, como depois de gravar. */
function renderHome(parts: Parts, extra: Extra = {}) {
  const spies = calls();
  const view = (next: Parts, { more, ...props }: Extra) => {
    const state: AppState = { ...stateOf(next), ...more };
    return (
      <HomePage
        items={listTransactions(state)}
        state={state}
        profile={null}
        today="2026-09-20"
        {...spies}
        {...props}
      />
    );
  };
  const { rerender } = render(view(parts, extra));
  return {
    ...spies,
    update: (next: Parts, changed: Extra = {}) => rerender(view(next, { ...extra, ...changed })),
  };
}

/** O Intl separa "R$" e o valor com espaço não separável. */
const plain = (value: string | null | undefined) => value?.replace(/\u00a0/g, " ");
const text = (id: string) => plain(screen.getByTestId(id).textContent);
/** Marcação sem os desenhos, cujo traçado tem números com vírgula: sobra texto e atributos. */
const markup = (el: Element | null | undefined) =>
  (el?.outerHTML ?? "").replace(/<svg[\s\S]*?<\/svg>/g, "");
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

const salary = tx("salario", "income", 600_000, "2026-09-05");
const goal = reserve("viagem");
const budget = (categoryId: string, limitMinor: number) => ({
  ...ALIVE,
  id: `B-${categoryId}`,
  categoryId,
  limitMinor,
});

describe("HomePage · saldo", () => {
  it("desconta o guardado do disponível e não cita reserva fora do sheet", () => {
    renderHome({
      transactions: [salary],
      reserves: [goal],
      movements: [movement("m1", "viagem", 110_000, "2026-09-10")],
    });
    expect(screen.getByText("Podemos gastar")).toBeDefined();
    expect(screen.getByTestId("total-balance").textContent).toContain("4.900");
    expect(document.body.textContent).not.toMatch(/reserva/i);
  });

  it("na conta comercial o rótulo é Disponível, também no sheet", () => {
    renderHome({ transactions: [salary] }, { book: "business", businessName: "Padaria" });
    expect(screen.queryByText("Podemos gastar")).toBeNull();
    tap(/^Disponível/);
    expect(screen.getByRole("dialog").textContent).toContain("Disponível");
  });

  it("lançamento futuro não mexe no disponível", () => {
    renderHome({ transactions: [salary, tx("ipva", "expense", 100_000, "2026-10-20")] });
    expect(screen.getByTestId("total-balance").textContent).toContain("6.000");
  });
});

describe("HomePage · de onde vem este valor", () => {
  const parts: Parts = {
    transactions: [salary, tx("mercado", "expense", 100_000, "2026-09-08")],
    reserves: [goal],
    movements: [movement("m1", "viagem", 110_000, "2026-09-10")],
  };
  const lines = () =>
    [...screen.getByRole("dialog").querySelectorAll("dl > div")].map((row) =>
      plain(row.textContent),
    );

  it("o toque no valor mostra as parcelas, com sinal, e o mesmo total", () => {
    renderHome(parts);
    expect(screen.queryByRole("dialog")).toBeNull();
    tap(/^Podemos gastar/);
    expect(lines()).toEqual([
      "Tudo que entrouR$ 6.000,00",
      "Tudo que saiu, cartão incluído−R$ 1.000,00",
      "Guardado nas reservas−R$ 1.100,00",
      "Podemos gastarR$ 3.900,00",
    ]);
    expect(screen.getByTestId("total-balance").textContent).toContain("3.900,00");
  });

  it("os ajustes só têm linha quando existem", () => {
    renderHome({ ...parts, adjustments: [adjustment("a1", 25_000)] });
    tap(/^Podemos gastar/);
    expect(lines()).toContain("Ajustes de saldo+R$ 250,00");
    expect(lines().at(-1)).toBe("Podemos gastarR$ 4.150,00");
  });

  it("com Ocultar valores nenhum número aparece, na tela nem no sheet", () => {
    hideValues.value = true;
    renderHome({ ...parts, adjustments: [adjustment("a1", 25_000)] });
    tap(/^Podemos gastar/);
    expect(lines()).toHaveLength(5);
    expect(markup(document.body)).not.toMatch(/\d,\d\d/);
  });

  it("sem o gancho do ajuste o rodapé não aparece", () => {
    renderHome(parts);
    tap(/^Podemos gastar/);
    expect(screen.queryByRole("button", { name: "Ajustar saldo" })).toBeNull();
  });

  it("Ajustar saldo fecha este sheet antes de abrir o outro, e o close atrasado não fecha o segundo", () => {
    const openAtCall: number[] = [];
    function Host() {
      const [open, setOpen] = useState(false);
      const state = stateOf(parts);
      return (
        <>
          <HomePage
            items={listTransactions(state)}
            state={state}
            profile={null}
            today="2026-09-20"
            {...calls()}
            onAdjustBalance={() => {
              openAtCall.push(document.querySelectorAll("dialog[open]").length);
              setOpen(true);
            }}
          />
          <Modal open={open} title="Ajustar saldo" onClose={() => setOpen(false)}>
            ajuste
          </Modal>
        </>
      );
    }
    render(<Host />);
    tap(/^Podemos gastar/);
    const first = screen.getByRole("dialog", { name: "De onde vem este valor" });
    tap("Ajustar saldo");
    expect(openAtCall).toEqual([0]);
    fireEvent(first, new Event("close"));
    expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "Ajustar saldo" })).toBeDefined();
  });

  it("deslizar sobre o sheet não chega ao arraste entre abas", () => {
    renderHome(parts);
    tap(/^Podemos gastar/);
    const swipe = vi.fn();
    document.body.addEventListener("pointerdown", swipe);
    fireEvent.pointerDown(screen.getByText("Tudo que entrou"));
    expect(swipe).not.toHaveBeenCalled();
    document.body.removeEventListener("pointerdown", swipe);
  });

  it("fechar sem ajustar não abre nada", () => {
    const onAdjustBalance = vi.fn();
    renderHome(parts, { onAdjustBalance });
    tap(/^Podemos gastar/);
    tap("Fechar");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onAdjustBalance).not.toHaveBeenCalled();
  });
});

describe("HomePage · cartão a pagar", () => {
  const nu = card("NU");
  const buy = purchase("compra", "NU", "2026-09-19", 8_500);
  const more = { paymentMethods: { NU: nu } };

  it("a compra no cartão sai do disponível na hora; a linha explica quanto e leva às contas", () => {
    const { onOpenBills } = renderHome({ transactions: [salary, buy] }, { more });
    expect(screen.getByTestId("total-balance").textContent).toContain("5.915");
    expect(text("card-debt")).toBe("Já descontados R$ 85,00 do cartão a pagar");
    fireEvent.click(screen.getByTestId("card-debt"));
    expect(onOpenBills).toHaveBeenCalledOnce();
  });

  it("sem compra no cartão a linha não aparece", () => {
    renderHome({ transactions: [salary] }, { more });
    expect(screen.queryByTestId("card-debt")).toBeNull();
  });
});

describe("HomePage · gastamos no mês", () => {
  const categories = Object.fromEntries(
    ["Mercado", "Compras", "Contas", "Pets"].map((name) => [name, category(name, { name })]),
  );
  const month = () => screen.getByRole("region", { name: "Resumo de setembro" });

  it("total do mês e as três maiores categorias, da maior para a menor; o toque abre o Resumo", () => {
    const { onOpenSummary } = renderHome(
      {
        transactions: [
          salary,
          tx("1", "expense", 1_000, "2026-09-08", "Pets"),
          tx("2", "expense", 50_000, "2026-09-08", "Mercado"),
          tx("3", "expense", 20_000, "2026-09-08", "Contas"),
          tx("4", "expense", 30_000, "2026-09-08", "Compras"),
        ],
      },
      { more: { categories } },
    );
    expect(text("month-expense")).toBe("R$ 1.010,00");
    expect(screen.getAllByTestId("top-category").map((row) => plain(row.textContent))).toEqual([
      "Mercado R$ 500,00",
      "Compras R$ 300,00",
      "Contas R$ 200,00",
    ]);
    fireEvent.click(within(month()).getByRole("button"));
    expect(onOpenSummary).toHaveBeenCalledOnce();
  });

  it("com Ocultar valores nenhum número aparece", () => {
    hideValues.value = true;
    renderHome(
      { transactions: [salary, tx("2", "expense", 50_000, "2026-09-08", "Mercado")] },
      { more: { categories } },
    );
    expect(month().textContent).not.toMatch(/\d/);
  });

  it("avisa quanto do mês tem data futura e quanto é estimado", () => {
    renderHome({
      transactions: [
        salary,
        tx("5", "expense", 7_000, "2026-09-28"),
        tx("6", "expense", 3_000, "2026-09-10", null, { estimated: true }),
        // Receita não entra: o cartão fala do que gastamos.
        tx("7", "income", 20_000, "2026-09-29", null, { estimated: true }),
      ],
    });
    expect(text("month-future")).toBe("Inclui R$ 70,00 com data futura");
    expect(text("month-estimated")).toBe("Inclui ~R$ 30,00 estimado");
  });

  it("o ajuste de saldo fica fora da despesa do mês", () => {
    const transactions = [salary, tx("mercado", "expense", 100_000, "2026-09-08")];
    renderHome({ transactions, adjustments: [adjustment("a1", 250_000, "2026-09-12")] });
    expect(screen.getByTestId("total-balance").textContent).toContain("7.500");
    const summary = month().textContent;
    cleanup();

    renderHome({ transactions });
    expect(screen.getByTestId("total-balance").textContent).toContain("5.000");
    expect(month().textContent).toBe(summary);
  });
});

describe("HomePage · versão nova", () => {
  it("o aviso vem entre o cabeçalho e o saldo", () => {
    renderHome({ transactions: [salary] }, { banner: <p>Versão nova</p> });
    const banner = screen.getByText("Versão nova");
    const after = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(screen.getByRole("banner").compareDocumentPosition(banner) & after).toBeTruthy();
    expect(banner.compareDocumentPosition(screen.getByText("Podemos gastar")) & after).toBeTruthy();
  });
});

describe("HomePage · última sincronização", () => {
  it("só aparece quando está atrasada", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByTestId("stale-sync")).toBeNull();
    cleanup();
    renderHome({ transactions: [salary] }, { staleSync: "18 set" });
    expect(text("stale-sync")).toBe("Última sincronização: 18 set");
  });
});

describe("HomePage · precisa de atenção", () => {
  const guess = (n: number) =>
    tx(`e${n}`, "expense", n * 1_000, `2026-08-0${n}`, "M", {
      description: `Conta ${n}`,
      estimated: true,
    });
  const loose = tx("pix", "expense", 12_000, "2026-09-18", null, { description: "PIX Marcos" });
  const more = {
    categories: { M: category("M", { name: "Mercado" }) },
    budgets: { "B-M": budget("M", 10_000) },
  };
  const over = tx("super", "expense", 15_000, "2026-09-03", "M");
  const actions = { onClassify: vi.fn(), onOpenBudgets: vi.fn() };
  const section = () => screen.queryByTestId("attention");
  const list = () => screen.getByRole("list", { name: "Pendências" });
  /** Botões das linhas que valem: a que está saindo é inerte. */
  const rows = () =>
    [...list().querySelectorAll("li:not([inert]) button")].map(
      (b) => b.getAttribute("aria-label") ?? plain(b.textContent),
    );
  const leaving = () => list().querySelectorAll("li[inert]");
  const confirm = (n: number) => screen.getByRole("button", { name: `Confirmar Conta ${n}` });
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("some quando está tudo em dia", () => {
    renderHome({ transactions: [{ ...salary, categoryId: "M" }] }, { ...actions, more });
    expect(section()).toBeNull();
    expect(screen.queryByText("Precisa de atenção")).toBeNull();
  });

  it("confirmar primeiro, depois sem categoria, depois limites, cada um com o seu destino", () => {
    const spies = { onClassify: vi.fn(), onOpenBudgets: vi.fn() };
    const { onConfirm } = renderHome({ transactions: [guess(1), loose, over] }, { ...spies, more });
    expect(rows()).toEqual([
      "Confirmar Conta 1",
      "PIX MarcosSem categoria · R$ 120,00Classificar",
      "Mercado passou do limiteR$ 50,00 além do definidoVer",
    ]);
    const [first, second, third] = list().querySelectorAll("button");
    fireEvent.click(first as HTMLElement);
    fireEvent.click(second as HTMLElement);
    fireEvent.click(third as HTMLElement);
    expect(onConfirm.mock.calls[0]?.[0].id).toBe("e1");
    expect(spies.onClassify).toHaveBeenCalledOnce();
    expect(spies.onOpenBudgets).toHaveBeenCalledOnce();
  });

  it("a confirmar diz o mês e o valor, também para o leitor de tela, em alvo de 44 px ou mais", () => {
    renderHome({ transactions: [guess(1)] });
    const button = confirm(1);
    expect(button.className).toContain("min-h-16");
    expect(plain(button.textContent)).toContain("Ago 2026 · ~R$ 10,00");
    const described = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(plain(described?.textContent)).toBe("Ago 2026 · ~R$ 10,00");
  });

  it("até 3 a confirmar; acima disso, Ver todas abre no lugar e o foco vai para a primeira nova", () => {
    renderHome({ transactions: [1, 2, 3].map(guess) });
    expect(rows()).toHaveLength(3);
    cleanup();

    renderHome({ transactions: [1, 2, 3, 4, 5].map(guess) });
    expect(rows()).toHaveLength(4);
    const more = screen.getByRole("button", { name: "Ver todas as 5" });
    more.focus();
    fireEvent.click(more);
    expect(rows()).toEqual([1, 2, 3, 4, 5].map((n) => `Confirmar Conta ${n}`));
    expect(document.activeElement).toBe(confirm(4));
  });

  it("a linha confirmada recolhe, sai no prazo e não volta", () => {
    const { update } = renderHome({ transactions: [guess(1), guess(2)] });
    update({ transactions: [{ ...guess(1), estimated: false }, guess(2)] });
    expect(rows()).toEqual(["Confirmar Conta 2"]);
    expect(leaving()).toHaveLength(1);
    wait(LEAVE_ROW_MS);
    expect(leaving()).toHaveLength(0);
    expect(list().textContent).not.toContain("Conta 1");
  });

  it("duas confirmações seguidas: a segunda não reaparece nem repete a saída da primeira", () => {
    const { update } = renderHome({ transactions: [1, 2, 3].map(guess) });
    const done = (n: number) => ({ ...guess(n), estimated: false });
    update({ transactions: [done(1), guess(2), guess(3)] });
    wait(100);
    update({ transactions: [done(1), done(2), guess(3)] });
    expect(leaving()).toHaveLength(2);
    // A primeira sai no prazo dela, sem recomeçar com a segunda.
    wait(LEAVE_ROW_MS - 100);
    expect(leaving()).toHaveLength(1);
    expect(leaving()[0]?.textContent).toContain("Conta 2");
    wait(100);
    expect(leaving()).toHaveLength(0);
    expect(rows()).toEqual(["Confirmar Conta 3"]);
  });

  it("a última segura a seção até recolher, com o título junto, e então some tudo", () => {
    const { update } = renderHome({ transactions: [guess(1)] });
    update({ transactions: [{ ...guess(1), estimated: false }] });
    expect(section()?.dataset.open).toBe("false");
    expect(section()?.textContent).toContain("Conta 1");
    wait(LEAVE_ROW_MS - 1);
    expect(section()).not.toBeNull();
    wait(1);
    expect(section()).toBeNull();
  });

  it("item novo com a última ainda saindo: a mesma seção fica, sem piscar", () => {
    const { update } = renderHome({ transactions: [guess(1)] }, actions);
    const before = section();
    update({ transactions: [{ ...guess(1), estimated: false }] });
    wait(100);
    update({ transactions: [{ ...guess(1), estimated: false }, loose] });
    expect(section()).toBe(before);
    expect(section()?.dataset.open).toBe("true");
    wait(LEAVE_ROW_MS * 2);
    expect(section()).toBe(before);
    expect(rows()).toHaveLength(1);
    expect(list().textContent).not.toContain("Conta 1");
  });

  it("antes do boot as linhas trocam no lugar, sem recolher nem abrir", () => {
    const { update } = renderHome({ transactions: [guess(1)] }, { live: false });
    update({ transactions: [guess(1), guess(2)] });
    expect(list().querySelectorAll('li[data-open="false"], .hf-collapse-body')).toHaveLength(0);
    update({ transactions: [guess(2)] });
    expect(leaving()).toHaveLength(0);
    update({ transactions: [salary] });
    expect(section()).toBeNull();
  });

  it("o foco vai para a linha seguinte e, na última, para o título seguinte", () => {
    const { update } = renderHome({ transactions: [guess(1), guess(2)] });
    const done = (n: number) => ({ ...guess(n), estimated: false });
    confirm(1).focus();
    update({ transactions: [done(1), guess(2)] });
    expect(document.activeElement).toBe(confirm(2));
    update({ transactions: [done(1), done(2)] });
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Últimos lançamentos" }),
    );
  });

  it("sem seção abaixo o foco vai para o saldo, e não para o body", () => {
    const later = { ...salary, id: "bonus", occurredOn: "2026-09-25", estimated: true };
    const { update } = renderHome({ transactions: [later] });
    screen.getByRole("button", { name: /^Confirmar/ }).focus();
    update({ transactions: [{ ...later, estimated: false }] });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Podemos gastar/ }));
  });

  it("com o sheet da ação ainda aberto o foco espera ele fechar", () => {
    const { update } = renderHome({ transactions: [guess(1), guess(2)] });
    confirm(1).focus();
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.showModal();
    (document.activeElement as HTMLElement | null)?.blur();
    update({ transactions: [{ ...guess(1), estimated: false }, guess(2)] });
    expect(document.activeElement).not.toBe(confirm(2));
    dialog.close();
    fireEvent(dialog, new Event("close"));
    expect(document.activeElement).toBe(confirm(2));
    dialog.remove();
  });

  it("quem está com o foco em outro lugar não é puxado", () => {
    const { update } = renderHome({ transactions: [guess(1), guess(2)] });
    confirm(1).focus();
    const eye = screen.getByRole("button", { name: "Ocultar valores" });
    eye.focus();
    update({ transactions: [{ ...guess(1), estimated: false }, guess(2)] });
    expect(document.activeElement).toBe(eye);
  });

  it("vários sem categoria e vários limites seguem em uma linha cada", () => {
    renderHome(
      {
        transactions: [
          loose,
          { ...loose, id: "p2" },
          over,
          tx("cine", "expense", 9_000, "2026-09-04", "L"),
          tx("bus", "expense", 9_000, "2026-09-04", "T"),
        ],
      },
      {
        ...actions,
        more: {
          categories: {
            ...more.categories,
            L: category("L", { name: "Lazer" }),
            T: category("T", { name: "Transporte" }),
          },
          budgets: {
            ...more.budgets,
            "B-L": budget("L", 10_000),
            "B-T": budget("T", 10_000),
          },
        },
      },
    );
    expect(rows()).toEqual([
      "2 lançamentos sem categoriaClassificar um a umClassificar",
      "Mercado passou do limiteLazer e Transporte estão pertoVer",
    ]);
  });

  it("com Ocultar valores nenhum número de dinheiro aparece, nem em atributo", () => {
    hideValues.value = true;
    renderHome({ transactions: [guess(1), loose, over] }, { ...actions, more });
    expect(rows()).toHaveLength(3);
    expect(markup(section())).not.toMatch(/\d,\d\d/);
  });
});

describe("HomePage · últimos lançamentos", () => {
  const spend = (n: number, date: string) =>
    tx(`g${n}`, "expense", n * 1_000, date, null, { description: `Gasto ${n}` });
  const shown = () =>
    screen
      .queryAllByRole("button", { name: /^Editar / })
      .map((b) => b.getAttribute("aria-label")?.replace("Editar ", ""));

  it("três, do mais novo, até hoje: o que tem data futura não entra", () => {
    const { onOpenStatement, onEdit } = renderHome({
      transactions: [
        spend(1, "2026-09-17"),
        spend(2, "2026-09-18"),
        spend(3, "2026-09-19"),
        spend(4, "2026-09-20"),
        spend(5, "2026-09-21"),
      ],
    });
    expect(shown()).toEqual(["Gasto 4", "Gasto 3", "Gasto 2"]);
    expect(screen.queryByTestId("day-total")).toBeNull();
    tap("Editar Gasto 4");
    expect(onEdit.mock.calls[0]?.[0].id).toBe("g4");
    tap("Ver extrato");
    expect(onOpenStatement).toHaveBeenCalledOnce();
  });

  it("só com data futura a seção some, sem o convite do primeiro lançamento", () => {
    renderHome({ transactions: [spend(5, "2026-09-21")] });
    expect(screen.queryByRole("heading", { name: "Últimos lançamentos" })).toBeNull();
    expect(screen.queryByText("Nenhum lançamento ainda")).toBeNull();
    expect(screen.getByRole("heading", { name: "Próximas contas" })).toBeDefined();
  });

  it("sem lançamento algum valem o convite e a importação", () => {
    const { onImport, onCompose } = renderHome({});
    tap("Importar fatura ou extrato");
    expect(onImport).toHaveBeenCalledOnce();
    tap("Primeiro lançamento");
    expect(onCompose).toHaveBeenCalledWith("expense");
    expect(screen.queryByRole("region", { name: /Resumo de/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver extrato" })).toBeNull();
  });

  it("com lançamentos a importação saiu daqui", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByRole("button", { name: "Importar fatura ou extrato" })).toBeNull();
  });
});

describe("HomePage · próximas contas", () => {
  const ahead = (id: string, date: string, extra: Partial<Transaction> = {}) =>
    tx(id, "expense", 10_000, date, null, { description: id, ...extra });
  const region = () => screen.getByRole("region", { name: "Próximas contas" });
  const titles = () =>
    [...region().querySelectorAll("li")].map(
      (li) => li.querySelector(".line-clamp-3")?.textContent,
    );

  it("as três próximas saídas; receita, transferência e oculto ficam de fora", () => {
    const { onOpenBills, onEdit } = renderHome({
      transactions: [
        { ...salary, id: "bonus", occurredOn: "2026-09-21" },
        ahead("Entre contas", "2026-09-21", { reportState: "transfer" }),
        ahead("Surpresa", "2026-09-22", { reportState: "hidden" }),
        ahead("IPVA", "2026-10-20"),
        ahead("Seguro", "2026-09-23"),
        ahead("Escola", "2026-09-24"),
        ahead("Dentista", "2027-01-05"),
      ],
    });
    expect(titles()).toEqual(["Seguro", "Escola", "IPVA"]);
    tap("Ver todas");
    expect(onOpenBills).toHaveBeenCalledOnce();
    fireEvent.click(within(region()).getByRole("button", { name: /Seguro/ }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "Seguro" }));
    expect(onOpenBills).toHaveBeenCalledOnce();
  });

  it("a fatura abre naquele cartão e mês, e não na lista das contas", () => {
    const { onOpenBills, onOpenInvoices } = renderHome(
      { transactions: [purchase("compra", "NU", "2026-09-19", 8_500)] },
      { more: { paymentMethods: { NU: card("NU") } } },
    );
    fireEvent.click(within(region()).getByRole("button", { name: /Fatura/ }));
    expect(onOpenInvoices).toHaveBeenCalledExactlyOnceWith("NU", "2026-10");
    expect(onOpenBills).not.toHaveBeenCalled();
  });

  it("some quando não há nada por vir", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByRole("heading", { name: "Próximas contas" })).toBeNull();
  });
});

describe("HomePage · movimento", () => {
  const spend = (id: string, minor: number, category: string | null = null) =>
    tx(id, "expense", minor, "2026-09-20", category);
  const categories = {
    M: category("M", { name: "Mercado" }),
    P: category("P", { name: "Pets" }),
  };

  /** Devolve um "gravou": a mesma tela com outros lançamentos. */
  function mount(first: Transaction[], freshId: string | null = null, live = true) {
    const view = (rows: Transaction[], fresh: string | null, on = live) => {
      const state = { ...stateOf({ transactions: rows }), categories };
      return (
        <HomePage
          live={on}
          items={listTransactions(state)}
          state={state}
          profile={null}
          today="2026-09-20"
          freshId={fresh}
          {...calls()}
        />
      );
    };
    const { rerender } = render(view(first, freshId));
    return (rows: Transaction[], fresh: string | null = null, on = live) =>
      rerender(view(rows, fresh, on));
  }
  const change = () => screen.getByTestId("total-balance").parentElement?.dataset.change;
  it("o saldo não anima ao abrir; depois diz para que lado mudou", () => {
    const update = mount([salary]);
    expect(change()).toBeUndefined();
    update([salary, spend("a", 1_000)]);
    expect(change()).toBe("down");
    update([salary]);
    expect(change()).toBe("up");
  });

  it("antes do boot absorve as mudanças sem animar; depois, o sync que chega anima", () => {
    const rows = [salary, spend("a", 1_000, "M"), spend("b", 3_000, "P")];
    const update = mount(rows, null, false);
    update([...rows, spend("c", 6_000, "M")], null, false);
    expect(change()).toBeUndefined();
    expect(document.querySelectorAll("[data-grow]")).toHaveLength(0);
    update([...rows, spend("c", 6_000, "M")], null, true);
    expect(change()).toBeUndefined();
    update([...rows, spend("c", 6_000, "M"), spend("d", 500, "P")], null, true);
    expect(change()).toBe("down");
    expect(document.querySelectorAll("[data-grow]").length).toBeGreaterThan(0);
  });

  it("com valores ocultos não anima, nem guarda o movimento para quando mostrar", () => {
    const update = mount([salary]);
    act(() => {
      hideValues.value = true;
    });
    update([salary, spend("a", 1_000)]);
    expect(change()).toBeUndefined();
    act(() => {
      hideValues.value = false;
    });
    expect(change()).toBeUndefined();
  });

  it("ocultar e mostrar não repete o movimento que já tocou", () => {
    const update = mount([salary]);
    update([salary, spend("a", 1_000)]);
    act(() => {
      hideValues.value = true;
    });
    act(() => {
      hideValues.value = false;
    });
    expect(change()).toBeUndefined();
  });

  it("a barra só cresce quando a fatia muda, cada divisa a partir de onde estava", () => {
    const rows = [salary, spend("a", 1_000, "M"), spend("b", 3_000, "P")];
    const grown = () => [...document.querySelectorAll<HTMLElement>("[data-grow]")];
    const update = mount(rows);
    expect(grown()).toHaveLength(0);
    update([...rows, spend("c", 6_000, "M")]);
    // Mercado passou de 25% para 70% e tomou a frente; a soma das duas segue em 100%.
    expect(grown()).toHaveLength(1);
    expect(screen.getAllByTestId("top-category")[0]?.textContent).toContain("Mercado");
    expect(grown()[0]?.style.getPropertyValue("--hf-from")).toBe("translateX(-25%)");
    expect(grown()[0]?.style.transform).toMatch(/^translateX\(-30(\.0+\d*)?%\)$/);
  });

  it("abrir a tela não põe linha nenhuma em movimento", () => {
    mount([salary, spend("a", 1_000), tx("f", "expense", 2_000, "2026-09-28")]);
    for (const li of document.querySelectorAll("li")) expect(li.className).not.toMatch(/starting/);
  });

  it("só o recém-salvo recebe a marca na lista", () => {
    const update = mount([salary, spend("a", 1_000)]);
    expect(document.querySelector("[data-fresh]")).toBeNull();
    update([salary, spend("a", 1_000), spend("b", 2_000)], "b");
    const marked = document.querySelectorAll("[data-fresh]");
    expect(marked).toHaveLength(1);
    expect(marked[0]?.textContent).toContain("20,00");
  });
});
