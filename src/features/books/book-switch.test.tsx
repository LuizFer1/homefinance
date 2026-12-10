import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stateOf } from "../../domain/reserves/fixtures.fake";
import { HomePage } from "../home/home-page";
import { BookSwitchButton } from "./book-switch";

afterEach(cleanup);

const PROFILE = {
  id: "01J9F3K2M7QX8YB4TVWZ0DCEHU",
  name: "Luiz",
  color: "teal",
  avatar: null,
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "1759276800000-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
  deletedAt: null,
  dirty: 0,
} as const;

function renderHome(
  props: Partial<Parameters<typeof HomePage>[0]> & { profile?: typeof PROFILE | null },
) {
  const state = stateOf({});
  return render(
    <HomePage
      items={[]}
      state={state}
      profile={PROFILE}
      today="2026-09-20"
      hour={10}
      onCompose={vi.fn()}
      onImport={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={vi.fn()}
      onOpenProfile={vi.fn()}
      {...props}
    />,
  );
}

describe("BookSwitchButton", () => {
  it("na conta pessoal mostra a casa e abre o sheet de contas", () => {
    const onSwitch = vi.fn();
    render(<BookSwitchButton book="personal" onSwitch={onSwitch} />);

    const button = screen.getByRole("button", { name: /trocar de conta/i });
    expect(within(button).getByTestId("icon-house")).toBeDefined();
    fireEvent.click(button);
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it("na conta comercial mostra a loja e abre o sheet de contas", () => {
    const onSwitch = vi.fn();
    render(<BookSwitchButton book="business" onSwitch={onSwitch} />);

    const button = screen.getByRole("button", { name: /trocar de conta/i });
    expect(within(button).getByTestId("icon-storefront")).toBeDefined();
    fireEvent.click(button);
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });

  it("diz a conta atual no chip e estende o alvo de toque além dos 36px", () => {
    render(<BookSwitchButton book="business" businessName="Padaria" onSwitch={vi.fn()} />);
    const button = screen.getByRole("button");
    expect(button.textContent).toContain("Padaria");
    expect(button.textContent).toContain("Comercial");
    expect(button.className).toContain("before:-inset-y-1");
  });
});

describe("chip de conta com nome longo", () => {
  it("só o nome corta; o Comercial fica sempre inteiro", () => {
    const nome = "Padaria e Confeitaria Pão Quente de Todas as Manhãs Ltda";
    render(<BookSwitchButton book="business" businessName={nome} onSwitch={vi.fn()} />);

    const button = screen.getByRole("button");
    const comercial = within(button).getByText("· Comercial");
    expect(comercial.className).toContain("shrink-0");
    const cortavel = within(button).getByText(nome);
    expect(cortavel.className).toContain("truncate");
    expect(cortavel.className).not.toContain("shrink-0");
  });
});

describe("cabeçalho da Home", () => {
  it("o chip fica numa segunda linha, sob a saudação e o olho, com o título em até duas linhas", () => {
    const { container } = renderHome({ onSwitchBook: vi.fn() });
    const header = container.querySelector("header") as HTMLElement;
    const chip = screen.getByRole("button", { name: /trocar de conta/i });

    expect(header.className).toContain("grid-cols-[auto_minmax(0,1fr)_auto]");
    expect(chip.parentElement?.className).toContain("row-start-2");
    expect(chip.parentElement?.className).toContain("col-span-2");
    // "Bom dia," numa linha e o nome em até duas: o nome longo quebra antes de cortar (INI-7).
    expect(header.querySelector("h1 .line-clamp-2")?.textContent).toBe(PROFILE.name);
  });

  it("sem perfil a grade perde a trilha do avatar e o chip começa na primeira coluna", () => {
    const { container } = renderHome({ profile: null, onSwitchBook: vi.fn() });
    const header = container.querySelector("header") as HTMLElement;
    const chip = screen.getByRole("button", { name: /trocar de conta/i });

    expect(header.className).toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(chip.parentElement?.className).toContain("col-start-1");
  });

  it("o avatar vem antes do chip e o tema e o olho fecham a linha, nas duas contas", () => {
    const place = (book: "personal" | "business") => {
      const { container, unmount } = renderHome({
        book,
        businessName: "Padaria",
        onSwitchBook: vi.fn(),
      });
      const header = container.querySelector("header");
      const buttons = [...(header?.querySelectorAll("button") ?? [])].map((b) =>
        // O rótulo do tema depende do tema em vigor; aqui só importa a posição.
        b.getAttribute("aria-label")?.startsWith("Mudar para o tema")
          ? "Tema"
          : b.getAttribute("aria-label"),
      );
      unmount();
      return buttons;
    };

    expect(place("personal")).toEqual([
      "Editar perfil",
      "Casa · Pessoal, trocar de conta",
      "Ocultar valores",
      "Tema",
    ]);
    expect(place("business")).toEqual([
      "Editar perfil",
      "Padaria · Comercial, trocar de conta",
      "Ocultar valores",
      "Tema",
    ]);
  });

  it("sem perfil o botão de troca continua lá", () => {
    renderHome({ profile: null, onSwitchBook: vi.fn() });
    expect(screen.getByRole("button", { name: /trocar de conta/i })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Editar perfil" })).toBeNull();
  });

  it("sem onSwitchBook o botão não aparece", () => {
    renderHome({});
    expect(screen.queryByRole("button", { name: /trocar de conta/ })).toBeNull();
  });

  it("tocar no botão chama onSwitchBook", () => {
    const onSwitchBook = vi.fn();
    renderHome({ onSwitchBook });
    fireEvent.click(screen.getByRole("button", { name: /trocar de conta/i }));
    expect(onSwitchBook).toHaveBeenCalledTimes(1);
  });

  it("na comercial o título é o nome do negócio; na pessoal, a saudação", () => {
    const { unmount } = renderHome({ book: "business", businessName: "Padaria do Zé" });
    expect(screen.getByTestId("business-title").textContent).toBe("Padaria do Zé");
    expect(screen.queryByText(/Bom dia/)).toBeNull();
    unmount();

    renderHome({ book: "personal", businessName: "Padaria do Zé" });
    expect(screen.queryByTestId("business-title")).toBeNull();
    expect(screen.getByText(/Bom dia/)).toBeDefined();
  });

  it("comercial sem nome ainda mostra a saudação em vez de um título vazio", () => {
    renderHome({ book: "business", businessName: null });
    expect(screen.getByText(/Bom dia/)).toBeDefined();
  });
});
