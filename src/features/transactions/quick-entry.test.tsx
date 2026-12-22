import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { budgetIdFor } from "../../domain/budgets/budget-id";
import { card } from "../../domain/cards/fixtures.fake";
import type { AppState } from "../../domain/model/app-state";
import { category } from "../../domain/model/books.fake";
import { ALIVE } from "../../domain/model/row.fake";
import { stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { hideValues } from "../privacy/privacy";
import { tapAmount } from "./amount-keys.fake";
import { QuickEntry, type QuickEntryProps } from "./quick-entry";

afterEach(() => {
  cleanup();
  hideValues.value = false;
});

const mercado = category("M", { name: "Mercado" });
const pets = category("P", { name: "Pets" });
const salario = category("S", { name: "Salário", kind: "income" });
const nu = card("NU", { name: "Nubank" });

const STATE: AppState = {
  ...stateOf({
    transactions: [
      tx("1", "expense", 100_000, "2026-12-10", "M", {
        description: "Feira",
        paymentMethodId: "NU",
        userId: "EU",
      }),
    ],
  }),
  categories: { M: mercado, P: pets, S: salario },
  paymentMethods: { NU: nu },
  budgets: { B: { ...ALIVE, id: budgetIdFor("M"), categoryId: "M", limitMinor: 141_500 } },
};

function open(extra: Partial<QuickEntryProps> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onAdvanced = vi.fn();
  render(
    <QuickEntry
      state={STATE}
      today="2026-12-21"
      userId="EU"
      initialKind="expense"
      categories={[mercado, pets, salario]}
      paymentMethods={[nu]}
      onSubmit={onSubmit}
      onAdvanced={onAdvanced}
      onCreateCategory={vi.fn()}
      onCreateCard={vi.fn()}
      onClose={vi.fn()}
      {...extra}
    />,
  );
  return { onSubmit, onAdvanced };
}

const chip = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole("button", { name: /^(Salvar|Lançar)/ }));
const direction = () => screen.queryByTestId("spend-direction")?.textContent?.replace(/\s/g, " ");
const type = (value: string) =>
  fireEvent.input(screen.getByLabelText("Descrição"), { target: { value } });

describe("QuickEntry", () => {
  it("valor, categoria e salvar gravam com a última forma e o nome da categoria", async () => {
    const { onSubmit } = open();
    tapAmount("85,00");
    fireEvent.click(chip("Mercado"));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      kind: "expense",
      description: "Mercado",
      amountMinor: 8_500,
      categoryId: "M",
      paymentMethodId: "NU",
      occurredOn: "2026-12-21",
    });
    expect(onSubmit.mock.calls[0]?.[1]).toBeNull();
  });

  it("a frase de direção soma o valor digitado e muda de tom ao passar", () => {
    open();
    fireEvent.click(chip("Mercado"));
    expect(direction()).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar teclado" }));
    tapAmount("85,00");
    expect(direction()).toBe("Mercado: restam R$ 330,00 do limite de dezembro.");
    tapAmount("500,00");
    expect(direction()).toBe("Mercado: passa R$ 85,00 do limite de dezembro.");
    fireEvent.click(chip("Pets"));
    expect(direction()).toBe("Pets em dezembro: R$ 500,00 com esta compra.");
  });

  it("a categoria recolhe o teclado: segue montado, mas inerte e fora da leitura", () => {
    open();
    const keypad = screen.getByTestId("keypad");
    expect(keypad.hasAttribute("inert")).toBe(false);
    fireEvent.click(chip("Mercado"));
    expect(screen.getByTestId("keypad")).toBe(keypad);
    expect(keypad.hasAttribute("inert")).toBe(true);
    expect(screen.queryByRole("button", { name: "Apagar" })).toBeNull();
    // O teclado físico não depende das teclas da tela.
    fireEvent.keyDown(screen.getByRole("button", { name: "Mostrar teclado" }), { key: "7" });
    expect(screen.getByRole("group", { name: "Valor" }).textContent).toContain("0,07");
    fireEvent.click(screen.getByRole("button", { name: "Mostrar teclado" }));
    expect(keypad.hasAttribute("inert")).toBe(false);
    expect(screen.getByRole("button", { name: "Apagar" })).toBeDefined();
  });

  it("digitar troca a frase no mesmo nó; só outra categoria a faz entrar de novo", () => {
    open();
    fireEvent.click(chip("Mercado"));
    const entry = document.querySelector(".hf-direction");
    fireEvent.click(screen.getByRole("button", { name: "Mostrar teclado" }));
    tapAmount("500,00");
    expect(document.querySelector(".hf-direction")).toBe(entry);
    fireEvent.click(chip("Pets"));
    expect(document.querySelector(".hf-direction")).not.toBe(entry);
  });

  it("não mostra a frase com valores ocultos nem em receita", () => {
    hideValues.value = true;
    open();
    tapAmount("85,00");
    fireEvent.click(chip("Mercado"));
    expect(direction()).toBeUndefined();
    hideValues.value = false;
    fireEvent.click(chip("Receita"));
    expect(direction()).toBeUndefined();
  });

  it("escolher a última das mais usadas não muda a ordem das fichas", () => {
    const c = (id: string) => category(id, { name: `Cat ${id}` });
    const cats = [c("A"), c("B"), c("C"), c("D")];
    const rows = cats.flatMap((item, at) =>
      Array.from({ length: 4 - at }, (_, n) =>
        tx(`${item.id}${n}`, "expense", 1_000, "2026-12-10", item.id),
      ),
    );
    open({
      state: {
        ...stateOf({ transactions: rows }),
        categories: Object.fromEntries(cats.map((item) => [item.id, item])),
      },
      categories: cats,
    });
    const order = () =>
      screen
        .getAllByRole("radio")
        .map((radio) => (radio as HTMLInputElement).value)
        .filter((value) => value !== "expense" && value !== "income");
    const before = order();
    expect(before.slice(0, 4)).toEqual(["A", "B", "C", "D"]);
    fireEvent.click(chip("Cat D"));
    expect(order()).toEqual(before);
  });

  it("marca só a descrição já usada inteira; a primeira palavra só vai para a frente", () => {
    open();
    type("Feira");
    expect(chip("Mercado").checked).toBe(true);
    type("Feira livre");
    expect(chip("Mercado").checked).toBe(false);
    expect(
      screen.getAllByRole("radio").map((radio) => (radio as HTMLInputElement).value),
    ).toContain("M");
  });

  it("o primário nunca desabilita: o erro leva o foco ao campo e o segundo toque não reenvia", async () => {
    let finish: () => void = () => undefined;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    open({ onSubmit });
    const button = screen.getByRole("button", { name: /^Salvar/ }) as HTMLButtonElement;
    save();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mostrar teclado" }));
    tapAmount("10,00");
    save();
    expect(document.activeElement).toBe(chip("Mercado"));
    fireEvent.click(chip("Mercado"));
    save();
    save();
    expect(button.disabled).toBe(false);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    finish();
  });

  it("sem valor, e sem categoria nem descrição, diz o que falta e não grava", () => {
    const { onSubmit } = open();
    save();
    expect(screen.getByRole("alert").textContent).toContain("valor maior que zero");
    tapAmount("10,00");
    save();
    expect(screen.getByRole("alert").textContent).toContain("Escolha a categoria");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("parcelar manda a regra e a frase conta só a primeira parcela", async () => {
    const { onSubmit } = open();
    tapAmount("300,00");
    fireEvent.click(chip("Pets"));
    fireEvent.click(screen.getByRole("button", { name: /^Parcelas/ }));
    fireEvent.click(screen.getByRole("button", { name: "Mais parcelas" }));
    fireEvent.click(screen.getByRole("button", { name: "Mais parcelas" }));
    expect(direction()).toBe("Pets em dezembro: R$ 100,00 com esta compra.");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[1]).toMatchObject({ installments: 3, endOn: "2027-02-21" });
  });

  it("todo mês usa o dia da data; outra frequência leva o rascunho", async () => {
    const { onSubmit, onAdvanced } = open();
    tapAmount("50,00");
    fireEvent.click(chip("Pets"));
    fireEvent.click(screen.getByRole("button", { name: /^Repetir/ }));
    fireEvent.click(chip("Todo mês"));
    fireEvent.click(screen.getByRole("button", { name: "Outra frequência" }));
    expect(onAdvanced).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 5_000 }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[1]).toEqual({
      frequency: "monthly",
      scheduleType: "dayOfMonth",
      scheduleN: 21,
      endOn: null,
      variable: false,
    });
  });

  it("Repetir todo mês mostra as próximas 3 datas com o valor", () => {
    // O happy-dom não tem o método: define só neste teste, e o `onTestFinished` o tira.
    const scroll = vi.fn();
    const before = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    HTMLElement.prototype.scrollIntoView = scroll;
    onTestFinished(() => {
      if (before === undefined) Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      else Object.defineProperty(HTMLElement.prototype, "scrollIntoView", before);
    });
    open();
    tapAmount("50,00");
    fireEvent.click(screen.getByRole("button", { name: /^Repetir/ }));
    expect(screen.queryByTestId("repeat-preview")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Todo mês" }));
    const items = screen.getByTestId("repeat-preview").querySelectorAll("li");
    expect(items).toHaveLength(3);
    // A prévia cresce atrás do rodapé fixo: ligar "Todo mês" rola até ela.
    expect(scroll.mock.contexts).toContain(screen.getByTestId("repeat-preview"));
    expect(items[0]?.textContent).toMatch(/21\/01.*50,00|21 jan.*50,00/);
  });

  it("trocar para receita solta categoria e forma da despesa", () => {
    open();
    fireEvent.click(chip("Mercado"));
    fireEvent.click(chip("Receita"));
    expect(screen.queryByRole("radio", { name: "Mercado" })).toBeNull();
    expect(screen.getByRole("button", { name: /^Recebido em/ }).textContent).toContain(
      "Não informado",
    );
  });

  it("falha ao gravar mantém a tela com o motivo", async () => {
    open({ onSubmit: vi.fn().mockRejectedValue(new Error("disco cheio")) });
    tapAmount("10,00");
    fireEvent.click(chip("Pets"));
    save();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Não foi salvo"));
    // O texto cru da exceção não chega à tela.
    expect(screen.getByRole("alert").textContent).not.toContain("disco cheio");
  });
});
