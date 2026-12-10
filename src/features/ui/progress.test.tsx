import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Progress } from "./progress";

afterEach(cleanup);

const STEPS = ["Dados", "Categoria", "Pagamento"] as const;

describe("Progress", () => {
  it("marca a etapa atual para leitores de tela", () => {
    render(<Progress steps={STEPS} current={1} maxReachable={2} onGo={vi.fn()} />);

    // `getAttribute` e nao `ariaCurrent`: o happy-dom nem sempre reflete a
    // propriedade, mas o atributo e o que o leitor de tela le.
    expect(screen.getByRole("button", { name: /Categoria/ }).getAttribute("aria-current")).toBe(
      "step",
    );
  });

  it("permite voltar para etapa ja alcancada", () => {
    const onGo = vi.fn();
    render(<Progress steps={STEPS} current={2} maxReachable={2} onGo={onGo} />);

    fireEvent.click(screen.getByRole("button", { name: /Dados/ }));

    expect(onGo).toHaveBeenCalledWith(0);
  });

  it("bloqueia etapa ainda nao alcancavel", () => {
    // Enquanto os dados da compra nao sao validos, pular para pagamento
    // produziria um lancamento sem descricao nem valor.
    const onGo = vi.fn();
    render(<Progress steps={STEPS} current={0} maxReachable={0} onGo={onGo} />);

    const pagamento = screen.getByRole("button", { name: /Pagamento/ });
    expect(pagamento).toHaveProperty("disabled", true);

    fireEvent.click(pagamento);
    expect(onGo).not.toHaveBeenCalled();
  });

  it("mostra só X de N colado aos segmentos", () => {
    render(<Progress steps={STEPS} current={0} maxReachable={2} onGo={vi.fn()} />);

    expect(screen.getByText("1 de 3")).toBeDefined();
    expect(screen.queryByText(/Próximo/)).toBeNull();
  });

  it("no modo contagem mostra só X de N", () => {
    render(<Progress steps={STEPS} current={1} maxReachable={2} onGo={vi.fn()} variant="count" />);

    expect(screen.getByText("2 de 3")).toBeDefined();
    expect(screen.queryByText(/Próximo/)).toBeNull();
  });

  it("o contador não encolhe nem quebra, e o aside não corta as setas", () => {
    render(
      <Progress
        steps={STEPS}
        current={0}
        maxReachable={2}
        onGo={vi.fn()}
        aside={<button type="button">Próxima etapa</button>}
      />,
    );

    const contador = screen.getByText("1 de 3");
    expect(contador.className).toContain("shrink-0");
    expect(contador.className).toContain("whitespace-nowrap");

    // O que mora no aside (as setas) nunca fica sob `truncate`: cortava o botão, não o texto.
    const aside = screen.getByRole("button", { name: "Próxima etapa" }).parentElement;
    expect(aside?.className).toContain("shrink-0");
    expect(aside?.className).not.toContain("truncate");
  });
});
