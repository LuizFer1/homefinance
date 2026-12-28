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
      onCompose={vi.fn()}
      onImport={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={vi.fn()}
      onOpenSettings={vi.fn()}
      onOpenStatement={vi.fn()}
      onOpenBills={vi.fn()}
      onOpenInvoices={vi.fn()}
      onOpenSummary={vi.fn()}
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
    expect(button.getAttribute("aria-label")).toBe("Padaria · Comercial, trocar de conta");
    expect(button.className).toContain("before:-inset-y-1");
  });
});

describe("chip de conta com nome longo", () => {
  it("o nome tem a etiqueta toda e só corta no fim dela", () => {
    const nome = "Padaria e Confeitaria Pão Quente de Todas as Manhãs Ltda";
    render(<BookSwitchButton book="business" businessName={nome} onSwitch={vi.fn()} />);

    const button = screen.getByRole("button");
    expect(button.textContent).toBe(nome);
    const cortavel = within(button).getByText(nome);
    expect(cortavel.className).toContain("truncate");
    expect(cortavel.className).not.toContain("shrink-0");
  });

  it("nome vazio vira Negócio", () => {
    render(<BookSwitchButton book="business" businessName="  " onSwitch={vi.fn()} />);
    expect(screen.getByRole("button").textContent).toBe("Negócio");
  });
});

describe("cabeçalho da Home", () => {
  it("o chip fica na mesma linha do avatar e do olho, e cede largura sem empurrá-los", () => {
    const { container } = renderHome({ onSwitchBook: vi.fn() });
    const header = container.querySelector("header") as HTMLElement;
    const chip = screen.getByRole("button", { name: /trocar de conta/i });

    expect(header.className).toContain("flex");
    expect(chip.parentElement?.parentElement).toBe(header);
    expect(chip.parentElement?.className).toContain("min-w-0");
    expect(chip.parentElement?.className).toContain("flex-1");
    for (const name of ["Perfil e ajustes", "Ocultar valores"]) {
      expect(screen.getByRole("button", { name }).className).toContain("shrink-0");
    }
  });

  it("sem perfil o botão dos ajustes continua lá, com um ícone no lugar do avatar", () => {
    const onOpenSettings = vi.fn();
    renderHome({ profile: null, onSwitchBook: vi.fn(), onOpenSettings });
    const button = screen.getByRole("button", { name: "Perfil e ajustes" });

    expect(within(button).getByTestId("icon-user")).toBeDefined();
    fireEvent.click(button);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("o avatar vem antes do chip e o olho fecha a linha, nas duas contas", () => {
    const place = (book: "personal" | "business") => {
      const { container, unmount } = renderHome({
        book,
        businessName: "Padaria",
        onSwitchBook: vi.fn(),
      });
      const header = container.querySelector("header");
      const buttons = [...(header?.querySelectorAll("button") ?? [])].map((b) =>
        b.getAttribute("aria-label"),
      );
      unmount();
      return buttons;
    };

    expect(place("personal")).toEqual([
      "Perfil e ajustes",
      "Casa · Pessoal, trocar de conta",
      "Ocultar valores",
    ]);
    expect(place("business")).toEqual([
      "Perfil e ajustes",
      "Padaria · Comercial, trocar de conta",
      "Ocultar valores",
    ]);
  });

  it("tocar no avatar abre os Ajustes", () => {
    const onOpenSettings = vi.fn();
    renderHome({ onOpenSettings });
    fireEvent.click(screen.getByRole("button", { name: "Perfil e ajustes" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("sem perfil o botão de troca continua lá", () => {
    renderHome({ profile: null, onSwitchBook: vi.fn() });
    expect(screen.getByRole("button", { name: /trocar de conta/i })).toBeDefined();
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

  it("na comercial a etiqueta traz o nome do negócio; na pessoal, a casa", () => {
    const onSwitchBook = vi.fn();
    const { unmount } = renderHome({
      book: "business",
      businessName: "Padaria do Zé",
      onSwitchBook,
    });
    const chip = () => screen.getByRole("button", { name: /trocar de conta/i });
    expect(chip().textContent).toContain("Padaria do Zé");
    unmount();

    renderHome({ book: "personal", businessName: "Padaria do Zé", onSwitchBook });
    expect(chip().textContent).not.toContain("Padaria do Zé");
    expect(chip().textContent).toContain("Casa");
  });

  it("comercial sem nome mostra Negócio em vez de uma etiqueta vazia", () => {
    renderHome({ book: "business", businessName: null, onSwitchBook: vi.fn() });
    expect(screen.getByRole("button", { name: /trocar de conta/i }).textContent).toContain(
      "Negócio",
    );
  });
});
