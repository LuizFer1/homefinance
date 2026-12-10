import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALIVE } from "../../domain/model/row.fake";
import type { User } from "../../domain/model/user";
import { adjustment, movement, reserve, stateOf, tx } from "../../domain/reserves/fixtures.fake";
import { hideValues } from "../privacy/privacy";
import { HomePage } from "./home-page";

afterEach(cleanup);

function renderHome(
  parts: Parameters<typeof stateOf>[0],
  extra: { onAdjustBalance?: () => void; profile?: User | null } = {},
) {
  const state = stateOf(parts);
  const items = Object.values(state.transactions);
  render(
    <HomePage
      items={items}
      state={state}
      profile={extra.profile ?? null}
      today="2026-09-20"
      hour={10}
      onCompose={vi.fn()}
      onImport={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={vi.fn()}
      onOpenProfile={vi.fn()}
      onAdjustBalance={extra.onAdjustBalance}
    />,
  );
}

/** O Intl separa "R$" e o valor com espaço não separável. */
const text = (id: string) => screen.getByTestId(id).textContent?.replace(/ /g, " ");

const salary = tx("salario", "income", 600_000, "2026-09-05");
const goal = reserve("viagem");

describe("HomePage · saudação (INI-7)", () => {
  const luiz: User = {
    ...ALIVE,
    id: "01J9F3K2M7QX8YB4TVWZ0DCEHU",
    name: "Luiz Fernando",
    color: "teal",
    avatar: null,
  };

  it("o periodo e o nome ficam em linhas proprias, e o texto lido segue inteiro", () => {
    renderHome({}, { profile: luiz });

    const titulo = screen.getByTestId("greeting");
    const [periodo, nome] = Array.from(titulo.children);
    expect(periodo?.textContent).toBe("Bom dia, ");
    expect(periodo?.className).toContain("block");
    expect(nome?.textContent).toBe("Luiz Fernando");
    expect(nome?.className).toContain("line-clamp-2");
    expect(titulo.textContent).toBe("Bom dia, Luiz Fernando");
  });

  it("sem perfil so o periodo, sem virgula solta", () => {
    renderHome({});

    expect(screen.getByTestId("greeting").textContent).toBe("Bom dia");
  });
});

describe("HomePage com reservas", () => {
  it("desconta o separado do saldo total e mostra a linha do mes", () => {
    renderHome({
      transactions: [salary],
      reserves: [goal],
      movements: [movement("m1", "viagem", 110_000, "2026-09-10")],
    });
    expect(screen.getByTestId("total-balance").textContent).toContain("4.900");
    expect(text("month-saved")).toContain("Guardado nas reservas: R$ 1.100,00");
  });

  it("mostra o que voltou quando o liquido do mes e retirada", () => {
    renderHome({
      transactions: [salary],
      reserves: [goal],
      movements: [
        movement("m1", "viagem", 100_000, "2026-08-10"),
        movement("m2", "viagem", -38_000, "2026-09-12"),
      ],
    });
    expect(text("month-saved")).toContain("Voltou das reservas: R$ 380,00");
  });

  it("separado com centavos mostra os centavos", () => {
    renderHome({
      transactions: [salary],
      reserves: [goal],
      movements: [movement("m1", "viagem", 33_333, "2026-09-10")],
    });
    expect(text("month-saved")).toContain("Guardado nas reservas: R$ 333,33");
  });

  it("nao mostra a linha quando nada foi separado no mes", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByTestId("month-saved")).toBeNull();
  });

  it("mostra o card do mes mesmo sem transacoes se houve movimento de reserva", () => {
    renderHome({
      reserves: [goal],
      movements: [movement("m1", "viagem", 50_000, "2026-09-10")],
    });
    expect(text("month-saved")).toContain("Guardado nas reservas: R$ 500,00");
  });
});

describe("HomePage · card do mês (INI-6)", () => {
  const expense = tx("mercado", "expense", 522_695, "2026-09-08");

  it("cada número diz o que e: entrou e saiu, sob o valor", () => {
    renderHome({ transactions: [tx("salario", "income", 815_000, "2026-09-05"), expense] });

    const entrou = screen.getByTestId("month-income");
    const saiu = screen.getByTestId("month-expense");
    expect(entrou.textContent).toMatch(/^\+8\.150,00$/);
    expect(saiu.textContent).toMatch(/^−5\.226,95$/);
    expect(entrou.nextElementSibling?.textContent).toBe("entrou");
    expect(saiu.nextElementSibling?.textContent).toBe("saiu");
  });

  it("com Ocultar valores os dois números têm a mesma máscara, sem sinal", () => {
    hideValues.value = true;
    try {
      renderHome({ transactions: [tx("salario", "income", 815_000, "2026-09-05"), expense] });

      expect(screen.getByTestId("month-income").textContent).toBe("••••");
      expect(screen.getByTestId("month-expense").textContent).toBe("••••");
    } finally {
      hideValues.value = false;
    }
  });

  it("o guardado usa o mesmo texto e formato do Resumo, mascarado se oculto", () => {
    hideValues.value = true;
    try {
      renderHome({
        transactions: [salary],
        reserves: [goal],
        movements: [movement("m1", "viagem", 170_000, "2026-09-10")],
      });
      expect(text("month-saved")).toBe("Guardado nas reservas: R$ ••••");
    } finally {
      hideValues.value = false;
    }
  });
});

describe("HomePage · comparação com o mês anterior", () => {
  const lunch = (id: string, minor: number, date: string) => tx(id, "expense", minor, date);

  it("diz quanto a despesa está abaixo do mês anterior, no mesmo dia", () => {
    renderHome({
      transactions: [lunch("a", 10_000, "2026-08-10"), lunch("b", 8_000, "2026-09-10")],
    });
    expect(text("month-comparison")).toBe("Despesas 20% abaixo de agosto, no mesmo dia");
  });

  it("diz acima quando gastou mais", () => {
    renderHome({
      transactions: [lunch("a", 10_000, "2026-08-10"), lunch("b", 15_000, "2026-09-10")],
    });
    expect(text("month-comparison")).toBe("Despesas 50% acima de agosto, no mesmo dia");
  });

  it("some no primeiro mês, sem histórico", () => {
    renderHome({ transactions: [lunch("b", 15_000, "2026-09-10")] });
    expect(screen.queryByTestId("month-comparison")).toBeNull();
  });

  it("a porcentagem continua visível com os valores ocultos", () => {
    hideValues.value = true;
    renderHome({
      transactions: [lunch("a", 10_000, "2026-08-10"), lunch("b", 8_000, "2026-09-10")],
    });
    expect(text("month-comparison")).toContain("20%");
    hideValues.value = false;
  });

  it("o cabeçalho traz o botão de tema", () => {
    renderHome({ transactions: [salary] });
    expect(screen.getByRole("button", { name: /Mudar para o tema/ })).toBeDefined();
  });
});

describe("HomePage com ajuste de saldo", () => {
  it("o ajuste entra no saldo total e fica fora da renda e da despesa do mês", () => {
    renderHome({
      transactions: [salary, tx("mercado", "expense", 100_000, "2026-09-08")],
      adjustments: [adjustment("a1", 250_000, "2026-09-12")],
    });
    expect(screen.getByTestId("total-balance").textContent).toContain("7.500");
    const resumo = screen.getByRole("region", { name: /Resumo de/ }).textContent;
    expect(resumo).toContain("6.000");
    expect(resumo).toContain("1.000");
    cleanup();

    renderHome({ transactions: [salary, tx("mercado", "expense", 100_000, "2026-09-08")] });
    expect(screen.getByTestId("total-balance").textContent).toContain("5.000");
    expect(screen.getByRole("region", { name: /Resumo de/ }).textContent).toBe(resumo);
  });

  it("a ação Ajustar saldo só aparece com o gancho e o aciona", () => {
    renderHome({ transactions: [salary] });
    expect(screen.queryByRole("button", { name: "Ajustar saldo" })).toBeNull();
    cleanup();

    const onAdjustBalance = vi.fn();
    renderHome({ transactions: [salary] }, { onAdjustBalance });
    fireEvent.click(screen.getByRole("button", { name: "Ajustar saldo" }));
    expect(onAdjustBalance).toHaveBeenCalledTimes(1);
  });
});

describe("HomePage: A confirmar", () => {
  const luz = tx("luz", "expense", 20_000, "2026-12-10", null, {
    description: "Conta de luz",
    estimated: true,
  });

  it("o link Confirmar tem alvo de 44 px e o mês vem como 'Dez 2026'", () => {
    renderHome({ transactions: [luz] });

    const link = screen.getByRole("button", { name: "Confirmar Conta de luz" });
    // 31 px de altura não eram alvo de toque; `min-h-11` são os 44 px.
    expect(link.className).toContain("min-h-11");
    const bloco = screen.getByRole("region", { name: "A confirmar" });
    expect(bloco.textContent).toContain("Dez 2026");
    expect(bloco.textContent).not.toContain("dez/2026");
  });
});
