import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALIVE } from "../../domain/model/row.fake";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { HomePage } from "../home/home-page";
import { UncategorizedSheet } from "./uncategorized-sheet";

afterEach(cleanup);

const FOOD = "cat-alimentacao";
const SALARY = "cat-salario";

function category(id: string, name: string, kind: "expense" | "income" | "both") {
  return { ...ALIVE, id, name, icon: "tag", color: "sky" as const, kind };
}

const state = {
  ...stateOf({
    transactions: [
      tx("hist", "expense", 900, "2026-08-01", FOOD, { description: "Padaria" }),
      tx("a", "expense", 1_000, "2026-09-05", null, { description: "Padaria do Zé" }),
      tx("b", "expense", 2_000, "2026-09-06", null, { description: "Cinema" }),
      tx("c", "income", 9_000, "2026-09-07", null, { description: "Freela" }),
      tx("t", "expense", 4_000, "2026-09-08", null, {
        description: "Fatura",
        reportState: "transfer",
      }),
    ],
  }),
  categories: {
    [FOOD]: category(FOOD, "Alimentação", "expense"),
    [SALARY]: category(SALARY, "Salário", "income"),
  },
};

function open(onApply = vi.fn().mockResolvedValue(1)) {
  render(<UncategorizedSheet state={state} onApply={onApply} onClose={vi.fn()} />);
  return onApply;
}

const check = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));
const next = () => fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
const tile = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;
const disabled = (name: RegExp | string) =>
  (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;

describe("UncategorizedSheet", () => {
  it("lista só o que está sem categoria e conta: sem o transferido nem os classificados", () => {
    open();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.queryByRole("checkbox", { name: "Selecionar Fatura" })).toBeNull();
  });

  it("com ids, a fila fica só nos lançamentos indicados", () => {
    render(<UncategorizedSheet state={state} ids={["b"]} onApply={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: "Selecionar Cinema" })).toBeDefined();
  });

  it("sem marcar nada não dá para continuar", () => {
    open();
    expect(disabled(/Continuar/)).toBe(true);
  });

  it("pré-seleciona a sugestão do histórico, mas não aplica sozinha", () => {
    const onApply = open();
    check("Selecionar Padaria do Zé");
    next();

    expect(tile("Alimentação").checked).toBe(true);
    expect(screen.getByText(/Sugerida pelo seu histórico/)).toBeDefined();
    expect(onApply).not.toHaveBeenCalled();
  });

  it("a sugestão aparece como etiqueta '→ Alimentação' na linha, e a descrição ocupa até duas linhas", () => {
    open();

    const etiquetas = screen.getAllByTestId("suggestion-chip");
    // Só "Padaria do Zé" tem histórico: Cinema e Freela não têm etiqueta.
    expect(etiquetas).toHaveLength(1);
    expect(etiquetas[0]?.textContent).toBe("→ Alimentação");
    // A linha de meta quebra: sem espaço ao lado da data a etiqueta desce inteira, nunca corta o nome.
    expect(etiquetas[0]?.parentElement?.className).toContain("flex-wrap");
    expect(etiquetas[0]?.className).not.toContain("min-w-0");
    const descricao = screen.getByText("Padaria do Zé");
    expect(descricao.className).toContain("line-clamp-2");
    expect(descricao.className).not.toContain("truncate");
    // A data não encolhe: o que corta é a etiqueta, nunca o dia.
    expect(screen.getAllByText(/^\d{1,2} \p{L}{3}$/u)[0]?.className).toContain("shrink-0");
  });

  it("chip de categoria com nome longo fica dentro da largura e o rótulo corta", () => {
    const longo = "Assinaturas de streaming e serviços digitais";
    const comLonga = {
      ...state,
      categories: { ...state.categories, longa: category("longa", longo, "expense") },
    };
    render(<UncategorizedSheet state={comLonga} onApply={vi.fn()} onClose={vi.fn()} />);
    check("Selecionar Cinema");
    next();

    const chip = tile(longo).closest("label") as HTMLElement;
    expect(chip.className).toContain("max-w-full");
    expect(chip.querySelector("span.truncate")?.textContent).toBe(longo);
  });

  it("sugestões que divergem não pré-selecionam nada", () => {
    open();
    check("Selecionar Padaria do Zé");
    check("Selecionar Cinema");
    next();

    expect(tile("Alimentação").checked).toBe(false);
    expect(disabled(/Continuar/)).toBe(true);
  });

  it("receita e despesa juntas só oferecem categoria que serve aos dois lados", () => {
    open();
    check("Selecionar Cinema");
    check("Selecionar Freela");
    next();

    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByText(/Nenhuma categoria serve/)).toBeDefined();
  });

  it("com receita e despesa marcadas a etapa 2 explica a lista curta", () => {
    const comAmbos = {
      ...state,
      categories: {
        ...state.categories,
        ambos: category("ambos", "Reembolso", "both"),
      },
    };
    render(<UncategorizedSheet state={comAmbos} onApply={vi.fn()} onClose={vi.fn()} />);
    check("Selecionar Cinema");
    check("Selecionar Freela");
    next();

    expect(screen.getByTestId("mixed-kinds-hint").textContent).toBe(
      "Você marcou receita e despesa: só aparecem categorias que servem aos dois.",
    );
    // Só a categoria dos dois lados aparece; Alimentação (despesa) e Salário (receita) não.
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    expect(tile("Reembolso")).toBeDefined();
  });

  it("com um tipo só a dica não aparece", () => {
    open();
    check("Selecionar Cinema");
    check("Selecionar Padaria do Zé");
    next();

    expect(screen.queryByTestId("mixed-kinds-hint")).toBeNull();
  });

  it("a prévia mostra o que vai mudar e aplica com a categoria confirmada", async () => {
    const onApply = open();
    check("Selecionar Padaria do Zé");
    check("Selecionar Cinema");
    next();
    fireEvent.click(tile("Alimentação"));
    next();

    const preview = screen.getByRole("list", { name: "Prévia" });
    expect(preview.textContent).toContain("Cinema");
    expect(preview.textContent).toContain("→ Alimentação");
    expect(preview.textContent).not.toContain("Sem categoria");
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Aplicar categoria" }));

    await waitFor(() => expect(onApply).toHaveBeenCalledWith(["b", "a"], FOOD));
  });

  it("falha avisa que nada foi alterado e mantém a seleção", async () => {
    const onApply = open(vi.fn().mockRejectedValue(new Error("Lançamento mudou em outra aba.")));
    check("Selecionar Cinema");
    next();
    fireEvent.click(tile("Alimentação"));
    next();

    fireEvent.click(screen.getByRole("button", { name: /Aplicar categoria/ }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Nada foi alterado");
    expect(alert.textContent).toContain("outra aba");
    expect(screen.getByRole("list", { name: "Prévia" }).textContent).toContain("Cinema");
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("marcar todos e desmarcar todos", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Marcar todos" }));
    expect(disabled(/Continuar/)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Desmarcar todos" }));
    expect(disabled(/Continuar/)).toBe(true);
  });

  it("voltar da prévia mantém a escolha", () => {
    open();
    check("Selecionar Cinema");
    next();
    fireEvent.click(tile("Alimentação"));
    next();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

    expect(tile("Alimentação").checked).toBe(true);
  });

  it("tudo classificado mostra o estado final", () => {
    const limpo = {
      ...state,
      transactions: {
        hist: state.transactions.hist as NonNullable<typeof state.transactions.hist>,
      },
    };
    const onClose = vi.fn();
    render(<UncategorizedSheet state={limpo} onApply={vi.fn()} onClose={onClose} />);
    expect(screen.getByRole("heading", { name: "Tudo classificado" })).toBeDefined();

    // "Fechar" mora no rodapé fixo do sheet, o mesmo lugar do botão final das outras etapas.
    // O X do cabeçalho tem o mesmo nome acessível: o do rodapé é o que mostra o texto.
    const fechar = screen
      .getAllByRole("button", { name: "Fechar" })
      .find((botao) => botao.textContent === "Fechar") as HTMLElement;
    expect(fechar.parentElement?.className).toContain("sticky");
    fireEvent.click(fechar);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("contador na Início", () => {
  function home(onClassify?: () => void, current = state) {
    render(
      <HomePage
        items={Object.values(current.transactions)}
        state={current}
        profile={null}
        today="2026-09-20"
        onCompose={vi.fn()}
        onImport={vi.fn()}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenStatement={vi.fn()}
        onOpenBills={vi.fn()}
        onOpenInvoices={vi.fn()}
        onOpenSummary={vi.fn()}
        onClassify={onClassify}
      />,
    );
  }

  it("mostra quantos faltam e abre a fila", () => {
    const onClassify = vi.fn();
    home(onClassify);

    const counter = screen.getByTestId("uncategorized-counter");
    expect(counter.textContent).toContain("3");
    expect(counter.textContent).toContain("sem categoria");
    fireEvent.click(counter);
    expect(onClassify).toHaveBeenCalledTimes(1);
  });

  it("some quando não há pendência", () => {
    home(vi.fn(), {
      ...state,
      transactions: {
        hist: state.transactions.hist as NonNullable<typeof state.transactions.hist>,
      },
    });
    expect(screen.queryByTestId("uncategorized-counter")).toBeNull();
  });

  it("sem o callback o contador não aparece", () => {
    home(undefined);
    expect(screen.queryByTestId("uncategorized-counter")).toBeNull();
  });
});
