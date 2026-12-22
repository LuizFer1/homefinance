import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCategoryIndex } from "../../domain/import/suggest-category";
import type { Category } from "../../domain/model/category";
import type { PaymentMethod } from "../../domain/model/payment-method";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { HOLD_MS } from "../ui/hold-button";
import { tapAmount } from "./amount-keys.fake";
import { TransactionWizard } from "./transaction-wizard";

afterEach(cleanup);

const RECORD: Transaction = {
  id: "01J9F3K2M7QX8YB4TVWZ0DCEH2",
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
};

const CATEGORIAS: Category[] = [
  {
    id: "cat-1",
    name: "Alimentacao",
    icon: "utensils",
    color: "emerald",
    kind: "expense",
    ...ALIVE,
  },
];

function metodo(over: Partial<PaymentMethod> & { id: string }): PaymentMethod {
  return {
    name: "Nubank",
    icon: "credit-card",
    color: "violet",
    kind: "credit",
    ...ALIVE,
    ...over,
  };
}

const METODOS: PaymentMethod[] = [
  metodo({ id: "pm-credito", name: "Cartao credito", kind: "credit" }),
  metodo({ id: "pm-debito", name: "Cartao debito", kind: "debit" }),
  metodo({ id: "pm-dinheiro", name: "Dinheiro", kind: "cash" }),
  metodo({ id: "pm-pix", name: "Pix", kind: "pix" }),
  metodo({ id: "pm-outro", name: "Vale", kind: "other" }),
];

const LISTAS = { categories: CATEGORIAS, paymentMethods: METODOS };

function montar(over: Partial<Parameters<typeof TransactionWizard>[0]> = {}) {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <TransactionWizard
      editing={null}
      onSubmit={onSubmit}
      onCancel={onCancel}
      today="2026-08-08"
      {...LISTAS}
      {...over}
    />,
  );
  return { onSubmit, onCancel };
}

function preencherDados(descricao = "Padaria", valor = "10,00") {
  fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: descricao } });
  tapAmount(valor);
}

function continuar() {
  // Na edição a etapa 1 tem "Salvar" no rodapé e o avanço é o link "Mais campos".
  const avancar =
    screen.queryByRole("button", { name: "Continuar" }) ??
    screen.getByRole("button", { name: "Mais campos" });
  fireEvent.click(avancar);
}

/** Escolhe uma opcao da grade pelo nome visivel do chip. */
function escolher(nome: RegExp | string) {
  fireEvent.click(screen.getByRole("radio", { name: nome }));
}

/** "Entra nos totais" e cashback moram em "Mais opções", recolhido de saída: abre só se estiver fechado. */
function maisOpcoes() {
  const botao = screen.getByRole("button", { name: /^Mais opções/ });
  if (botao.getAttribute("aria-expanded") === "false") fireEvent.click(botao);
}

/** Nomes oferecidos na grade em foco, na ordem em que aparecem. */
function opcoes(): string[] {
  return screen.getAllByRole("radio").map((radio) => radio.closest("label")?.textContent ?? "");
}

/** Grava a partir de qualquer etapa: avança até a última (Repetir, na criação). */
function enviar() {
  avancarAteOFim();
  fireEvent.click(screen.getByRole("button", { name: /adicionar|salvar|lançar/i }));
}

/** Na criação, Repetir é a última etapa. */
function abrirEtapaRepetir() {
  fireEvent.click(screen.getByRole("button", { name: /Repetir/ }));
}

/** Avança Continuar até sobrar só Adicionar/Salvar (3 ou 4 etapas conforme o fluxo). */
function avancarAteOFim() {
  for (let i = 0; i < 6 && screen.queryByRole("button", { name: "Continuar" }); i += 1) {
    continuar();
  }
}

/** Etapa 1 preenchida, depois vai direto à etapa de pagamento. */
function ateOPagamento(descricao = "Padaria", valor = "10,00") {
  preencherDados(descricao, valor);
  fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
}

describe("navegação entre etapas", () => {
  it("começa nos dados da compra", () => {
    montar();

    expect(screen.getByLabelText("Descrição")).toBeDefined();
    expect(screen.queryByRole("radio", { name: "Alimentacao" })).toBeNull();
  });

  it("avança e volta preservando o que foi digitado", () => {
    // O rascunho vive na wizard, não nas etapas. Se cada etapa guardasse o
    // próprio estado, voltar apagaria o que o usuário digitou.
    montar();
    preencherDados("Farmacia", "25,50");

    continuar(); // Categoria
    escolher("Alimentacao");
    fireEvent.click(screen.getByRole("button", { name: /Dados/ }));

    expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe("Farmacia");
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("25,50");
  });

  it("bloqueia avanço com descrição vazia, com o erro ligado ao campo", () => {
    // Validar só no fim mostraria o problema a duas telas de onde ele nasceu; e
    // desenhar o erro depois do teclado o deixava abaixo da dobra (#152).
    montar();
    tapAmount("10,00");

    continuar();

    const campo = screen.getByLabelText("Descrição");
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toBe("Informe uma descrição.");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.getAttribute("aria-describedby")).toBe(alerta.id);
    // O erro vem logo abaixo do campo, antes do teclado (que a Descrição recolhe).
    expect(campo.closest("div")?.parentElement?.contains(alerta)).toBe(true);
    expect(document.activeElement).toBe(campo);
  });

  it("o erro da descrição some ao digitar, sem novo toque em Continuar", () => {
    montar();
    tapAmount("10,00");
    continuar();
    expect(screen.getByRole("alert")).toBeDefined();

    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "P" } });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Descrição").getAttribute("aria-invalid")).toBeNull();
  });

  it("sem valor nem descrição aponta o valor primeiro e leva o foco a ele", () => {
    montar();

    continuar();

    const valor = screen.getByRole("button", { name: "Mostrar teclado" });
    expect(screen.getByRole("alert").textContent).toBe("Informe um valor maior que zero.");
    expect(valor.getAttribute("aria-invalid")).toBe("true");
    expect(valor.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(document.activeElement).toBe(valor);
    // Só um erro por vez: a descrição fica para depois de corrigir o valor.
    expect(screen.getByLabelText("Descrição").getAttribute("aria-invalid")).toBeNull();
  });

  it("digitar o valor tira o erro dele; a descrição vazia passa a ser a próxima", () => {
    montar();
    continuar();

    tapAmount("5,00");
    expect(screen.queryByRole("alert")).toBeNull();

    continuar();
    expect(screen.getByRole("alert").textContent).toBe("Informe uma descrição.");
  });

  it("o valor encolhe por degraus conforme cresce e o botão nunca passa da largura do sheet", () => {
    montar();
    const botao = () => screen.getByRole("button", { name: "Mostrar teclado" });

    expect(botao().className).toContain("text-[48px]");
    expect(botao().className).toContain("max-w-full");

    tapAmount("1.234.567,89");
    expect(botao().className).toContain("text-[36px]");

    tapAmount("999.999.999,99");
    expect(botao().className).toContain("text-[32px]");
    expect(botao().textContent).toContain("999.999.999,99");
  });

  it("a grade de categorias tem três colunas em telas estreitas e quatro a partir de 414 px", () => {
    // Em quatro colunas os nomes padrão (Investimentos, Transferência) viravam reticências (#144).
    montar();
    preencherDados();
    continuar();

    const grade = screen.getAllByRole("radio")[0]?.closest("div.grid");
    expect(grade?.className).toContain("grid-cols-3");
    expect(grade?.className).toContain("min-[414px]:grid-cols-4");
    expect(grade?.className).not.toMatch(/(^|\s)grid-cols-4/);
  });

  it("bloqueia avanço com valor zero ou inválido", () => {
    montar();
    preencherDados("Padaria", "0");

    continuar();

    expect(screen.getByRole("alert").textContent).toBe("Informe um valor maior que zero.");
  });

  it("o indicador não deixa pular para pagamento antes dos dados válidos", () => {
    montar();

    expect(screen.getByRole("button", { name: /Pagamento/ })).toHaveProperty("disabled", true);

    preencherDados();

    expect(screen.getByRole("button", { name: /Pagamento/ })).toHaveProperty("disabled", false);
  });

  it("o indicador pula direto para a etapa escolhida", () => {
    montar();
    preencherDados();

    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));

    expect(screen.getByRole("radio", { name: "Sem forma de pagamento" })).toBeDefined();
  });

  it("só a última etapa oferece o botão de salvar", () => {
    montar();
    preencherDados();
    expect(screen.queryByRole("button", { name: /^Adicionar/ })).toBeNull();

    continuar(); // Categoria
    expect(screen.queryByRole("button", { name: /^Adicionar/ })).toBeNull();

    continuar(); // Pagamento
    expect(screen.queryByRole("button", { name: /^Adicionar/ })).toBeNull();

    continuar(); // Repetir
    expect(screen.getByRole("button", { name: /^Adicionar/ })).toBeDefined();
  });

  it("o título do sheet é fixo em todas as etapas; o nome da etapa fica no Progress", () => {
    montar();
    preencherDados();
    const title = () => screen.getByRole("heading", { level: 2 }).textContent;
    expect(title()).toBe("Novo lançamento");

    continuar();
    expect(title()).toBe("Novo lançamento");
    continuar();
    expect(title()).toBe("Novo lançamento");
    continuar();
    expect(title()).toBe("Novo lançamento");
    // O nome da etapa segue acessível no segmento do indicador.
    expect(screen.getByRole("button", { name: "Repetir" }).getAttribute("aria-current")).toBe(
      "step",
    );
  });

  it("rodapé: Cancelar na etapa 1, Voltar + Continuar sem seta no meio, ação nomeada no fim", () => {
    const { onCancel } = montar();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledOnce();

    preencherDados();
    expect(screen.getByRole("button", { name: "Continuar" }).querySelector("svg")).toBeNull();
    continuar();
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Voltar" }).textContent).toBe("Voltar");

    continuar();
    continuar();
    // Última etapa: o Voltar vira só a seta e o primário nomeia verbo e objeto.
    expect(screen.getByRole("button", { name: "Voltar" }).textContent).toBe("");
    expect(screen.getByRole("button", { name: "Adicionar despesa" })).toBeDefined();
  });

  it("fechar não emite nada", () => {
    const { onSubmit, onCancel } = montar();

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    expect(onCancel).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("emissão do rascunho", () => {
  it("emite um draft com o valor convertido para centavos", () => {
    const { onSubmit } = montar();
    ateOPagamento("Padaria", "12,34");

    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      {
        kind: "expense",
        description: "Padaria",
        amountMinor: 1234,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: "2026-08-08",
        recurrenceId: null,
        occurrenceKey: null,
      },
      null,
    );
  });

  it("categoria e forma de pagamento são opcionais", () => {
    const { onSubmit } = montar();
    ateOPagamento();

    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: null, paymentMethodId: null }),
      null,
    );
  });

  it("carrega as escolhas de categoria e pagamento", () => {
    const { onSubmit } = montar();
    preencherDados();
    continuar(); // Categoria
    escolher("Alimentacao");
    continuar(); // Pagamento
    escolher("Pix");

    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: "cat-1", paymentMethodId: "pm-pix" }),
      null,
    );
  });

  it("preenche os campos ao editar e abre na primeira etapa", () => {
    montar({ editing: { ...RECORD, categoryId: "cat-1", paymentMethodId: "pm-pix" } });

    expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe("Mercado");
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("123,45");

    fireEvent.click(screen.getByRole("button", { name: /Categoria/ }));
    expect(screen.getByRole("radio", { name: "Alimentacao" })).toHaveProperty("checked", true);
  });
});

describe("cashback condicionado", () => {
  it("mostra o campo para credito e para debito", () => {
    montar();
    ateOPagamento();
    maisOpcoes();

    escolher(/^Cartao credito/);
    expect(screen.getByLabelText(/cashback/i)).toBeDefined();

    escolher(/^Cartao debito/);
    expect(screen.getByLabelText(/cashback/i)).toBeDefined();
  });

  it("esconde o campo para dinheiro, pix e outros", () => {
    montar();
    ateOPagamento();
    maisOpcoes();

    for (const nome of ["Dinheiro", "Pix", "Vale"]) {
      escolher(nome);
      expect(screen.queryByLabelText(/cashback/i)).toBeNull();
    }
  });

  it("esconde o campo sem forma de pagamento escolhida", () => {
    montar();
    ateOPagamento();
    maisOpcoes();

    expect(screen.queryByLabelText(/cashback/i)).toBeNull();
  });

  it("esconde o campo em receita, mesmo com cartão selecionado", () => {
    // So despesa pode gerar retorno.
    montar();
    ateOPagamento();
    escolher(/^Cartao credito/);
    maisOpcoes();
    expect(screen.getByLabelText(/cashback/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Dados/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    maisOpcoes();

    expect(screen.queryByLabelText(/cashback/i)).toBeNull();
  });
});

describe("limpeza do cashback", () => {
  const COM_CASHBACK: Transaction = {
    ...RECORD,
    paymentMethodId: "pm-credito",
    cashbackMinor: 500,
  };

  it("trocar para dinheiro emite cashbackMinor null", () => {
    // O teste mais importante da fatia 3, preservado aqui. Esconder sem limpar
    // deixaria dado sujo permanente: invisivel na tela, presente no export,
    // replicado pelo sync.
    const { onSubmit } = montar({ editing: COM_CASHBACK });
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    expect((screen.getByLabelText(/cashback/i) as HTMLInputElement).value).toBe("5,00");

    escolher("Dinheiro");
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ paymentMethodId: "pm-dinheiro", cashbackMinor: null }),
      null,
    );
  });

  it("trocar de despesa para receita numa etapa anterior tambem limpa", () => {
    // A prova de que o submit unico preserva a regra. O tipo esta na etapa 1 e a
    // forma de pagamento na 3: com submit por etapa, este caminho deixaria o
    // cashback pendurado.
    const { onSubmit } = montar({ editing: COM_CASHBACK });

    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ cashbackMinor: null }), null);
  });

  it("manter o cartão preserva o cashback digitado", () => {
    const { onSubmit } = montar({ editing: COM_CASHBACK });
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));

    fireEvent.input(screen.getByLabelText(/cashback/i), { target: { value: "7,50" } });
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ cashbackMinor: 750 }), null);
  });
});

describe("etapa Pagamento: data à vista e opções recolhidas", () => {
  it("a data vem antes da lista de formas de pagamento", () => {
    montar();
    ateOPagamento();

    const hoje = screen.getByRole("button", { name: "Hoje" });
    const primeiraForma = screen.getByRole("radio", { name: "Sem forma de pagamento" });
    // DOCUMENT_POSITION_FOLLOWING: a forma vem depois da data no documento.
    expect(hoje.compareDocumentPosition(primeiraForma) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.getByRole("button", { name: "Ontem" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Outra data" })).toBeDefined();
  });

  it("Entra nos totais e cashback nascem recolhidos e abrem em Mais opções", () => {
    montar();
    ateOPagamento();
    escolher(/^Cartao credito/);

    const botao = screen.getByRole("button", { name: /^Mais opções/ });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("radio", { name: "Transferência" })).toBeNull();
    expect(screen.queryByLabelText(/cashback/i)).toBeNull();

    fireEvent.click(botao);

    expect(botao.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("radio", { name: "Transferência" })).toBeDefined();
    expect(screen.getByLabelText(/cashback/i)).toBeDefined();
  });

  it("recolhido, diz o que está escolhido fora do padrão", () => {
    montar();
    ateOPagamento();
    maisOpcoes();
    escolher("Transferência");
    fireEvent.click(screen.getByRole("button", { name: /^Mais opções/ }));

    expect(screen.getByRole("button", { name: /Mais opções · Transferência/ })).toBeDefined();
  });

  it("a edição de uma transferência já abre as opções, para o valor não ficar escondido", () => {
    montar({ editing: { ...RECORD, reportState: "transfer" } });
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));

    expect(screen.getByRole("button", { name: /^Mais opções/ }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect((screen.getByRole("radio", { name: "Transferência" }) as HTMLInputElement).checked).toBe(
      true,
    );
  });
});

describe("estado nas contas", () => {
  it("lançamento novo sem escolha não grava reportState", () => {
    const { onSubmit } = montar();
    ateOPagamento();
    enviar();

    expect(onSubmit.mock.calls[0]?.[0]).not.toHaveProperty("reportState");
  });

  it("marcar como transferência emite reportState transfer", () => {
    const { onSubmit } = montar();
    ateOPagamento();
    maisOpcoes();
    escolher("Transferência");
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ reportState: "transfer" }),
      null,
    );
  });

  it("desmarcar na edição emite reportState null", () => {
    const { onSubmit } = montar({ editing: { ...RECORD, reportState: "hidden" } });
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    expect((screen.getByRole("radio", { name: "Não mostrar" }) as HTMLInputElement).checked).toBe(
      true,
    );

    escolher("Sim");
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ reportState: null }), null);
  });

  it("valor desconhecido de versão futura aparece como Conta e não é regravado", () => {
    const futuro = { ...RECORD, reportState: "archived" } as unknown as Transaction;
    const { onSubmit } = montar({ editing: futuro });
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    maisOpcoes();
    expect((screen.getByRole("radio", { name: "Sim" }) as HTMLInputElement).checked).toBe(true);

    enviar();

    expect(onSubmit.mock.calls[0]?.[0]).not.toHaveProperty("reportState");
  });
});

describe("referências e listas vazias", () => {
  it("mantém a seleção de uma categoria apagada, com rótulo neutro", () => {
    montar({ editing: { ...RECORD, categoryId: "cat-apagada" } });

    fireEvent.click(screen.getByRole("button", { name: /Categoria/ }));

    expect(screen.getByRole("radio", { name: "Categoria removida" })).toHaveProperty(
      "checked",
      true,
    );
  });

  it("sem nada cadastrado mostra atalho em vez de dropdown vazio", () => {
    montar({ categories: [], paymentMethods: [] });
    preencherDados();
    continuar(); // Categoria

    expect(screen.queryByRole("radio", { name: "Alimentacao" })).toBeNull();
    expect(screen.getByText(/Cadastre em Categorias/)).toBeDefined();
  });
});

describe("categoria filtrada pelo tipo do lancamento", () => {
  const TODAS: Category[] = [
    { ...(CATEGORIAS[0] as Category), id: "cat-desp", name: "Alimentacao", kind: "expense" },
    { ...(CATEGORIAS[0] as Category), id: "cat-rec", name: "Salario", kind: "income" },
    { ...(CATEGORIAS[0] as Category), id: "cat-ambos", name: "Investimentos", kind: "both" },
  ];

  function ateACategoria() {
    preencherDados();
    continuar(); // Categoria
  }

  it("despesa nao oferece categoria de receita", () => {
    // "Salario" oferecido ao lancar uma despesa e a razao de `kind` existir.
    montar({ categories: TODAS, initialKind: "expense" });
    ateACategoria();

    expect(opcoes()).toContain("Alimentacao");
    expect(opcoes()).not.toContain("Salario");
  });

  it("receita nao oferece categoria de despesa", () => {
    montar({ categories: TODAS, initialKind: "income" });
    ateACategoria();

    expect(opcoes()).toContain("Salario");
    expect(opcoes()).not.toContain("Alimentacao");
  });

  it("categoria dos dois lados aparece nas duas listas", () => {
    montar({ categories: TODAS, initialKind: "expense" });
    ateACategoria();
    expect(opcoes()).toContain("Investimentos");

    cleanup();

    montar({ categories: TODAS, initialKind: "income" });
    ateACategoria();
    expect(opcoes()).toContain("Investimentos");
  });

  it("trocar o tipo na etapa 1 troca a lista de categorias", () => {
    // O filtro e reativo: sem isso, quem abre pelo botao de despesa e muda para
    // receita continuaria vendo as categorias erradas.
    montar({ categories: TODAS, initialKind: "expense" });
    preencherDados();
    fireEvent.click(screen.getByRole("radio", { name: /receita/i }));
    ateACategoria();

    expect(opcoes()).toContain("Salario");
    expect(opcoes()).not.toContain("Alimentacao");
  });

  it("a categoria escolhida sobrevive a troca de tipo com o proprio nome", () => {
    // Reanexada a grade, e nao tratada como referencia morta: rotula-la
    // "Categoria removida" seria mentira — ela existe, so nao serve a este lado
    // do lancamento.
    montar({ categories: TODAS, initialKind: "expense" });
    ateACategoria();
    escolher("Alimentacao");
    fireEvent.click(screen.getByRole("button", { name: /Dados/ }));
    fireEvent.click(screen.getByRole("radio", { name: /receita/i }));
    fireEvent.click(screen.getByRole("button", { name: /Categoria/ }));

    expect(screen.getByRole("radio", { name: "Alimentacao" })).toHaveProperty("checked", true);
    expect(screen.queryByRole("radio", { name: "Categoria removida" })).toBeNull();
  });

  it("trocar o tipo nao apaga em silencio a categoria ja escolhida", () => {
    // Mesmo caminho da referencia apagada: a EntitySelect mantem selecionado o
    // que sumiu da lista. Limpar aqui apagaria uma escolha do usuario por causa
    // de um toque no segmento de tipo.
    const { onSubmit } = montar({ categories: TODAS, initialKind: "expense" });
    ateACategoria();
    escolher("Alimentacao");
    fireEvent.click(screen.getByRole("button", { name: /Dados/ }));
    fireEvent.click(screen.getByRole("radio", { name: /receita/i }));
    avancarAteOFim();
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "income", categoryId: "cat-desp" }),
      null,
    );
  });

  it("emite regra de recorrencia na etapa Repetir", () => {
    const { onSubmit } = montar({ today: "2026-08-11" });
    preencherDados("Salário", "5000,00");
    abrirEtapaRepetir();
    fireEvent.click(screen.getByRole("radio", { name: "Repete" }));
    fireEvent.click(screen.getByRole("radio", { name: "Mensal" }));
    fireEvent.change(screen.getByLabelText(/^quando$/i), {
      target: { value: "nthBusinessDay" },
    });
    fireEvent.input(screen.getByLabelText(/nº do dia útil/i), { target: { value: "5" } });
    avancarAteOFim();
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Salário", amountMinor: 500_000 }),
      {
        frequency: "monthly",
        scheduleType: "nthBusinessDay",
        scheduleN: 5,
        endOn: null,
        variable: false,
      },
    );
  });

  it("o rascunho de Outra frequência chega ao envio com a escolha dos totais", () => {
    const { onSubmit } = montar({
      initialDraft: {
        kind: "expense",
        description: "Poupança",
        amountMinor: 5_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: "2026-08-08",
        recurrenceId: null,
        occurrenceKey: null,
        reportState: "transfer",
      },
    });
    enviar();
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ reportState: "transfer" });
  });

  it("o rascunho de Outra frequência leva o foco à etapa Repetir", () => {
    montar({
      initialDraft: {
        kind: "expense",
        description: "Poupança",
        amountMinor: 5_000,
        currency: "BRL",
        categoryId: null,
        paymentMethodId: null,
        cashbackMinor: null,
        occurredOn: "2026-08-08",
        recurrenceId: null,
        occurrenceKey: null,
      },
    });
    const focused = document.activeElement as HTMLInputElement;
    expect(focused.closest(".hf-step")).not.toBeNull();
    // Na opção marcada: focada outra do grupo, a primeira seta do teclado mudaria a escolha.
    expect(focused.checked).toBe(true);
  });

  it("initialRepeats abre o lançamento já como série mensal, e sem ele é avulso", () => {
    const { onSubmit } = montar({ initialKind: "income", initialRepeats: true });
    preencherDados("Salário", "5000,00");
    enviar();
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "income", description: "Salário" }),
      expect.objectContaining({ frequency: "monthly", scheduleType: "dayOfMonth" }),
    );
    cleanup();

    const avulso = montar({ initialKind: "income" });
    preencherDados("Salário", "5000,00");
    enviar();
    expect(avulso.onSubmit).toHaveBeenCalledWith(expect.anything(), null);
  });

  it("valor variável entra na regra da série", () => {
    const { onSubmit } = montar({ today: "2026-08-11" });
    preencherDados("Conta de luz", "200,00");
    abrirEtapaRepetir();
    fireEvent.click(screen.getByRole("radio", { name: "Repete" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /valor varia todo mês/i }));
    expect(screen.getByText(/média dos últimos 6 confirmados/)).toBeDefined();
    avancarAteOFim();
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Conta de luz" }),
      expect.objectContaining({ variable: true }),
    );
  });

  it("na edicao nao oferece a etapa de repetir", () => {
    montar({ editing: RECORD });
    expect(screen.queryByRole("button", { name: /^Repetir$/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Categoria/ })).toBeDefined();
  });
});

describe("regressao: avancar nao pode virar submit", () => {
  it("o botao de avancar nao se transforma em salvar sob o proprio clique", () => {
    // Os dois botoes ocupavam a mesma posicao no JSX, entao o Preact
    // reaproveitava o no e so trocava o atributo `type`. O navegador executa a
    // activation behavior **depois** do handler: o clique em "Continuar"
    // avancava a etapa, o no virava type="submit", e o lancamento era gravado
    // em vez de a etapa 3 aparecer.
    //
    // Clique sintetico nao reproduz — roda tudo sincrono, antes do re-render.
    // Por isso o teste afirma a causa, e nao o sintoma.
    montar();
    preencherDados();
    continuar(); // Ainda nao e a ultima etapa (falta Pagamento e Repetir)

    const avancar = screen.getByRole("button", { name: "Continuar" });
    expect(avancar.getAttribute("type")).toBe("button");
    fireEvent.click(avancar);

    // Continuar de novo: se o no tivesse virado submit, gravaria aqui.
    expect(screen.getByRole("button", { name: "Continuar" }).getAttribute("type")).toBe("button");
    expect(screen.queryByRole("button", { name: /adicionar|salvar/i })).toBeNull();
  });
});

describe("data em atalhos", () => {
  it("Hoje é o padrão e Ontem troca a data num toque", () => {
    const { onSubmit } = montar();
    ateOPagamento();
    expect(screen.getByRole("button", { name: "Hoje" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Ontem" }));
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ occurredOn: "2026-08-07" }),
      null,
    );
  });

  it("Outra data abre o calendário e o chip passa a mostrar a data escolhida", () => {
    montar();
    ateOPagamento();

    fireEvent.click(screen.getByRole("button", { name: "Outra data" }));
    fireEvent.click(screen.getByRole("button", { name: "4 de agosto de 2026" }));

    expect(screen.getByRole("button", { name: /Ter, 4 ago/ })).toBeDefined();
  });
});

describe("recorrência", () => {
  it("mostra as próximas vezes calculadas pela regra", () => {
    montar({ today: "2026-09-24" });
    preencherDados("Salário", "6500,00");
    abrirEtapaRepetir();

    fireEvent.click(screen.getByRole("radio", { name: "Repete" }));

    for (const chip of ["24 out", "24 nov", "24 dez", "24 jan"]) {
      expect(screen.getByText(chip)).toBeDefined();
    }
  });

  it("o resumo mostra o que foi preenchido na etapa 1", () => {
    montar();
    preencherDados("Padaria", "12,34");
    continuar();

    expect(screen.getByText("Padaria")).toBeDefined();
    expect(screen.getByText(/R\$\s12,34/)).toBeDefined();
  });
});

describe("edição", () => {
  it("ocorrência de série oferece ajustar a recorrência", () => {
    const onAdjustRecurrence = vi.fn();
    montar({
      editing: { ...RECORD, recurrenceId: "SERIE-1", occurrenceKey: "SERIE-1:2026-08" },
      onAdjustRecurrence,
    });

    fireEvent.click(screen.getByRole("button", { name: "Ajustar repetição" }));

    expect(onAdjustRecurrence).toHaveBeenCalledTimes(1);
    // Os dois botões antigos deram lugar a esta linha.
    expect(screen.queryByRole("button", { name: "Reajustar série" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tornar valor variável" })).toBeNull();
  });

  it("salvar uma estimativa a confirma, mesmo sem mudar o valor", () => {
    const { onSubmit } = montar({
      editing: {
        ...RECORD,
        recurrenceId: "SERIE-1",
        occurrenceKey: "SERIE-1:2026-08",
        estimated: true,
      },
    });
    expect(screen.getByText("Valor estimado. Salvar confirma este lançamento.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ estimated: false }), null);
  });

  it("salvar um lançamento comum não mexe em `estimated`", () => {
    const { onSubmit } = montar({ editing: RECORD });

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit.mock.calls[0]?.[0]).not.toHaveProperty("estimated");
  });

  it("sem problema não há alerta nem texto de código solto", () => {
    montar({ editing: RECORD });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).not.toContain("problem !== null");
  });

  it("lançamento avulso não oferece ajustar a recorrência", () => {
    montar({ editing: RECORD, onAdjustRecurrence: vi.fn() });

    expect(screen.queryByRole("button", { name: "Ajustar repetição" })).toBeNull();
  });

  it("salva direto do primeiro passo, sem percorrer os outros", () => {
    const { onSubmit } = montar({ editing: RECORD });
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Feira" } });

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ description: "Feira" }), null);
  });

  it("na etapa 1 da edição a esquerda cancela e nunca grava, e Salvar é o primário", () => {
    const { onSubmit, onCancel } = montar({ editing: RECORD });
    const salvar = screen.getByRole("button", { name: "Salvar" });
    const cancelar = screen.getByRole("button", { name: "Cancelar" });
    expect(salvar.getAttribute("type")).toBe("submit");
    expect(salvar.className).toContain("bg-highlight");
    expect(cancelar.getAttribute("type")).toBe("button");

    fireEvent.click(cancelar);

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("'Mais campos' leva à categoria sem gravar", () => {
    const { onSubmit } = montar({ editing: RECORD });

    fireEvent.click(screen.getByRole("button", { name: "Mais campos" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Sem categoria" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Salvar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDefined();
  });

  it("criar não oferece 'Mais campos'", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Mais campos" })).toBeNull();
  });

  it("exclui só depois de segurar a lixeira", () => {
    vi.useFakeTimers();
    const onDelete = vi.fn();
    montar({ editing: RECORD, onDelete });
    const lixeira = screen.getByRole("button", { name: "Excluir Mercado (segure para confirmar)" });

    fireEvent.pointerDown(lixeira);
    fireEvent.pointerUp(lixeira);
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.pointerDown(lixeira);
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("diz quem criou o lançamento", () => {
    montar({ editing: RECORD, author: { name: "Luiz", color: "sky" } });

    expect(screen.getByText(/Criado por Luiz/)).toBeDefined();
  });

  it("o autor fica fora da linha do contador e das setas (divide a linha com Mais campos)", () => {
    montar({
      editing: RECORD,
      author: { name: "Maria Aparecida dos Santos", color: "sky" },
    });

    const autor = screen.getByText(/Criado por Maria Aparecida/);
    const contador = screen.getByText("1 de 3");
    // Dividindo a linha com o contador, o nome comprido o espremia ("1 / de / 3").
    expect(autor.parentElement?.contains(contador)).toBe(false);
    expect(autor.className).toContain("truncate");
    expect(screen.getByRole("button", { name: "Próxima etapa" })).toBeDefined();
  });

  it("a linha do autor mantém o toque de 44px mas cede 16px ao teclado (#142)", () => {
    montar({ editing: RECORD, author: { name: "Luiz", color: "sky" } });

    const maisCampos = screen.getByRole("button", { name: "Mais campos" });
    expect(maisCampos.className).toContain("min-h-11");
    // A margem negativa é o que tira a linha do cálculo de altura sem encolher o alvo.
    expect(maisCampos.className).toContain("-my-2");
  });

  it("o teclado da edição usa teclas de 44px desde 830px de altura; o da criação não", () => {
    montar({ editing: RECORD });
    expect(screen.getByRole("button", { name: "Apagar" }).className).toContain("short:h-[44px]");
    cleanup();

    montar();
    expect(screen.getByRole("button", { name: "Apagar" }).className).not.toContain(
      "short:h-[44px]",
    );
  });
});

describe("TransactionWizard: sugestão de categoria", () => {
  const historico = {
    ...stateOf({
      transactions: [
        tx("h1", "expense", 900, "2026-08-01", "cat-1", { description: "Padaria Pão Quente" }),
      ],
    }),
    categories: { "cat-1": CATEGORIAS[0] as Category },
  };
  const categoryIndex = buildCategoryIndex(historico);

  it("sugere a categoria do histórico mesmo com outra caixa, acento ou número de loja", () => {
    montar({ categoryIndex });
    expect(screen.queryByTestId("category-suggestion")).toBeNull();

    fireEvent.input(screen.getByLabelText("Descrição"), {
      target: { value: "PADARIA PAO QUENTE 042" },
    });
    expect(screen.getByTestId("category-suggestion").textContent).toMatch(/Alimentacao/);
  });

  it("não grava a sugestão sozinha: sem 'Usar' o lançamento sai sem categoria", () => {
    const { onSubmit } = montar({ categoryIndex });
    preencherDados("Padaria Pão Quente 7");
    for (const _ of [1, 2, 3]) fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Adicionar despesa/ }));
    expect(onSubmit.mock.calls[0]?.[0].categoryId).toBeNull();
  });

  it("'Usar' aplica a categoria sugerida", () => {
    const { onSubmit } = montar({ categoryIndex });
    preencherDados("padaria pao quente");
    fireEvent.click(screen.getByRole("button", { name: "Usar" }));
    expect(screen.queryByTestId("category-suggestion")).toBeNull();
    for (const _ of [1, 2, 3]) fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Adicionar despesa/ }));
    expect(onSubmit.mock.calls[0]?.[0].categoryId).toBe("cat-1");
  });

  it("pode ser dispensada", () => {
    montar({ categoryIndex });
    preencherDados("Padaria Pão Quente");
    fireEvent.click(screen.getByRole("button", { name: "Dispensar sugestão" }));
    expect(screen.queryByTestId("category-suggestion")).toBeNull();
  });

  it("nunca sobrescreve categoria já escolhida na edição", () => {
    montar({
      categoryIndex,
      editing: { ...RECORD, description: "Padaria Pão Quente", categoryId: "outra-cat" },
    });
    expect(screen.queryByTestId("category-suggestion")).toBeNull();
  });
});

describe("frequencia da recorrencia", () => {
  function abrirRepetir() {
    const handlers = montar({ today: "2026-08-11" });
    preencherDados("Feira", "100,00");
    abrirEtapaRepetir();
    fireEvent.click(screen.getByRole("radio", { name: "Repete" }));
    return handlers;
  }

  it("oferece Semanal, Quinzenal, Mensal e Anual, nessa ordem", () => {
    abrirRepetir();
    const group = screen.getByRole("group", { name: "Frequência" });
    const values = within(group)
      .getAllByRole("radio")
      .map((radio) => radio.getAttribute("value"));

    expect(values).toEqual(["weekly", "biweekly", "monthly", "annual"]);
    expect(screen.queryByRole("radio", { name: "Bimestral" })).toBeNull();
  });

  it("semanal esconde Quando e Dia, e grava a regra sem eles", () => {
    const { onSubmit } = abrirRepetir();
    fireEvent.click(screen.getByRole("radio", { name: "Semanal" }));

    expect(screen.queryByLabelText(/^quando$/i)).toBeNull();
    expect(screen.queryByText(/usa o último dia/)).toBeNull();
    expect(screen.getByText(/a cada 7 dias/)).toBeDefined();
    avancarAteOFim();
    enviar();

    expect(onSubmit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ frequency: "weekly", scheduleType: "dayOfMonth" }),
    );
  });

  it("o texto do valor variavel acompanha a frequencia", () => {
    abrirRepetir();
    expect(screen.getByRole("checkbox", { name: /Valor varia todo mês/ })).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "Semanal" }));
    expect(screen.getByRole("checkbox", { name: /Valor varia toda semana/ })).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "Quinzenal" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Valor varia a cada quinzena/ }));
    expect(screen.getByText(/Cada quinzena nasce com a média/)).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "Anual" }));
    expect(screen.getByRole("checkbox", { name: /Valor varia todo ano/ })).toBeDefined();
  });
});

describe("parcelas no passo Pagamento", () => {
  function maisParcelas(vezes: number) {
    for (let i = 0; i < vezes; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Mais parcelas" }));
    }
  }

  /** No crédito, com o stepper à vista (1x). */
  function abrirParcelas(valor = "100,00") {
    const handlers = montar({ today: "2026-08-15" });
    ateOPagamento("Geladeira", valor);
    escolher(/Cartao credito/);
    return handlers;
  }

  it("a criação termina em Repetir, depois de Categoria e Pagamento", () => {
    montar();
    const etapas = within(screen.getByRole("list", { name: "Etapas" }))
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label"));
    expect(etapas).toEqual(["Dados", "Categoria", "Pagamento", "Repetir"]);
  });

  it("o stepper aparece no crédito e em outro, e sem forma de pagamento", () => {
    montar();
    ateOPagamento();
    expect(screen.getByText("À vista")).toBeDefined();
    escolher(/Cartao credito/);
    expect(screen.getByRole("button", { name: "Mais parcelas" })).toBeDefined();
    escolher(/Vale/);
    expect(screen.getByRole("button", { name: "Mais parcelas" })).toBeDefined();
  });

  it("receita não parcela mesmo no crédito, e grava à vista", () => {
    const { onSubmit } = montar({ today: "2026-08-15" });
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    ateOPagamento("Venda", "100,00");
    escolher(/Cartao credito/);

    expect(screen.queryByRole("button", { name: "Mais parcelas" })).toBeNull();
    expect(screen.queryByText("À vista")).toBeNull();
    enviar();
    // Sem regra de recorrência (o segundo argumento): nada de série de parcelas.
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ kind: "income" }), null);
  });

  it("some no Pix, no débito e no dinheiro, e volta a 1x", () => {
    const { onSubmit } = abrirParcelas();
    maisParcelas(3);
    expect(screen.getByText("4x")).toBeDefined();

    for (const forma of [/Pix/, /Cartao debito/, /Dinheiro/]) {
      escolher(forma);
      expect(screen.queryByRole("button", { name: "Mais parcelas" })).toBeNull();
    }
    enviar();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 10_000 }), null);
  });

  it("divide o total, mostra a sobra na 1ª e nomeia a ação no botão", () => {
    abrirParcelas();
    maisParcelas(2);

    const previa = screen.getByTestId("installment-preview").textContent;
    expect(previa).toMatch(/3x de R\$\s33,33/);
    expect(previa).toMatch(/1ª em 15 ago, última em 15 out 2026/);
    expect(previa).toMatch(/1ª parcela de R\$\s33,34/);
    avancarAteOFim();
    expect(screen.getByRole("button", { name: "Lançar 3x" })).toBeDefined();
  });

  it("divisão exata não fala em sobra", () => {
    abrirParcelas("90,00");
    maisParcelas(2);
    expect(screen.getByTestId("installment-preview").textContent).not.toMatch(/sobram/);
  });

  it("emite o total no draft e a regra com o número de vezes", () => {
    const { onSubmit } = abrirParcelas();
    maisParcelas(9);
    avancarAteOFim();
    fireEvent.click(screen.getByRole("button", { name: /Lançar 10x/ }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Geladeira", amountMinor: 10_000 }),
      {
        frequency: "monthly",
        scheduleType: "dayOfMonth",
        scheduleN: 15,
        endOn: "2027-05-15",
        variable: false,
        installments: 10,
      },
    );
  });

  it("o limite é 48x e o total em centavos", () => {
    abrirParcelas();
    maisParcelas(47);
    expect(screen.getByText("48x")).toBeDefined();
    expect(screen.getByRole("button", { name: "Mais parcelas" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: /Dados/ }));
    tapAmount("0,05");
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    expect(screen.getByTestId("installment-preview").textContent).toMatch(/^5x de R\$\s0,01/);
  });

  it("12x a partir de 15 ago mostra a última em 15 jul 2027", () => {
    abrirParcelas();
    maisParcelas(11);
    expect(screen.getByTestId("installment-preview").textContent).toMatch(/última em 15 jul 2027/);
  });

  it("trocar para Pix zera a escolha: voltar ao crédito começa em 1x", () => {
    abrirParcelas();
    maisParcelas(4);
    escolher(/Pix/);
    escolher(/Cartao credito/);
    expect(screen.getByText("1x")).toBeDefined();
  });

  it("valor de um centavo não parcela", () => {
    const { onSubmit } = abrirParcelas("0,01");
    expect(screen.getByRole("button", { name: "Mais parcelas" })).toHaveProperty("disabled", true);
    enviar();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 1 }), null);
  });

  it("parcelado troca a etapa Repetir pela prévia das parcelas, com data e valor de cada uma", () => {
    abrirParcelas("100,00");
    maisParcelas(2);
    const etapas = within(screen.getByRole("list", { name: "Etapas" }))
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label"));
    expect(etapas).toEqual(["Dados", "Categoria", "Pagamento", "Parcelas"]);

    fireEvent.click(screen.getByRole("button", { name: "Parcelas" }));

    expect(screen.queryByRole("radio", { name: "Repete" })).toBeNull();
    const linhas = within(screen.getByRole("list", { name: "Parcelas e datas" })).getAllByRole(
      "listitem",
    );
    expect(linhas.map((linha) => (linha.textContent ?? "").replace(/\s/g, " "))).toEqual([
      "1/3 15 ago 2026R$ 33,34",
      "2/3 15 set 2026R$ 33,33",
      "3/3 15 out 2026R$ 33,33",
    ]);
    expect(screen.getByText(/1ª parcela com os centavos que sobram/)).toBeDefined();
  });

  it("à vista, a última etapa resume o que o botão grava", () => {
    montar({ today: "2026-08-15" });
    ateOPagamento("Geladeira", "100,00");
    escolher(/Pix/);
    abrirEtapaRepetir();

    const resumo = (screen.getByTestId("launch-summary").textContent ?? "").replace(/\s/g, " ");
    expect(resumo).toContain("Despesa de R$ 100,00");
    expect(resumo).toContain("Geladeira");
    expect(resumo).toContain("Pix");
    expect(resumo).toContain("15 ago");
    expect(screen.queryByRole("list", { name: "Parcelas e datas" })).toBeNull();
  });

  it("a prévia das parcelas é a última etapa e o botão final grava a série", () => {
    const { onSubmit } = abrirParcelas("100,00");
    maisParcelas(2);
    fireEvent.click(screen.getByRole("button", { name: "Parcelas" }));

    fireEvent.click(screen.getByRole("button", { name: "Lançar 3x" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 10_000, occurredOn: "2026-08-15" }),
      expect.objectContaining({ installments: 3 }),
    );
  });

  it("voltar a 1x devolve a etapa Repetir e libera o Repete", () => {
    const { onSubmit } = abrirParcelas();
    maisParcelas(1);
    fireEvent.click(screen.getByRole("button", { name: "Menos parcelas" }));
    abrirEtapaRepetir();

    expect(screen.queryByRole("list", { name: "Parcelas e datas" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Repete" })).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("radio", { name: "Não repete" }));
    fireEvent.click(screen.getByRole("button", { name: /Adicionar despesa/ }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 10_000 }), null);
  });

  it("editar uma parcela mostra Parcela k de N em leitura", () => {
    montar({
      editing: { ...RECORD, recurrenceId: "SERIE-1", occurrenceKey: "SERIE-1:2026-10" },
      installment: { k: 3, n: 10 },
    });
    fireEvent.click(screen.getByRole("button", { name: /Pagamento/ }));
    expect(screen.getByTestId("installment-position").textContent).toContain("Parcela 3 de 10");
    expect(screen.queryByRole("button", { name: "Mais parcelas" })).toBeNull();
  });
});

describe("teclado de valor", () => {
  it("tocar 2, 8, 9, 00 dá R$ 289,00", () => {
    montar();
    for (const tecla of ["2", "8", "9", "00"]) {
      fireEvent.click(screen.getByRole("button", { name: tecla === "00" ? "Dois zeros" : tecla }));
    }
    const valor = screen.getByRole("group", { name: "Valor" });
    expect(valor.textContent).toContain("289,00");
    expect(valor.querySelector("output")?.textContent).toBe("R$ 289,00");
  });

  it("o teclado físico grava dígitos e Backspace", () => {
    montar();
    const teclado = screen.getByRole("group", { name: "Teclado de valor" });
    for (const key of ["1", "2", "5"]) fireEvent.keyDown(teclado, { key });
    fireEvent.keyDown(teclado, { key: "Backspace" });
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("0,12");
  });

  it("o foco na Descrição recolhe o teclado e tocar no valor o traz de volta", () => {
    montar();
    expect(screen.getByRole("group", { name: "Teclado de valor" })).toBeDefined();

    fireEvent.focus(screen.getByLabelText("Descrição"));
    expect(screen.queryByRole("group", { name: "Teclado de valor" })).toBeNull();

    fireEvent.click(within(screen.getByRole("group", { name: "Valor" })).getByRole("button"));
    expect(screen.getByRole("group", { name: "Teclado de valor" })).toBeDefined();
  });

  it("o teclado físico continua valendo depois de tocar em Despesa/Receita", () => {
    montar();
    const receita = screen.getByRole("radio", { name: "Receita" });
    fireEvent.click(receita);
    fireEvent.keyDown(receita, { key: "4" });
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("0,04");
  });

  it("Enter na Descrição avança de etapa e não grava", () => {
    const { onSubmit } = montar();
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Padaria" } });
    tapAmount("10,00");
    fireEvent.keyDown(screen.getByLabelText("Descrição"), { key: "Enter" });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Sem categoria" })).toBeDefined();
  });

  it("o botão do valor anuncia o teclado e se está aberto", () => {
    montar();
    const botao = within(screen.getByRole("group", { name: "Valor" })).getByRole("button", {
      name: "Mostrar teclado",
    });
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    fireEvent.focus(screen.getByLabelText("Descrição"));
    expect(botao.getAttribute("aria-expanded")).toBe("false");
  });

  it("as setas do Progress avançam e voltam de etapa", () => {
    montar();
    ateOPagamento();
    fireEvent.click(screen.getByRole("button", { name: /Anterior|Voltar etapa|Etapa anterior/i }));
    expect(screen.getByRole("radio", { name: "Sem categoria" })).toBeDefined();
  });

  it("digitar na Descrição não mexe no valor", () => {
    montar();
    fireEvent.keyDown(screen.getByLabelText("Descrição"), { key: "7" });
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("0,00");
  });

  it("editar começa com os dígitos do lançamento", () => {
    montar({ editing: RECORD });
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("123,45");
  });
});

describe("só este ou este e os próximos", () => {
  const OCORRENCIA: Transaction = {
    ...RECORD,
    recurrenceId: "SERIE-1",
    occurrenceKey: "SERIE-1:2026-08",
  };

  /** Pergunta só quando a categoria muda, como faria `planSeriesEdit`. */
  function perguntaSeCategoria(draft: { categoryId: string | null }) {
    return draft.categoryId === OCORRENCIA.categoryId
      ? null
      : { fields: ["categoryId" as const], following: 2 };
  }

  function trocarCategoriaESalvar() {
    continuar();
    escolher(/Alimentacao/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
  }

  it("trocar a categoria pergunta antes de gravar e avisa quantas próximas mudam", () => {
    const { onSubmit } = montar({ editing: OCORRENCIA, askScope: perguntaSeCategoria });
    expect(screen.getByText(/você escolhe se a mudança vale só para este/)).toBeDefined();

    trocarCategoriaESalvar();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/Você mudou a categoria de um lançamento que se repete/)).toBeDefined();
    expect(screen.getByText(/2 já lançados depois deste também mudam/)).toBeDefined();
  });

  it("'Este e os próximos' grava com o escopo da série", () => {
    const { onSubmit } = montar({ editing: OCORRENCIA, askScope: perguntaSeCategoria });
    trocarCategoriaESalvar();

    fireEvent.click(screen.getByRole("radio", { name: /Este e os próximos/ }));
    // Marcar a opção de maior alcance não grava: só o "Salvar" do rodapé.
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: "cat-1" }),
      null,
      "following",
    );
  });

  it("'Só este' vem marcado e 'Salvar' grava só a ocorrência", () => {
    const { onSubmit } = montar({ editing: OCORRENCIA, askScope: perguntaSeCategoria });
    trocarCategoriaESalvar();

    expect((screen.getByRole("radio", { name: /Só este/ }) as HTMLInputElement).checked).toBe(true);
    expect(
      (screen.getByRole("radio", { name: /Este e os próximos/ }) as HTMLInputElement).checked,
    ).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: "cat-1" }),
      null,
      "one",
    );
  });

  it("'Voltar' devolve o formulário com o rascunho intacto", () => {
    const { onSubmit } = montar({ editing: OCORRENCIA, askScope: perguntaSeCategoria });
    trocarCategoriaESalvar();

    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

    expect(onSubmit).not.toHaveBeenCalled();
    // De volta ao passo em que estava, com a categoria escolhida no resumo.
    expect(screen.getByText("Forma de pagamento")).toBeDefined();
    expect(screen.getByText(/Alimentacao/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: "cat-1" }),
      null,
      "one",
    );
  });

  it("sem campo da série mudado, salva direto", () => {
    const { onSubmit } = montar({ editing: OCORRENCIA, askScope: perguntaSeCategoria });
    fireEvent.input(screen.getByLabelText("Descrição"), { target: { value: "Feira" } });

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ description: "Feira" }), null);
    expect(screen.queryByRole("radio", { name: /Só este/ })).toBeNull();
  });
});

describe("Nova categoria por cima do lançamento", () => {
  const PETS: Category = {
    ...ALIVE,
    id: "cat-pets",
    name: "Pets",
    icon: "paw-print",
    color: "amber",
    kind: "expense",
  };

  /** Dados preenchidos, na etapa Categoria, tocando em "Nova". */
  function abrirNova(onCreateCategory = vi.fn().mockResolvedValue(PETS)) {
    const handlers = montar({ onCreateCategory });
    preencherDados("Ração", "45,00");
    continuar();
    fireEvent.click(screen.getByRole("button", { name: "Nova" }));
    return { ...handlers, onCreateCategory };
  }

  it("não oferece 'Gerenciar': a etapa só cria, e gerenciar fica em Ajustes", () => {
    montar({ onCreateCategory: vi.fn() });
    preencherDados();
    continuar();
    expect(screen.queryByRole("button", { name: "Gerenciar" })).toBeNull();
  });

  it("sem onCreateCategory a grade não oferece 'Nova'", () => {
    montar();
    preencherDados();
    continuar();
    expect(screen.queryByRole("button", { name: "Nova" })).toBeNull();
  });

  it("'Nova' abre o cadastro no lugar do formulário, já com o tipo do lançamento", () => {
    abrirNova();
    expect(screen.getByRole("heading", { name: "Nova categoria" })).toBeDefined();
    expect((screen.getByRole("radio", { name: "Despesas" }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(screen.queryByRole("radio", { name: "Sem categoria" })).toBeNull();
  });

  it("numa receita o cadastro nasce com Receitas", () => {
    const handlers = montar({ onCreateCategory: vi.fn() });
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    preencherDados("Freela", "300,00");
    continuar();
    fireEvent.click(screen.getByRole("button", { name: "Nova" }));
    expect((screen.getByRole("radio", { name: "Receitas" }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(handlers.onSubmit).not.toHaveBeenCalled();
  });

  it("cancelar volta ao lançamento na mesma etapa, sem categoria nova e com tudo intacto", () => {
    const { onCreateCategory } = abrirNova();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCreateCategory).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Sem categoria" })).toBeDefined();
    expect(screen.getByText(/Ração/)).toBeDefined();
    expect(screen.getByText(/45,00/)).toBeDefined();
  });

  it("criar volta ao lançamento e marca o id criado (o App então a entrega na grade)", async () => {
    const { onSubmit, onCreateCategory } = abrirNova();
    fireEvent.input(screen.getByRole("textbox", { name: "Nome" }), { target: { value: "Pets" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Adicionar categoria" }));
    });

    expect(onCreateCategory).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Pets", kind: "expense" }),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Nova categoria" })).toBeNull();
    // Aqui a lista de categorias é fixa (no App ela se atualiza com a gravação), então o id novo
    // aparece como referência sem cadastro: o que prova é que ele foi marcado.
    expect(
      (screen.getByRole("radio", { name: "Categoria removida" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByText(/Ração/)).toBeDefined();
  });

  it("se a gravação da categoria falha, o cadastro continua aberto e nada é marcado", async () => {
    const onCreateCategory = vi.fn().mockRejectedValue(new Error("sem espaço"));
    abrirNova(onCreateCategory);
    fireEvent.input(screen.getByRole("textbox", { name: "Nome" }), { target: { value: "Pets" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Adicionar categoria" }));
    });

    expect(screen.getByRole("heading", { name: "Nova categoria" })).toBeDefined();
  });
});
