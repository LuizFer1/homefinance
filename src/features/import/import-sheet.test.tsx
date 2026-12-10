import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stableEntityIdV2 } from "../../domain/ids/stable-id";
import type { TextItem } from "../../domain/import/lines";
import { parseStatement } from "../../domain/import/parse";
import { identify, importSeeds, planImport } from "../../domain/import/plan";
import { type AppState, EMPTY_APP_STATE } from "../../domain/model/app-state";
import type { Category } from "../../domain/model/category";
import type { PaymentMethod } from "../../domain/model/payment-method";
import type { Recurrence } from "../../domain/model/recurrence";
import { ALIVE } from "../../domain/model/row.fake";
import type { Transaction } from "../../domain/model/transaction";
import { ImportSheet } from "./import-sheet";
import { PdfPasswordError, PdfReaderUnavailableError, type ReadPdf } from "./read-pdf";

afterEach(cleanup);

const CARD: PaymentMethod = {
  ...ALIVE,
  id: "CARTAO-1",
  name: "Nubank",
  icon: "credit-card",
  color: "violet",
  kind: "credit",
};

const FOOD: Category = {
  ...ALIVE,
  id: "ALIM",
  name: "Alimentação",
  icon: "fork-knife",
  color: "amber",
  kind: "expense",
};

const PAST: Transaction = {
  ...ALIVE,
  id: "T-OLD",
  kind: "expense",
  description: "IFOOD *OUTRO",
  amountMinor: 1000,
  currency: "BRL",
  categoryId: "ALIM",
  paymentMethodId: null,
  cashbackMinor: null,
  occurredOn: "2026-08-01",
  userId: null,
  recurrenceId: null,
  occurrenceKey: null,
};

const LINES = [
  "Vencimento 10/10/2026",
  "12/09 IFOOD *RESTAURANTE 45,90",
  "15/07 LOJA X 03/10 150,00",
  "05/09 PAGAMENTO RECEBIDO -2.300,00",
];

/** Uma linha de texto por `y`, como o pdf.js entregaria. */
function itemsOf(lines: string[]): TextItem[] {
  return lines.map((str, i) => ({ str, x: 10, y: 800 - i * 12, width: 300, page: 1 }));
}

function stateWith(extra: Partial<AppState> = {}): AppState {
  return {
    ...EMPTY_APP_STATE,
    paymentMethods: { [CARD.id]: CARD },
    categories: { [FOOD.id]: FOOD },
    transactions: { [PAST.id]: PAST },
    ...extra,
  };
}

/**
 * O que o app de antes gravou ao importar `lines` (todas marcadas): as mesmas
 * linhas, nos ids v1 e sem `importKey`. O lugar v1 casa nos campos, e a revisão
 * reconhece a linha como já importada.
 */
function importedBefore(lines: string[]): Pick<AppState, "transactions" | "recurrences"> {
  const entries = parseStatement(lines, "card", "2026-10").entries.map((entry) => ({
    ...entry,
    selected: true,
    categoryId: null,
  }));
  const plan = planImport(entries, { paymentMethodId: CARD.id, referenceMonth: "2026-10" });
  const transactions: Record<string, Transaction> = { [PAST.id]: PAST };
  for (const { id, draft } of plan.transactions) {
    const { importKey: _novo, ...antigo } = draft;
    transactions[id] = { ...ALIVE, ...antigo, id, userId: null };
  }
  const recurrences: Record<string, Recurrence> = {};
  for (const { id, draft } of plan.series) {
    const { importKey: _novo, ...antigo } = draft;
    recurrences[id] = { ...ALIVE, ...antigo, id };
  }
  return { transactions, recurrences };
}

function pickFile() {
  const input = screen.getByLabelText("Escolher PDF") as HTMLInputElement;
  const file = new Blob(["%PDF"], { type: "application/pdf" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  fireEvent.change(input);
}

function renderSheet(readPdf: ReadPdf, state = stateWith()) {
  const onImport = vi.fn().mockResolvedValue({ transactions: 3, series: 1, confirmed: 0 });
  const onClose = vi.fn();
  render(
    <ImportSheet
      state={state}
      today="2026-10-01"
      readPdf={readPdf}
      onImport={onImport}
      onClose={onClose}
    />,
  );
  return { onImport, onClose };
}

describe("ImportSheet", () => {
  it("sem cartão cadastrado, explica e não deixa escolher o PDF", () => {
    renderSheet(vi.fn(), { ...EMPTY_APP_STATE });
    expect(screen.getByText(/cadastre um cartão/i)).toBeDefined();
    expect((screen.getByLabelText("Escolher PDF") as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Escolher PDF" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  describe("esqueleto das três fases", () => {
    const etapas = () =>
      within(screen.getByRole("list", { name: "Etapas" }))
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label"));
    const atual = () =>
      screen
        .getByRole("list", { name: "Etapas" })
        .querySelector("[aria-current='step']")
        ?.getAttribute("aria-label");
    const titulo = () => screen.getByText("Importar fatura ou extrato");

    it("a escolha tem Progress de três etapas, título fixo e Escolher PDF no rodapé com Cancelar", () => {
      const { onClose } = renderSheet(vi.fn());
      expect(etapas()).toEqual(["Arquivo", "Revisar", "Resumo"]);
      expect(atual()).toBe("Arquivo");
      expect(titulo()).toBeDefined();
      // Sem subtítulo com o nome da etapa: ele mora só no aria-label do Progress (#179, TRV-5).
      expect(screen.queryByText("Tipo, forma de pagamento e arquivo")).toBeNull();
      // O primário é o do rodapé, não um botão solto no corpo.
      const escolher = screen.getByRole("button", { name: "Escolher PDF" });
      expect(escolher.className).toContain("bg-highlight");
      // Mesma linha de rodapé do Cancelar.
      expect(escolher.parentElement).toBe(
        screen.getByRole("button", { name: "Cancelar" }).parentElement,
      );
      fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("revisar e resumo mantêm o mesmo título e avançam o Progress", async () => {
      const { onImport } = renderSheet(() => Promise.resolve(itemsOf(LINES)));
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      expect(titulo()).toBeDefined();
      expect(screen.queryByText("Revisar linha a linha")).toBeNull();
      expect(screen.queryByText("Revisar linha a linha: confira antes de salvar")).toBeNull();
      expect(atual()).toBe("Revisar");

      onImport.mockResolvedValue({ transactions: 3, series: 1, confirmed: 0 });
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      expect(titulo()).toBeDefined();
      expect(atual()).toBe("Resumo");
      expect(screen.queryByText("Resumo da importação", { selector: "p" })).toBeNull();
      expect(screen.getByRole("button", { name: "Concluir" })).toBeDefined();
    });

    it("da revisão, a etapa Arquivo volta à escolha", async () => {
      renderSheet(() => Promise.resolve(itemsOf(LINES)));
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });

      fireEvent.click(screen.getByRole("button", { name: "Arquivo" }));

      expect(atual()).toBe("Arquivo");
      expect(screen.getByRole("button", { name: "Escolher PDF" })).toBeDefined();
    });
  });

  it("lê, sugere categoria, desmarca o pagamento e importa só o marcado", async () => {
    const { onImport } = renderSheet(() => Promise.resolve(itemsOf(LINES)));
    pickFile();

    await screen.findByRole("list", { name: "Lançamentos encontrados" });
    expect((screen.getByLabelText("Mês da fatura (vencimento)") as HTMLInputElement).value).toBe(
      "2026-10",
    );
    expect(
      (screen.getByLabelText("Categoria de IFOOD *RESTAURANTE") as HTMLSelectElement).value,
    ).toBe("ALIM");
    expect((screen.getByLabelText("Importar PAGAMENTO RECEBIDO") as HTMLInputElement).checked).toBe(
      false,
    );
    expect(screen.getByText("3/10")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Importar 2" }));

    await screen.findByText("3 lançamentos importados");
    const plan = onImport.mock.calls[0]?.[0];
    expect(plan.transactions).toHaveLength(1);
    expect(plan.transactions[0].draft).toMatchObject({
      description: "IFOOD *RESTAURANTE",
      categoryId: "ALIM",
      paymentMethodId: "CARTAO-1",
    });
    expect(plan.series).toHaveLength(1);
  });

  it("cada fase abre no topo do sheet, mesmo com a revisão rolada até o fim (#186)", async () => {
    const onImport = vi.fn().mockResolvedValue({ transactions: 3, series: 1, confirmed: 0 });
    render(
      // O Modal real rola neste contêiner; o teste usa o mesmo marcador.
      <div data-sheet-body="">
        <ImportSheet
          state={stateWith()}
          today="2026-10-01"
          readPdf={() => Promise.resolve(itemsOf(LINES))}
          onImport={onImport}
          onClose={vi.fn()}
        />
      </div>,
    );
    pickFile();
    await screen.findByRole("list", { name: "Lançamentos encontrados" });

    const corpo = document.querySelector("[data-sheet-body]") as HTMLElement;
    corpo.scrollTop = 666;
    expect(corpo.scrollTop).toBe(666);

    fireEvent.click(screen.getByRole("button", { name: "Importar 2" }));
    await screen.findByText("3 lançamentos importados");

    expect(corpo.scrollTop).toBe(0);
  });

  it("pede a senha de PDF protegido e tenta de novo com ela", async () => {
    const readPdf = vi
      .fn<ReadPdf>()
      .mockRejectedValueOnce(new PdfPasswordError(false))
      .mockResolvedValueOnce(itemsOf(LINES));
    renderSheet(readPdf);
    pickFile();

    fireEvent.input(await screen.findByLabelText("Senha do PDF"), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));

    await screen.findByRole("list", { name: "Lançamentos encontrados" });
    expect(readPdf.mock.calls[1]?.[1]).toBe("123");
  });

  it("PDF inválido vira texto em português, sem a mensagem do pdf.js", async () => {
    const invalido = new Error("Invalid PDF structure.");
    invalido.name = "InvalidPDFException";
    renderSheet(() => Promise.reject(invalido));
    pickFile();

    const aviso = (await screen.findByRole("alert")).textContent ?? "";
    expect(aviso).toMatch(/não parece ser um PDF válido/);
    expect(aviso).not.toMatch(/Invalid PDF/);
  });

  it("erro desconhecido na leitura não vaza a mensagem crua", async () => {
    renderSheet(() => Promise.reject(new Error("e.slice is not a function")));
    pickFile();

    const aviso = (await screen.findByRole("alert")).textContent ?? "";
    expect(aviso).toMatch(/Não foi possível ler este PDF/);
    expect(aviso).not.toMatch(/slice/);
  });

  it("distingue leitor não baixado de versão velha", async () => {
    // Online, o arquivo sumiu no deploy: pedir internet mandaria a pessoa
    // procurar um problema que ela não tem.
    renderSheet(() => Promise.reject(new PdfReaderUnavailableError(false, null)));
    pickFile();
    expect((await screen.findByRole("alert")).textContent).toContain("versão anterior");

    cleanup();
    renderSheet(() => Promise.reject(new PdfReaderUnavailableError(true, null)));
    pickFile();
    expect((await screen.findByRole("alert")).textContent).toContain("Conecte-se à internet");
  });

  it("linha já importada vem travada e desmarcada", async () => {
    const state = stateWith(importedBefore([LINES[0] ?? "", LINES[1] ?? ""]));
    renderSheet(() => Promise.resolve(itemsOf(LINES)), state);
    pickFile();

    const box = (await screen.findByLabelText("Importar IFOOD *RESTAURANTE")) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(box.disabled).toBe(true);
    expect(screen.getByText("Já importado")).toBeDefined();
  });

  it("parcela tem um selo só (3/10) no lugar de Nova, e a avulsa segue com Nova (#178)", async () => {
    renderSheet(() => Promise.resolve(itemsOf(LINES)));
    pickFile();
    const lista = await screen.findByRole("list", { name: "Lançamentos encontrados" });

    // Os dois selos juntos empurravam a categoria para uma terceira linha em 360px.
    const linhas = within(lista).getAllByRole("listitem");
    const parcela = linhas.find((li) => li.textContent?.includes("3/10"));
    const avulsa = linhas.find((li) => li.textContent?.includes("IFOOD"));
    if (parcela === undefined || avulsa === undefined) throw new Error("linhas não achadas");
    expect(within(parcela).queryByText("Nova")).toBeNull();
    // O leitor de tela ainda ouve que a parcela é nova.
    expect(parcela.textContent).toContain("Nova, parcela");
    expect(within(avulsa).getByText("Nova")).toBeDefined();
  });

  it("sugere confirmar a estimativa da mesma categoria e mês, e a linha não vira lançamento", async () => {
    const estimada: Transaction = {
      ...PAST,
      id: "T-EST",
      description: "Delivery do mês",
      occurredOn: "2026-09-10",
      recurrenceId: "SERIE",
      occurrenceKey: "SERIE:2026-09",
      estimated: true,
    };
    const { onImport } = renderSheet(
      () => Promise.resolve(itemsOf(LINES)),
      stateWith({ transactions: { [PAST.id]: PAST, [estimada.id]: estimada } }),
    );
    pickFile();

    const select = (await screen.findByLabelText(
      "Estimativa que IFOOD *RESTAURANTE confirma",
    )) as HTMLSelectElement;
    expect(select.value).toBe("T-EST");
    // Mesmo ano da linha: o selo diz só o mês, e o ano fica na opção do seletor.
    expect(screen.getByText("confirma Delivery do mês · Set")).toBeDefined();
    // Vinculada, a categoria é a da série: continua na linha, mas só como ícone e travada.
    const categoria = screen.getByLabelText("Categoria de IFOOD *RESTAURANTE") as HTMLSelectElement;
    expect(categoria.disabled).toBe(true);
    expect(categoria.parentElement?.className).toContain("w-7");

    fireEvent.click(screen.getByRole("button", { name: "Importar 2" }));

    await waitFor(() => expect(onImport).toHaveBeenCalled());
    const plan = onImport.mock.calls[0]?.[0];
    expect(plan.transactions).toHaveLength(0);
    expect(plan.confirmations).toEqual([
      expect.objectContaining({ transactionId: "T-EST", amountMinor: 4590 }),
    ]);
  });

  it("vinculada à mão a uma série de outra categoria, o ícone e o seletor mostram a da série (#178)", async () => {
    const CONTAS: Category = {
      ...ALIVE,
      id: "CONTAS",
      name: "Contas",
      icon: "lightning",
      color: "sky",
      kind: "expense",
    };
    // Série em Contas, e a linha do PDF adivinha Alimentação: sem vínculo automático (categorias
    // diferentes), a pessoa vincula pelo seletor.
    const luz: Transaction = {
      ...PAST,
      id: "T-LUZ",
      description: "Conta de luz",
      categoryId: "CONTAS",
      occurredOn: "2026-09-10",
      recurrenceId: "SERIE-LUZ",
      occurrenceKey: "SERIE-LUZ:2026-09",
      estimated: true,
    };
    renderSheet(
      () => Promise.resolve(itemsOf(LINES)),
      stateWith({
        categories: { [FOOD.id]: FOOD, [CONTAS.id]: CONTAS },
        transactions: { [PAST.id]: PAST, [luz.id]: luz },
      }),
    );
    pickFile();

    const vinculo = (await screen.findByLabelText(
      "Estimativa que IFOOD *RESTAURANTE confirma",
    )) as HTMLSelectElement;
    const categoria = screen.getByLabelText("Categoria de IFOOD *RESTAURANTE") as HTMLSelectElement;
    expect(categoria.value).toBe("ALIM");

    fireEvent.change(vinculo, { target: { value: "T-LUZ" } });

    const vinculada = screen.getByLabelText("Categoria de IFOOD *RESTAURANTE") as HTMLSelectElement;
    expect(vinculada.disabled).toBe(true);
    // O que a leitura adivinhou (Alimentação) deixa de aparecer: vale a categoria da série.
    expect(vinculada.value).toBe("CONTAS");
  });

  it("lugar do id com outro fato: 'Talvez já importado', desmarcada e marcável; marcada vai para v2", async () => {
    const entries = parseStatement(LINES, "card", "2026-10").entries;
    const ctx = { paymentMethodId: CARD.id, referenceMonth: "2026-10" };
    const [firstId] = identify(entries, ctx);
    const [seed] = importSeeds(entries, ctx);
    if (firstId === undefined || seed === undefined) throw new Error("sem id");
    // Uma ocorrência de série que caiu no mesmo lugar v1 da linha do iFood.
    const ocorrencia: Transaction = {
      ...PAST,
      id: firstId,
      recurrenceId: "SERIE",
      occurrenceKey: "SERIE:2026-09",
    };
    const { onImport } = renderSheet(
      () => Promise.resolve(itemsOf(LINES)),
      stateWith({ transactions: { [PAST.id]: PAST, [firstId]: ocorrencia } }),
    );
    pickFile();

    const box = (await screen.findByLabelText("Importar IFOOD *RESTAURANTE")) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(box.disabled).toBe(false);
    expect(screen.getByText("Talvez já importado")).toBeDefined();

    fireEvent.click(box);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));

    await waitFor(() => expect(onImport).toHaveBeenCalled());
    const plan = onImport.mock.calls[0]?.[0];
    const v2 = stableEntityIdV2(seed);
    expect(plan.transactions).toContainEqual(
      expect.objectContaining({ id: v2, draft: expect.objectContaining({ importKey: v2 }) }),
    );
  });

  it("linha que já confirmou uma estimativa conta como importada", async () => {
    const entries = parseStatement(LINES, "card", "2026-10").entries;
    const [firstId] = identify(entries, { paymentMethodId: CARD.id, referenceMonth: "2026-10" });
    const [first] = entries;
    if (first === undefined) throw new Error("sem linha");
    // A confirmação copia valor e data da linha: com a chave v1 (que colide), é o
    // que prova que foi esta linha.
    const conf = {
      ...PAST,
      id: "CONF",
      importKey: firstId,
      kind: first.kind,
      amountMinor: first.amountMinor,
      occurredOn: first.date,
    };
    const state = stateWith({ transactions: { [PAST.id]: PAST, CONF: conf } });
    renderSheet(() => Promise.resolve(itemsOf(LINES)), state);
    pickFile();

    const box = (await screen.findByLabelText("Importar IFOOD *RESTAURANTE")) as HTMLInputElement;
    expect(box.disabled).toBe(true);
  });

  describe("linha da revisão (#178)", () => {
    async function abrir() {
      const view = renderSheet(() => Promise.resolve(itemsOf(LINES)));
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      return view;
    }
    const linha = (nome: string) =>
      screen.getByLabelText(`Importar ${nome}`).closest("li") as HTMLElement;

    it("a descrição é texto em Inter de até duas linhas, e a data sai como '12 set'", async () => {
      await abrir();
      const item = linha("IFOOD *RESTAURANTE");
      const botao = within(item).getByRole("button", {
        name: "Editar descrição de IFOOD *RESTAURANTE",
      });
      const texto = botao.querySelector("span") as HTMLElement;
      expect(texto.textContent).toBe("IFOOD *RESTAURANTE");
      expect(texto.className).toContain("line-clamp-2");
      expect(item.innerHTML).not.toContain("font-mono");
      expect(within(item).getByText("12 set")).toBeDefined();
      expect(item.textContent).not.toMatch(/\d\d\/\d\d\/\d\d/);
    });

    it("tocar na descrição abre o campo, e sair dele guarda o texto novo", async () => {
      const { onImport } = await abrir();
      fireEvent.click(
        screen.getByRole("button", { name: "Editar descrição de IFOOD *RESTAURANTE" }),
      );
      const campo = screen.getByLabelText("Descrição") as HTMLInputElement;
      expect(campo.value).toBe("IFOOD *RESTAURANTE");
      fireEvent.input(campo, { target: { value: "Almoço de domingo" } });
      fireEvent.blur(campo);

      expect(screen.queryByLabelText("Descrição")).toBeNull();
      expect(screen.getByText("Almoço de domingo")).toBeDefined();
      onImport.mockResolvedValue({ transactions: 1, series: 0, confirmed: 0 });
      fireEvent.click(screen.getByRole("button", { name: /^Importar \d/ }));
      await screen.findByLabelText("Resumo da importação");
      expect(onImport.mock.calls[0]?.[0].transactions[0].draft.description).toBe(
        "Almoço de domingo",
      );
    });

    it("linha que já existe não oferece o lápis", async () => {
      const state = stateWith(importedBefore([LINES[0] ?? "", LINES[1] ?? ""]));
      renderSheet(() => Promise.resolve(itemsOf(LINES)), state);
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      const item = linha("IFOOD *RESTAURANTE");
      expect(within(item).queryByRole("button", { name: /Editar descrição/ })).toBeNull();
      expect(within(item).getByText("IFOOD *RESTAURANTE")).toBeDefined();
    });
  });

  it("resumo final conta importadas, já existentes e não interpretadas com o motivo", async () => {
    const lines = [...LINES, "99/99 LOJA QUEBRADA 10,00", "12/09 SEM VALOR AQUI"];
    const state = stateWith(importedBefore([LINES[0] ?? "", LINES[1] ?? ""]));
    const { onImport } = renderSheet(() => Promise.resolve(itemsOf(lines)), state);
    onImport.mockResolvedValue({ transactions: 1, series: 0, confirmed: 0 });
    pickFile();

    await screen.findByRole("list", { name: "Lançamentos encontrados" });
    fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));

    const summary = await screen.findByLabelText("Resumo da importação");
    // Quatro quadros em linhas do arquivo, cada um concordando com o seu número.
    expect(summary.textContent).toContain("importada1");
    expect(summary.textContent).toContain("já existia, pulada1");
    expect(summary.textContent).toContain("não interpretadas2");
    expect(summary.textContent).toContain("desmarcada1");
    // A conta fecha: 1 + 1 + 2 + 1 = as 3 linhas da revisão mais as 2 que não foram lidas.
    const numeros = Array.from(summary.querySelectorAll("dd")).map((dd) => Number(dd.textContent));
    expect(numeros.reduce((a, b) => a + b, 0)).toBe(5);
    const unread = screen.getByRole("list", { name: "Linhas não interpretadas" });
    expect(unread.textContent).toContain("99/99 LOJA QUEBRADA 10,00");
    expect(unread.textContent).toContain("Data inválida");
    expect(unread.textContent).toContain("12/09 SEM VALOR AQUI");
    expect(unread.textContent).toContain("Sem valor");
  });

  it("reimportar o mesmo arquivo mostra tudo como já existia", async () => {
    const state = stateWith(importedBefore(LINES));
    const { onImport } = renderSheet(() => Promise.resolve(itemsOf(LINES)), state);
    onImport.mockResolvedValue({ transactions: 0, series: 0, confirmed: 0 });
    pickFile();

    await screen.findByRole("list", { name: "Lançamentos encontrados" });
    fireEvent.click(screen.getByRole("button", { name: "Ver resumo" }));

    const summary = await screen.findByLabelText("Resumo da importação");
    expect(summary.textContent).toContain("importadas0");
    expect(summary.textContent).toContain("já existiam, puladas3");
    expect(summary.textContent).toContain("não interpretadas0");
    expect(summary.textContent).toContain("desmarcadas0");
    const plan = onImport.mock.calls[0]?.[0];
    expect(plan.transactions).toHaveLength(0);
    expect(plan.series).toHaveLength(0);
  });

  describe("filtros, Completar, Trocar e Classificar", () => {
    const UNREAD = ["99/99 LOJA QUEBRADA 10,00", "12/09 SEM VALOR AQUI"];
    const withUnread = [...LINES, ...UNREAD];
    const chip = (label: string, prefix = false) =>
      (prefix
        ? screen.getByRole("radio", { name: new RegExp(`^${label}`) })
        : screen.getByRole("radio", { name: label })) as HTMLInputElement;

    async function openReview(lines = withUnread, state = stateWith()) {
      const view = renderSheet(() => Promise.resolve(itemsOf(lines)), state);
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      return view;
    }

    it("chips contam todas, novas, já existiam e não entendi", async () => {
      await openReview(withUnread, stateWith(importedBefore([LINES[0] ?? "", LINES[1] ?? ""])));
      expect(chip("Todas 5")).toBeDefined();
      expect(chip("Novas 2")).toBeDefined();
      expect(chip("Já existiam 1")).toBeDefined();
      expect(chip("Não entendi 2")).toBeDefined();
    });

    it("filtrar só muda a exibição: a seleção e o botão de importar seguem iguais", async () => {
      await openReview();
      const before = screen.getByRole("button", { name: /^Importar/ }).textContent;
      fireEvent.click(chip("Não entendi 2"));
      expect(screen.queryByLabelText("Importar IFOOD *RESTAURANTE")).toBeNull();
      expect(screen.getAllByRole("button", { name: "Completar" })).toHaveLength(2);
      fireEvent.click(chip("Novas 3"));
      expect(screen.queryAllByRole("button", { name: "Completar" })).toHaveLength(0);
      expect(screen.getByRole("button", { name: /^Importar/ }).textContent).toBe(before);
      fireEvent.click(chip("Todas 5"));
      expect(screen.getByRole("button", { name: /^Importar/ }).textContent).toBe(before);
    });

    it("Completar inclui a linha com o id estável do esquema da importação", async () => {
      const { onImport } = await openReview();
      const before = screen.getByRole("button", { name: /^Importar/ }).textContent;
      fireEvent.click(chip("Não entendi 2"));
      fireEvent.click(screen.getAllByRole("button", { name: "Completar" })[1] as HTMLElement);

      fireEvent.input(screen.getByLabelText("Valor"), { target: { value: "1000" } });
      fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
      expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe("SEM VALOR AQUI");
      fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
      fireEvent.click(screen.getByRole("button", { name: "Incluir na importação" }));

      // Volta à revisão com a linha nova marcada e a "Não entendi" a menos.
      expect(chip("Não entendi 1")).toBeDefined();
      fireEvent.click(chip("Todas 5"));
      expect(screen.getByRole("button", { name: /^Importar/ }).textContent).not.toBe(before);
      expect((screen.getByLabelText("Importar SEM VALOR AQUI") as HTMLInputElement).checked).toBe(
        true,
      );

      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      const plan = onImport.mock.calls[0]?.[0];
      const entry = {
        date: "2026-09-12",
        description: "SEM VALOR AQUI",
        rawDescription: "SEM VALOR AQUI",
        amountMinor: 1000,
        kind: "expense" as const,
        installment: null,
        selected: true,
        note: null,
      };
      const [expected] = identify([entry], { paymentMethodId: CARD.id, referenceMonth: "2026-10" });
      expect(plan.transactions.map((t: { id: string }) => t.id)).toContain(expected);
    });

    it("Ler como extrato refaz as linhas com o outro tipo", async () => {
      await openReview([
        "Extrato conta corrente",
        "Agência 0341",
        "23/11 PIX ENVIADO M SOUZA 120,00 -",
      ]);
      expect(screen.getByText(/Parece um extrato da conta/)).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Ler como extrato" }));
      expect(screen.queryByRole("button", { name: "Ler como extrato" })).toBeNull();
      expect(screen.getByText("extrato da conta")).toBeDefined();
      expect(screen.getByLabelText("Importar PIX ENVIADO M SOUZA")).toBeDefined();
    });

    it("resumo traz o cartão do arquivo, e já concluído não oferece Trocar", async () => {
      const { onImport } = await openReview(LINES);
      onImport.mockResolvedValue({ transactions: 3, series: 1, confirmed: 0 });
      // Antes de gravar, o cartão do arquivo ainda não existe no resumo: na revisão o Voltar basta.
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      expect(screen.getByText(/1 página · lido neste aparelho/)).toBeDefined();
      expect(screen.queryByRole("button", { name: "Trocar" })).toBeNull();
    });

    it("os quatro quadros somam as linhas da revisão, com parcela, desmarcada e já existente", async () => {
      const unread = "99/99 LOJA QUEBRADA 10,00";
      const lines = [...LINES, unread];
      const state = stateWith(importedBefore([LINES[0] ?? "", LINES[1] ?? ""]));
      const { onImport } = await openReview(lines, state);
      // A parcela vira série e várias transações; a contagem do resumo é por linha.
      onImport.mockResolvedValue({ transactions: 4, series: 1, confirmed: 0 });
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      const summary = await screen.findByLabelText("Resumo da importação");
      const numeros = Array.from(summary.querySelectorAll("dd")).map((dd) =>
        Number(dd.textContent),
      );
      // importada (parcela) · já existia (IFOOD) · não interpretada · desmarcada (pagamento)
      expect(numeros).toEqual([1, 1, 1, 1]);
      expect(numeros.reduce((a, b) => a + b, 0)).toBe(4);
    });

    it("parcelamento sem categoria é dito à parte, porque o Classificar só alcança transações", async () => {
      const onClassify = vi.fn();
      const onImport = vi.fn().mockResolvedValue({ transactions: 2, series: 1, confirmed: 0 });
      render(
        <ImportSheet
          state={stateWith()}
          today="2026-10-01"
          readPdf={() =>
            Promise.resolve(
              itemsOf([
                "Vencimento 10/10/2026",
                "20/09 LOJA SEM HISTORICO 10,00",
                "15/07 PARCELA SEM HISTORICO 03/10 150,00",
              ]),
            )
          }
          onImport={onImport}
          onClassify={onClassify}
          onClose={vi.fn()}
        />,
      );
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      expect(screen.getByText(/1 lançamento ficou sem categoria/)).toBeDefined();
      expect(screen.getByText(/1 parcelamento também está sem categoria/)).toBeDefined();
    });

    async function completeLine(index: number, value: string) {
      fireEvent.click(chip("Não entendi", true));
      fireEvent.click(screen.getAllByRole("button", { name: "Completar" })[index] as HTMLElement);
      fireEvent.input(screen.getByLabelText("Valor"), { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
      fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
      fireEvent.click(screen.getByRole("button", { name: "Incluir na importação" }));
    }

    it("completada de um arquivo não vaza para o próximo", async () => {
      const files = [[...LINES, "12/09 SEM VALOR AQUI"], LINES];
      let call = 0;
      renderSheet(() => Promise.resolve(itemsOf(files[call++] ?? LINES)));
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      await completeLine(0, "1000");
      expect(screen.getByLabelText("Importar SEM VALOR AQUI")).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      expect(screen.queryByLabelText("Importar SEM VALOR AQUI")).toBeNull();
    });

    it("duas linhas de texto igual se completam uma de cada vez", async () => {
      await openReview([...LINES, "12/09 IGUAL AQUI", "12/09 IGUAL AQUI"]);
      expect(screen.getAllByRole("button", { name: "Completar" })).toHaveLength(2);
      await completeLine(0, "1000");
      expect(screen.getAllByRole("button", { name: "Completar" })).toHaveLength(1);
      await completeLine(0, "2000");
      expect(screen.queryAllByRole("button", { name: "Completar" })).toHaveLength(0);
    });

    it("reimportar com a linha completada a mostra como já existe", async () => {
      const lines = [...LINES, "12/09 SEM VALOR AQUI"];
      const { onImport } = await openReview(lines);
      await completeLine(0, "1000");
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      const plan = onImport.mock.calls[0]?.[0];
      const saved: Record<string, Transaction> = {};
      for (const { id, draft } of plan.transactions) {
        saved[id] = { ...ALIVE, ...draft, id, userId: null };
      }
      cleanup();
      renderSheet(
        () => Promise.resolve(itemsOf(lines)),
        stateWith({ transactions: { [PAST.id]: PAST, ...saved } }),
      );
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      // A linha volta como "Não entendi"; completada igual, o id é o mesmo e ela já existe.
      await completeLine(0, "1000");
      expect(chip("Já existiam 2")).toBeDefined();
      expect((screen.getByLabelText("Importar SEM VALOR AQUI") as HTMLInputElement).disabled).toBe(
        true,
      );
    });

    it("Revisar linhas leva de volta à revisão, filtrada em Não entendi", async () => {
      await openReview();
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      fireEvent.click(screen.getByRole("button", { name: "Revisar linhas" }));
      expect(chip("Não entendi 2").checked).toBe(true);
    });

    it("Classificar entrega só os importados sem categoria", async () => {
      const onClassify = vi.fn();
      const onImport = vi.fn().mockResolvedValue({ transactions: 1, series: 0, confirmed: 0 });
      render(
        <ImportSheet
          state={stateWith()}
          today="2026-10-01"
          readPdf={() =>
            Promise.resolve(itemsOf(["Vencimento 10/10/2026", "20/09 LOJA SEM HISTORICO 10,00"]))
          }
          onImport={onImport}
          onClassify={onClassify}
          onClose={vi.fn()}
        />,
      );
      pickFile();
      await screen.findByRole("list", { name: "Lançamentos encontrados" });
      fireEvent.click(screen.getByRole("button", { name: /^Importar/ }));
      await screen.findByLabelText("Resumo da importação");
      expect(screen.getByText(/1 lançamento ficou sem categoria/)).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Classificar" }));
      const plan = onImport.mock.calls[0]?.[0];
      expect(onClassify).toHaveBeenCalledWith([plan.transactions[0].id]);
    });
  });

  it("PDF sem texto avisa que parece escaneado", async () => {
    renderSheet(() => Promise.resolve([]));
    pickFile();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/escaneado/));
  });
});
