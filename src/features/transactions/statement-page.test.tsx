import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { listTransactions } from "../../domain/projections/selectors";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { hideValues } from "../privacy/privacy";
import { StatementPage } from "./statement-page";

afterEach(() => {
  cleanup();
  hideValues.value = false;
});

const TODAY = "2026-12-27";
const CAT = "cat-casa";
const SAUDE = "cat-saude";
const PAGAMENTO = "cat-pagamento";

const DEFAULT = [
  tx("nov", "expense", 4_000, "2026-11-10", null, { description: "Dentista" }),
  tx("pao", "expense", 1_000, "2026-12-05", CAT, { description: "Padária Pão Quente" }),
  tx("sal", "income", 9_000, "2026-12-27", null, { description: "Salário" }),
  tx("seg", "expense", 500, "2026-12-30", null, { description: "Seguro do carro" }),
  tx("ipva", "expense", 7_000, "2027-02-15", null, { description: "IPVA" }),
];

const category = (id: string, name: string, kind: "expense" | "income") => ({
  ...ALIVE,
  id,
  name,
  icon: "house",
  color: "sky" as const,
  kind,
});

function setup(transactions: Transaction[] = DEFAULT, users: User[] = []) {
  const state = {
    ...stateOf({ transactions }),
    categories: {
      [CAT]: category(CAT, "Casa", "expense"),
      [SAUDE]: category(SAUDE, "Saúde", "expense"),
      [PAGAMENTO]: category(PAGAMENTO, "Pagamento", "income"),
    },
    users: Object.fromEntries(users.map((user) => [user.id, user])),
  };
  const props = { onEdit: vi.fn(), onCompose: vi.fn(), onImport: vi.fn() };
  const view = render(
    <StatementPage
      items={listTransactions(state)}
      state={state}
      today={TODAY}
      currentUserId={null}
      {...props}
    />,
  );
  return { ...props, ...view };
}

const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const field = () => screen.getByLabelText("Buscar lançamento") as HTMLInputElement;
const search = (value: string) => fireEvent.input(field(), { target: { value } });
const rows = () =>
  screen
    .queryAllByRole("button", { name: /^Editar / })
    .map((b) => b.getAttribute("aria-label")?.replace("Editar ", ""));
/** Abre um filtro da fileira e toca na opção: aplica na hora. */
const filterBy = (filter: string, option: string) => {
  tap(filter);
  fireEvent.click(
    within(screen.getByRole("group", { name: filter })).getByRole("button", { name: option }),
  );
};
const next = () => screen.getByRole("button", { name: "Próximo mês" }) as HTMLButtonElement;
const atEnd = () => next().getAttribute("aria-disabled") === "true";
/** O link de todos os meses, com qualquer contagem; `null` quando não aparece. */
const everywhere = () =>
  screen.queryByRole("button", { name: /^Buscar em todos os meses/ }) as HTMLButtonElement | null;
const status = () => screen.getByRole("status").textContent;
const summary = () =>
  screen.getByTestId("statement-summary").textContent?.replace(/\u00a0/g, " ") ?? "";

describe("mês", () => {
  it("abre no mês corrente, com o resumo do que está na lista", () => {
    setup();
    expect(rows()).toEqual(["Seguro do carro", "Salário", "Padária Pão Quente"]);
    expect(summary()).toBe("3 lançamentos · entrou R$ 90,00 · saiu R$ 15,00");
  });

  it("o dia que não chegou leva 'Ainda vem', e hoje leva 'Hoje'", () => {
    setup();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Ainda vem · qua, 30 dez",
      "Hoje · dom, 27 dez",
      "Sáb, 5 dez",
    ]);
  });

  it("volta, e avança até o mês do último lançamento, mesmo no ano seguinte", () => {
    setup();
    tap("Mês anterior");
    expect(rows()).toEqual(["Dentista"]);

    tap("Próximo mês");
    tap("Próximo mês");
    // Janeiro não tem nada: texto próprio, nem convite nem "nada encontrado".
    expect(screen.getByText("Nenhum lançamento em janeiro de 2027.")).toBeDefined();
    expect(screen.queryByText("Nenhum lançamento ainda")).toBeNull();
    expect(screen.queryByRole("region", { name: "Nada encontrado" })).toBeNull();

    tap("Próximo mês");
    expect(rows()).toEqual(["IPVA"]);
    expect(screen.getByText("Ainda vem · seg, 15 fev 2027")).toBeDefined();
    expect(atEnd()).toBe(true);
  });

  it("sem lançamento futuro a seta para no mês corrente, ainda que o último seja antigo", () => {
    setup(DEFAULT.slice(0, 1));
    expect(atEnd()).toBe(true);
    expect(screen.getByText("Nenhum lançamento em dezembro.")).toBeDefined();
  });

  it("a lista entra pelo lado do mês escolhido, e não se move ao abrir", () => {
    const { container } = setup();
    const dir = () => container.querySelector(".hf-screen")?.getAttribute("data-dir") ?? null;
    expect(dir()).toBeNull();
    tap("Mês anterior");
    expect(dir()).toBe("back");
    tap("Próximo mês");
    expect(dir()).toBe("next");
  });
});

describe("busca", () => {
  it("acha no mês, sem acento, e o resumo segue o recorte", () => {
    setup();
    search("padaria");
    expect(rows()).toEqual(["Padária Pão Quente"]);
    expect(summary()).toBe("1 lançamento · entrou R$ 0,00 · saiu R$ 10,00");
  });

  it("digitar não remonta o campo nem a lista, e nenhuma linha entra em movimento", () => {
    const { container } = setup();
    const input = field();
    const list = container.querySelector(".hf-screen");
    input.focus();
    search("padaria");
    search("");
    expect(field()).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(container.querySelector(".hf-screen")).toBe(list);
    for (const li of container.querySelectorAll("li")) expect(li.className).not.toMatch(/starting/);
  });

  it("sem resultado no mês, 'Buscar em todos os meses' acha e vira 'Só dezembro'", () => {
    setup();
    search("dentista");
    expect(screen.getByRole("heading", { name: "Nada com “dentista” em dezembro" })).toBeDefined();

    tap("Buscar em todos os meses (1)");
    expect(rows()).toEqual(["Dentista"]);

    tap("Só dezembro");
    expect(rows()).toEqual([]);
  });

  it("com resultado no mês o link também aparece; sem recorte, não", () => {
    setup();
    expect(everywhere()).toBeNull();
    search("a");
    tap("Buscar em todos os meses (5)");
    expect(rows()).toContain("IPVA");
    expect(rows()).toContain("Dentista");
  });

  it("escolher um mês com a busca em todos volta a valer só aquele mês", () => {
    setup();
    search("a");
    tap("Buscar em todos os meses (5)");
    tap("Mês anterior");
    expect(rows()).toEqual(["Dentista"]);
    expect(everywhere()).not.toBeNull();
  });

  it("limpar volta ao mês, com o foco no campo, e a busca seguinte começa nele", () => {
    setup();
    search("a");
    tap("Buscar em todos os meses (5)");
    search("xyz");
    expect(screen.getByRole("heading", { name: "Nada com “xyz” em nenhum mês" })).toBeDefined();
    tap("Limpar busca");
    expect(rows()).toHaveLength(3);
    expect(document.activeElement).toBe(field());

    search("dentista");
    expect(rows()).toEqual([]);
    tap("Apagar busca");
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());
  });

  it("apagar letra a letra e digitar outra palavra continua procurando em todos os meses", () => {
    setup();
    search("ipva");
    tap("Buscar em todos os meses (1)");
    for (const text of ["ipv", "ip", "i", ""]) search(text);
    // Sem recorte a tela é o mês, não a lista inteira.
    expect(rows()).toHaveLength(3);
    search("dentista");
    expect(rows()).toEqual(["Dentista"]);
    expect(screen.getByRole("button", { name: "Só dezembro" })).toBeDefined();
  });

  it("o × da busca volta a valer só o mês", () => {
    setup();
    search("ipva");
    tap("Buscar em todos os meses (1)");
    tap("Apagar busca");
    search("dentista");
    expect(rows()).toEqual([]);
    expect(everywhere()).not.toBeNull();
  });

  it("sem nada fora do mês o link não aparece, mas desligar continua à mão", () => {
    setup();
    search("salario");
    expect(everywhere()).toBeNull();
    search("xyz");
    expect(everywhere()).toBeNull();

    search("a");
    tap("Buscar em todos os meses (5)");
    search("salario");
    const off = screen.getByRole("button", { name: "Só dezembro" });
    off.focus();
    fireEvent.click(off);
    // O link some ao desligar: o foco não pode cair no body.
    expect(everywhere()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Categoria" }));
  });

  it("Enter tira o foco do campo, para o teclado do celular recolher", () => {
    setup();
    field().focus();
    search("salario");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(document.activeElement).not.toBe(field());
    expect(field().value).toBe("salario");
  });

  it("o leitor de tela ouve o resultado, e só com busca ou filtro", () => {
    setup();
    const region = screen.getByRole("status");
    expect(region.closest(".hf-screen")).toBeNull();
    expect(status()).toBe("");
    search("s");
    expect(status()).toBe("2 lançamentos");
    search("salario");
    expect(status()).toBe("1 lançamento");
    search("dentista");
    expect(status()).toBe("Nada encontrado em dezembro");
    tap("Buscar em todos os meses (1)");
    expect(status()).toBe("1 lançamento");
    search("xyz");
    expect(status()).toBe("Nada encontrado em nenhum mês");
    tap("Apagar busca");
    expect(status()).toBe("");
    expect(screen.getByRole("status")).toBe(region);
  });
});

describe("filtros", () => {
  it("a fileira já nasce à vista; filtrar recorta o mês e oferece todos os meses", () => {
    setup();
    tap("Tipo");
    fireEvent.click(
      within(screen.getByRole("group", { name: "Tipo" })).getByRole("button", { name: "Despesas" }),
    );
    expect(rows()).toEqual(["Seguro do carro", "Padária Pão Quente"]);
    tap("Buscar em todos os meses (4)");
    expect(rows()).toHaveLength(4);
    tap("Limpar");
    expect(rows()).toHaveLength(3);
  });

  it("tirar o filtro com busca ativa, ou a busca com filtro ativo, segue em todos os meses", () => {
    setup();
    const pickType = (name: string) => {
      tap("Tipo");
      const group = screen.getByRole("group", { name: "Tipo" });
      fireEvent.click(within(group).getByRole("button", { name }));
    };
    search("dentista");
    tap("Buscar em todos os meses (1)");
    pickType("Receitas");
    expect(rows()).toEqual([]);
    tap("Limpar");
    expect(rows()).toEqual(["Dentista"]);

    pickType("Despesas");
    tap("Apagar busca");
    expect(rows()).toHaveLength(4);
    tap("Limpar");
    expect(rows()).toHaveLength(3);
  });

  it("sem resultado, limpar os filtros devolve o foco à fileira", () => {
    setup(DEFAULT.slice(2, 4));
    tap("Categoria");
    fireEvent.click(
      within(screen.getByRole("group", { name: "Categoria" })).getByRole("button", {
        name: "Casa",
      }),
    );
    expect(
      screen.getByRole("heading", { name: "Nada com esses filtros em nenhum mês" }),
    ).toBeDefined();
    tap("Limpar filtros");
    expect(rows()).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Categoria" }));
  });

  it("deslizar sobre a fileira não chega ao arraste entre abas", () => {
    const { container } = setup();
    const swipe = vi.fn();
    container.addEventListener("pointerdown", swipe);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Pagamento" }));
    expect(swipe).not.toHaveBeenCalled();
    fireEvent.pointerDown(field());
    expect(swipe).toHaveBeenCalledOnce();
  });
});

describe("opções dos filtros", () => {
  const user = (id: string, name: string): User => ({
    ...ALIVE,
    id,
    name,
    color: "sky",
    avatar: null,
  });

  it("escolher aplica na hora, recolhe as opções e o botão passa a mostrar o valor", async () => {
    setup();
    filterBy("Categoria", "Casa");
    expect(rows()).toEqual(["Padária Pão Quente"]);
    expect(screen.queryByRole("group", { name: "Categoria" })).toBeNull();
    const button = screen.getByRole("button", { name: "Categoria: Casa" });
    expect(button.textContent).toBe("Casa");
    // A opção tocada saiu da tela: o foco volta ao botão do filtro.
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it("uma lista de opções por vez, e tocar no mesmo botão fecha", () => {
    setup();
    tap("Categoria");
    tap("Tipo");
    expect(screen.queryByRole("group", { name: "Categoria" })).toBeNull();
    expect(screen.getByRole("group", { name: "Tipo" })).toBeDefined();
    tap("Tipo");
    expect(screen.queryByRole("group", { name: "Tipo" })).toBeNull();
  });

  it("combina filtros e remove um a um pelo ×", () => {
    setup();
    filterBy("Tipo", "Despesas");
    expect(rows()).toHaveLength(2);
    filterBy("Categoria", "Casa");
    expect(rows()).toHaveLength(1);

    tap("Remover filtro Despesas");
    expect(screen.queryByRole("button", { name: "Remover filtro Despesas" })).toBeNull();
    expect(rows()).toHaveLength(1);
    tap("Remover filtro Casa");
    expect(rows()).toHaveLength(3);
  });

  it("com tipo escolhido só as categorias dele são oferecidas", () => {
    setup();
    filterBy("Tipo", "Despesas");
    tap("Categoria");
    const options = within(screen.getByRole("group", { name: "Categoria" }));
    expect(options.getByRole("button", { name: "Casa" })).toBeDefined();
    expect(options.queryByRole("button", { name: "Pagamento" })).toBeNull();
  });

  it("trocar o tipo solta a categoria que deixou de servir, e mantém a que serve", () => {
    setup();
    filterBy("Categoria", "Casa");
    filterBy("Tipo", "Receitas");
    expect(screen.queryByRole("button", { name: "Remover filtro Casa" })).toBeNull();
    expect(rows()).toEqual(["Salário"]);

    tap("Remover filtro Receitas");
    filterBy("Categoria", "Casa");
    filterBy("Tipo", "Despesas");
    expect(screen.getByRole("button", { name: "Remover filtro Casa" })).toBeDefined();
  });

  it("a categoria escolhida vem marcada e antes das outras; 'Todas' solta o filtro", () => {
    setup();
    filterBy("Categoria", "Saúde");
    tap("Categoria: Saúde");
    const group = within(screen.getByRole("group", { name: "Categoria" }));
    expect(group.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Todas",
      "Sem categoria",
      "Saúde",
      "Casa",
      "Pagamento",
    ]);
    expect(group.getByRole("button", { name: "Saúde" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(group.getByRole("button", { name: "Todas" }));
    expect(rows()).toHaveLength(3);
  });

  it("'Sem categoria' e 'Sem forma de pagamento' recortam o que não tem", () => {
    setup([
      ...DEFAULT,
      tx("pix", "expense", 300, "2026-12-06", CAT, {
        description: "Pão no Pix",
        paymentMethodId: "PIX",
      }),
    ]);
    filterBy("Categoria", "Sem categoria");
    expect(rows()).toEqual(["Seguro do carro", "Salário"]);
    tap("Remover filtro Sem categoria");
    filterBy("Pagamento", "Sem forma de pagamento");
    expect(rows()).toEqual(["Seguro do carro", "Salário", "Padária Pão Quente"]);
  });

  it("'Quem lançou' só aparece com mais de um perfil", () => {
    setup(DEFAULT, [user("U1", "Ana")]);
    expect(screen.queryByRole("button", { name: "Quem lançou" })).toBeNull();
    cleanup();

    setup(
      DEFAULT.map((item) => (item.id === "pao" ? { ...item, userId: "U1" } : item)),
      [user("U1", "Ana"), user("U2", "Bia")],
    );
    filterBy("Quem lançou", "Ana");
    expect(rows()).toEqual(["Padária Pão Quente"]);
    expect(screen.getByRole("button", { name: "Quem lançou: Ana" })).toBeDefined();
  });

  it("o toque nas opções não chega ao arraste entre abas", () => {
    const { container } = setup();
    const swipe = vi.fn();
    container.addEventListener("pointerdown", swipe);
    tap("Categoria");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Todas" }));
    expect(swipe).not.toHaveBeenCalled();
  });

  it("o oculto entra na busca com o selo, e o resumo não o soma", () => {
    setup([
      ...DEFAULT,
      tx("ze", "expense", 500, "2026-12-08", CAT, {
        description: "Padaria do Zé",
        reportState: "hidden",
      }),
    ]);
    search("padaria");
    expect(rows()).toEqual(["Padaria do Zé", "Padária Pão Quente"]);
    expect(screen.getByText("Oculto")).toBeDefined();
    expect(summary()).toBe("2 lançamentos · entrou R$ 0,00 · saiu R$ 10,00");
  });

  it("com busca e filtro juntos a mensagem cita os dois, e limpar solta os dois", () => {
    setup();
    filterBy("Tipo", "Receitas");
    search("xyz");
    expect(
      screen.getByRole("heading", { name: "Nada com “xyz” e esses filtros em nenhum mês" }),
    ).toBeDefined();
    tap("Limpar busca e filtros");
    expect(rows()).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Categoria" }));
  });
});

describe("lista longa", () => {
  /** `perDay` por dia, do dia 28 para trás, a partir de dezembro e mês a mês. */
  const many = (count: number, perDay: number) =>
    Array.from({ length: count }, (_, i) => {
      const day = Math.floor(i / perDay);
      const month = 12 - Math.floor(day / 28);
      const date = `2026-${String(month).padStart(2, "0")}-${String(28 - (day % 28)).padStart(2, "0")}`;
      return tx(`t${String(i).padStart(4, "0")}`, "expense", 100, date, null, {
        description: `Compra ${i}`,
      });
    });
  const more = () => screen.queryByRole("button", { name: "Mostrar mais" });

  it("em todos os meses desenha 200 por vez, e o resumo conta todos", () => {
    setup(many(450, 2));
    search("compra");
    tap("Buscar em todos os meses (450)");
    expect(rows()).toHaveLength(200);
    expect(summary()).toBe("450 lançamentos · entrou R$ 0,00 · saiu R$ 450,00");
    expect(status()).toBe("450 lançamentos");

    tap("Mostrar mais");
    expect(rows()).toHaveLength(400);
    tap("Mostrar mais");
    expect(rows()).toHaveLength(450);
    expect(more()).toBeNull();
    // O botão sumiu: o foco segue na primeira linha que ele trouxe.
    expect(document.activeElement).toBe(screen.getAllByRole("button", { name: /^Editar / })[400]);
  });

  it("mudar a busca ou o filtro volta a 200", () => {
    setup(many(450, 2));
    search("compra");
    tap("Buscar em todos os meses (450)");
    tap("Mostrar mais");
    search("compr");
    expect(rows()).toHaveLength(200);

    tap("Mostrar mais");
    tap("Tipo");
    fireEvent.click(
      within(screen.getByRole("group", { name: "Tipo" })).getByRole("button", { name: "Despesas" }),
    );
    expect(rows()).toHaveLength(200);

    tap("Mostrar mais");
    tap("Mês anterior");
    tap("Buscar em todos os meses (450)");
    expect(rows()).toHaveLength(200);
  });

  it("não corta um dia ao meio: o total do dia é a soma do dia inteiro", () => {
    setup(many(450, 3));
    search("compra");
    tap("Buscar em todos os meses (450)");
    expect(rows()).toHaveLength(198);
    const totals = screen.getAllByTestId("day-total").map((el) => el.textContent);
    expect(new Set(totals).size).toBe(1);
  });

  it("um dia sozinho maior que a página aparece inteiro, e a lista segue andando", () => {
    setup(many(520, 260));
    search("compra");
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    tap("Buscar em todos os meses (520)");
    expect(rows()).toHaveLength(260);
    tap("Mostrar mais");
    expect(rows()).toHaveLength(520);
  });

  it("o mês não tem corte", () => {
    setup(many(260, 10));
    expect(rows()).toHaveLength(260);
    expect(more()).toBeNull();
  });
});

describe("resto da tela", () => {
  it("'Importar PDF' abre a importação e a linha abre a edição", () => {
    const { onImport, onEdit } = setup();
    tap("Importar PDF");
    expect(onImport).toHaveBeenCalledOnce();
    tap("Editar Salário");
    expect(onEdit.mock.calls[0]?.[0].id).toBe("sal");
  });

  it("ocultar valores esconde o resumo da lista", () => {
    hideValues.value = true;
    setup();
    expect(summary()).toMatch(/^3 lançamentos · entrou .+ · saiu .+/);
    expect(summary().replace("3 lançamentos", "")).not.toMatch(/\d/);
  });

  it("sem lançamento algum vale o convite, sem mês nem busca", () => {
    const { onCompose } = setup([]);
    expect(screen.getByRole("heading", { name: "Nenhum lançamento ainda" })).toBeDefined();
    expect(screen.queryByLabelText("Buscar lançamento")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mês anterior" })).toBeNull();
    tap("Primeiro lançamento");
    expect(onCompose).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Importar PDF" })).toBeDefined();
  });
});
