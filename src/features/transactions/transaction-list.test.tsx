import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import { ALIVE, DELETED_AT } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import type { User } from "../../domain/model/user";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { MINUS } from "../ui/money";
import { TransactionList } from "./transaction-list";

afterEach(cleanup);

function record(overrides: Partial<Transaction> & { id: string }): Transaction {
  return {
    kind: "expense",
    description: "Mercado",
    amountMinor: 12_345,
    currency: "BRL",
    categoryId: null,
    paymentMethodId: null,
    cashbackMinor: null,
    occurredOn: "2026-08-07",
    userId: null,
    recurrenceId: null,
    occurrenceKey: null,
    ...ALIVE,
    ...overrides,
  };
}

const ITEMS = [record({ id: "a" }), record({ id: "b", description: "Salário", kind: "income" })];

const STATE: AppState = {
  ...EMPTY_APP_STATE,
  categories: {
    "cat-viva": {
      id: "cat-viva",
      name: "Alimentacao",
      icon: "utensils",
      color: "emerald",
      kind: "expense",
      ...ALIVE,
    },
    "cat-apagada": {
      id: "cat-apagada",
      name: "Antiga",
      icon: "tag",
      color: "slate",
      kind: "expense",
      ...ALIVE,
      deletedAt: DELETED_AT,
    },
  },
  paymentMethods: {
    "pm-viva": {
      id: "pm-viva",
      name: "Nubank",
      icon: "credit-card",
      color: "violet",
      kind: "credit",
      ...ALIVE,
    },
  },
};

describe("TransactionList", () => {
  it("mostra uma linha por lançamento", () => {
    render(
      <TransactionList
        items={ITEMS}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Mercado")).toBeDefined();
    expect(screen.getByText("Salário")).toBeDefined();
  });

  it("avisa quando não há lançamentos", () => {
    const { container } = render(
      <TransactionList
        items={[]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: /Nenhum lançamento ainda/i })).toBeDefined();
    // Sem ilustração genérica: o vazio prenuncia a lista com linhas-fantasma.
    expect(container.querySelector("img")).toBeNull();
  });

  it("pede edição do registro clicado", () => {
    const onEdit = vi.fn();
    render(
      <TransactionList
        items={ITEMS}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={onEdit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Editar Salário" }));

    expect(onEdit).toHaveBeenCalledWith(ITEMS[1]);
  });

  it("não oferece excluir na linha: excluir mora na edição", () => {
    render(
      <TransactionList
        items={ITEMS}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: /Excluir/ })).toBeNull();
  });

  it("distingue receita de despesa no valor exibido", () => {
    render(
      <TransactionList
        items={ITEMS}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    const linhas = screen.getAllByRole("listitem");

    expect(linhas[0]?.textContent).toContain("123,45");
    expect(linhas[1]?.textContent).toContain("123,45");
    expect(linhas[0]?.textContent).toContain(`${MINUS}R$`);
    expect(linhas[1]?.textContent).toContain("+R$");
  });

  it("estimativa leva a etiqueta e o valor sem ~ (a etiqueta já diz)", () => {
    const estimada = record({ id: "e", description: "Conta de luz", estimated: true });
    render(
      <TransactionList
        items={[estimada, record({ id: "r" })]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    const linhas = screen.getAllByRole("listitem");
    expect(linhas[0]?.textContent).toContain("Estimado");
    expect(linhas[0]?.textContent).toContain(`${MINUS}R$`);
    expect(linhas[0]?.textContent).not.toContain("~");
    expect(linhas[0]?.textContent).not.toContain("aproximadamente");
    expect(linhas[1]?.textContent).not.toContain("Estimado");
    expect(linhas[1]?.textContent).not.toContain("~");
  });

  it("transferência e oculto ficam na lista com selo; valor desconhecido não ganha selo", () => {
    render(
      <TransactionList
        items={[
          record({ id: "t", reportState: "transfer" }),
          record({ id: "o", reportState: "hidden" }),
          record({ id: "f", reportState: "archived" as never }),
          record({ id: "n" }),
        ]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    const selos = screen.getAllByTestId("report-state").map((selo) => selo.textContent);
    expect(selos).toEqual(["Transferência", "Oculto"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });
});

describe("lista plana (flat)", () => {
  it("sem titulo de dia nem total, com a marca do recem-salvo e sem entrada quando still", () => {
    const base = stateOf({
      transactions: [
        tx("a", "expense", 1_000, "2026-09-05"),
        tx("b", "expense", 2_000, "2026-09-06"),
      ],
    });
    render(
      <TransactionList
        flat
        still
        class="cartao"
        freshId="b"
        items={Object.values(base.transactions)}
        state={base}
        today="2026-09-20"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );
    const list = screen.getByRole("list", { name: "Lançamentos" });
    expect(list.className).toBe("cartao");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByTestId("day-total")).toBeNull();
    const [first, second] = list.querySelectorAll("li");
    expect(first?.dataset.fresh).toBeUndefined();
    expect(first?.className).not.toMatch(/starting/);
    expect(second?.dataset.fresh).toBe("true");
  });
});

describe("rotulos de categoria, forma de pagamento e cashback", () => {
  const BASE_ITEM = ITEMS[0] ?? record({ id: "a" });

  function comAtributos(over: Partial<Transaction>) {
    render(
      <TransactionList
        items={[{ ...BASE_ITEM, ...over }]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );
  }

  it("mostra categoria e forma de pagamento resolvidas", () => {
    comAtributos({ categoryId: "cat-viva", paymentMethodId: "pm-viva" });

    expect(screen.getByText(/Alimentacao/)).toBeDefined();
    expect(screen.getByText(/Nubank/)).toBeDefined();
  });

  it("referencia morta sai como rotulo neutro, nunca como id cru", () => {
    // Apagar categoria nao cascateia, entao este e estado normal e permanente.
    comAtributos({ categoryId: "cat-apagada" });

    expect(screen.getByText(/Categoria removida/)).toBeDefined();
    expect(screen.queryByText(/cat-apagada/)).toBeNull();
  });

  it("id que nunca existiu tambem cai no rotulo neutro", () => {
    comAtributos({ categoryId: "cat-fantasma" });

    expect(screen.getByText(/Categoria removida/)).toBeDefined();
  });

  it("mostra o cashback quando existe", () => {
    comAtributos({ paymentMethodId: "pm-viva", cashbackMinor: 250 });

    expect(screen.getByText(/de volta/)).toBeDefined();
  });

  it("sem categoria, a meta abre com o aviso em destaque, sem inventar forma", () => {
    comAtributos({ categoryId: null, paymentMethodId: null, cashbackMinor: null });

    expect(screen.getByText("Sem categoria").className).toContain("text-warning-fg");
    expect(screen.queryByText(/Sem forma/)).toBeNull();
    expect(screen.queryByText(/de volta/)).toBeNull();
  });

  it("sem categoria, o detalhe e um item so e some inteiro quando nao cabe (INI-4)", () => {
    comAtributos({ categoryId: null, paymentMethodId: "pm-viva" });

    const meta = screen.getByTestId("row-meta");
    const detalhe = screen.getByTestId("row-detail");
    // A linha quebra e corta o que sobra: o detalhe nunca encolhe ate virar "· …".
    expect(meta.className).toContain("flex-wrap");
    expect(meta.className).toContain("overflow-hidden");
    expect(detalhe.textContent).toBe("· Nubank");
    expect(screen.getByText("Sem categoria").className).toContain("shrink-0");
  });

  it("etiquetas e aviso ficam num grupo que nao quebra: so o detalhe pode sumir (INI-4)", () => {
    comAtributos({ categoryId: null, paymentMethodId: "pm-viva", estimated: true });

    const grupo = screen.getByTestId("row-tags");
    const detalhe = screen.getByTestId("row-detail");
    expect(grupo.className).toContain("shrink-0");
    expect(grupo.className).not.toContain("flex-wrap");
    expect(grupo.textContent).toContain("Estimado");
    expect(grupo.textContent).toContain("Sem categoria");
    // O detalhe fica fora do grupo: e ele, e so ele, que a linha de altura fixa corta.
    expect(grupo.contains(detalhe)).toBe(false);
    expect(screen.getByTestId("row-meta").children[0]).toBe(grupo);
  });

  it("com categoria, o detalhe nao leva o separador solto", () => {
    comAtributos({ categoryId: "cat-viva", paymentMethodId: "pm-viva" });

    expect(screen.getByTestId("row-detail").textContent).toBe("Alimentacao · Nubank");
  });
});

describe("descricao", () => {
  function comDescricao(description: string) {
    render(
      <TransactionList
        items={[record({ id: "d", description })]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );
    return screen.getByTestId("row-description");
  }

  it("quebra em ate duas linhas em vez de cortar numa so (#162)", () => {
    const descricao = comDescricao("Freela de design de logotipo");

    expect(descricao.textContent).toBe("Freela de design de logotipo");
    expect(descricao.className).toContain("line-clamp-2");
    expect(descricao.className).not.toContain("truncate");
    // `block` depois do clamp devolve `display:block` e o teto de 2 linhas deixa de valer.
    expect(descricao.className.split(/\s+/)).not.toContain("block");
  });

  it("palavra longa sem espaco tambem quebra, sem estourar a linha", () => {
    expect(comDescricao("Supercalifragilisticoexpialidoso").className).toContain("break-words");
  });
});

describe("autoria", () => {
  const AUTOR = "01J9F3K2M7QX8YB4TVWZ0DCEHU";
  const OUTRA = "01J9F3K2M7QX8YB4TVWZ0DCEHV";

  const COM_AUTOR: AppState = {
    ...STATE,
    users: {
      [AUTOR]: {
        id: AUTOR,
        name: "Luiz",
        color: "teal",
        avatar: "data:image/webp;base64,AAAA",
        ...ALIVE,
      },
      [OUTRA]: {
        id: OUTRA,
        name: "ana souza",
        color: "rose",
        avatar: null,
        ...ALIVE,
      },
    },
  };

  function comAutor(userId: string | null, currentUserId: string | null = AUTOR) {
    render(
      <TransactionList
        items={[record({ id: "a", userId })]}
        state={COM_AUTOR}
        today="2026-08-08"
        currentUserId={currentUserId}
        onEdit={vi.fn()}
      />,
    );
    return screen.getByRole("listitem");
  }

  it("o avatar de quem lancou e o selo de 18px no canto do tile da categoria", () => {
    const item = comAutor(OUTRA);
    const avatar = screen.getByTestId("author-avatar");

    expect(item.querySelector("button")?.firstElementChild?.contains(avatar)).toBe(true);
    expect(avatar.className).toContain("rounded-full");
    expect(avatar.className).toContain("size-[18px]");
  });

  it("sem foto, o avatar e a inicial maiuscula sobre a cor do perfil", () => {
    comAutor(OUTRA);
    const avatar = screen.getByTestId("author-avatar");

    expect(avatar.textContent).toBe("A");
    expect(avatar.getAttribute("style")).toContain("--color-tag-rose");
  });

  it("com foto, o avatar mostra a foto recortada em circulo", () => {
    comAutor(AUTOR);
    const avatar = screen.getByTestId("author-avatar");

    expect(avatar.tagName).toBe("IMG");
    expect(avatar.getAttribute("src")).toBe("data:image/webp;base64,AAAA");
    expect(avatar.className).toContain("object-cover");
  });

  it("o proprio perfil aparece como Voce, so para o leitor de tela", () => {
    comAutor(AUTOR);
    const nome = screen.getByTestId("author-name");

    expect(nome.textContent).toBe("Você");
    expect(nome.className).toContain("sr-only");
  });

  it("outro membro aparece pelo primeiro nome", () => {
    comAutor(OUTRA);

    expect(screen.getByTestId("author-name").textContent).toBe("ana");
  });

  it("lancamento sem autor cai no avatar neutro e nao mostra nome", () => {
    // O historico gravado antes da autoria e este caso.
    comAutor(null);

    expect(screen.getByTestId("author-avatar").getAttribute("style")).toContain(
      "--color-tag-slate",
    );
    expect(screen.queryByTestId("author-name")).toBeNull();
  });
});

describe("autoria com uma pessoa so", () => {
  const AUTOR = "01J9F3K2M7QX8YB4TVWZ0DCEHU";
  const APAGADA = "01J9F3K2M7QX8YB4TVWZ0DCEHV";
  const user = (id: string, name: string, deletedAt: string | null = null): User => ({
    id,
    name,
    color: "teal",
    avatar: null,
    ...ALIVE,
    deletedAt,
  });

  function lista(users: AppState["users"]) {
    render(
      <TransactionList
        items={[record({ id: "a", userId: AUTOR })]}
        state={{ ...STATE, users }}
        today="2026-08-08"
        currentUserId={AUTOR}
        onEdit={vi.fn()}
      />,
    );
  }

  it("com um perfil so, a linha nao repete selo nem nome (INI-5)", () => {
    lista({ [AUTOR]: user(AUTOR, "Luiz") });

    expect(screen.queryByTestId("author-avatar")).toBeNull();
    expect(screen.queryByTestId("author-name")).toBeNull();
  });

  it("perfil apagado nao conta como segunda pessoa", () => {
    lista({ [AUTOR]: user(AUTOR, "Luiz"), [APAGADA]: user(APAGADA, "Ana", DELETED_AT) });

    expect(screen.queryByTestId("author-avatar")).toBeNull();
  });

  it("com dois perfis vivos, o selo volta", () => {
    lista({ [AUTOR]: user(AUTOR, "Luiz"), [APAGADA]: user(APAGADA, "Ana") });

    expect(screen.getByTestId("author-avatar")).toBeDefined();
    expect(screen.getByTestId("author-name").textContent).toBe("Você");
  });
});

describe("agrupamento por dia", () => {
  const HOJE = "2026-08-10";

  function comItens(items: Transaction[]) {
    render(
      <TransactionList
        items={items}
        state={STATE}
        today={HOJE}
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );
  }

  it("um cabecalho por dia, com o rotulo relativo", () => {
    comItens([
      record({ id: "a", occurredOn: HOJE }),
      record({ id: "b", occurredOn: "2026-08-09" }),
      record({ id: "c", occurredOn: "2026-08-05" }),
    ]);

    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Hoje · seg, 10 ago",
      "Ontem · dom, 9 ago",
      "Qua, 5 ago",
    ]);
  });

  it("a data nao se repete linha a linha", () => {
    // Era a repeticao mais cara da tela: uma coluna fixa a esquerda, em todo
    // item, com a mesma data do item de cima.
    comItens([record({ id: "a", occurredOn: HOJE }), record({ id: "b", occurredOn: HOJE })]);

    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
    expect(screen.queryByText("10/08")).toBeNull();
  });

  it("mostra o subtotal do dia quando ha mais de um lancamento", () => {
    comItens([
      record({ id: "a", occurredOn: HOJE, kind: "income", amountMinor: 300_000 }),
      record({ id: "b", occurredOn: HOJE, amountMinor: 21_000 }),
    ]);

    expect(screen.getByTestId("day-total").textContent).toContain("+R$");
    expect(screen.getByTestId("day-total").textContent).toContain("2.790,00");
  });

  it("mostra o total do dia tambem com um lancamento so, como a prancha", () => {
    comItens([record({ id: "a", occurredOn: HOJE })]);

    expect(screen.getByTestId("day-total")).toBeDefined();
  });
});

describe("ancora visual da linha", () => {
  function comCategoria(over: Partial<Transaction>) {
    render(
      <TransactionList
        items={[record({ id: "a", ...over })]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );
  }

  it("usa o icone da categoria do lancamento", () => {
    comCategoria({ categoryId: "cat-viva" });

    expect(screen.getByTestId("icon-utensils")).toBeDefined();
  });

  it("sem categoria, o tile e pontilhado, com o icone de etiqueta", () => {
    comCategoria({ categoryId: null, kind: "expense" });

    const tile = screen.getByTestId("icon-tag").parentElement;
    expect(tile?.className).toContain("border-dashed");
  });

  it("categoria apagada nao empresta seu icone nem sua cor", () => {
    // O nome vira rotulo neutro, mas icone e cor de um registro apagado nao
    // devem aparecer.
    comCategoria({ categoryId: "cat-apagada", kind: "expense" });

    expect(screen.queryByTestId("icon-tag")).toBeNull();
    expect(screen.getByTestId("icon-receipt")).toBeDefined();
  });

  it("o icone da categoria vai para o tile redondo, na cor da categoria", () => {
    comCategoria({ categoryId: "cat-viva" });

    const tile = screen.getByTestId("icon-utensils").parentElement;
    expect(tile?.getAttribute("style")).toContain("--color-tag-emerald");
    expect(tile?.className).toContain("rounded-full");
  });

  it("recorrente ganha a tag com a frequencia da serie", () => {
    render(
      <TransactionList
        items={[record({ id: "a", recurrenceId: "serie-sumida" })]}
        state={STATE}
        today="2026-08-08"
        currentUserId={null}
        onEdit={vi.fn()}
      />,
    );

    // Serie que nao esta no estado cai no rotulo generico.
    expect(screen.getByText("Recorrente")).toBeDefined();
  });

  describe("parcela k/N", () => {
    const SERIE = {
      id: "serie-1",
      kind: "expense",
      description: "Geladeira (10x)",
      amountMinor: 10_000,
      currency: "BRL",
      categoryId: null,
      paymentMethodId: null,
      cashbackMinor: null,
      frequency: "monthly",
      scheduleType: "dayOfMonth",
      scheduleN: 27,
      startOn: "2026-06-27",
      endOn: "2027-03-27",
      active: true,
      ...ALIVE,
    } as const;

    function listar(series: object, item: Transaction) {
      render(
        <TransactionList
          items={[item]}
          state={{ ...STATE, recurrences: { "serie-1": series as never } }}
          today="2026-08-28"
          currentUserId={null}
          onEdit={vi.fn()}
        />,
      );
    }

    it("mostra Parcela 3/10 no lugar de Mensal quando a serie e parcelada", () => {
      listar(
        { ...SERIE, installments: 10 },
        record({ id: "a", recurrenceId: "serie-1", occurrenceKey: "serie-1:2026-08" }),
      );
      expect(screen.getByText("Parcela 3/10")).toBeDefined();
      expect(screen.queryByText("Mensal")).toBeNull();
    });

    it("serie comum continua com a frequencia", () => {
      listar(SERIE, record({ id: "a", recurrenceId: "serie-1", occurrenceKey: "serie-1:2026-08" }));
      expect(screen.getByText("Mensal")).toBeDefined();
      expect(screen.queryByText(/Parcela/)).toBeNull();
    });

    it("competencia fora de 1..N volta a Mensal", () => {
      listar(
        { ...SERIE, installments: 10 },
        record({ id: "a", recurrenceId: "serie-1", occurrenceKey: "serie-1:2027-09" }),
      );
      expect(screen.getByText("Mensal")).toBeDefined();
    });
  });
});
