import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, FOOTER_ICON_MAX_CHARS } from "./button";
import { FooterBack, SheetFooter } from "./modal";

afterEach(cleanup);

/**
 * O happy-dom não mede largura, então o que se confere é a estrutura que garante o
 * encaixe em 360px: padding apertado, sem ícone em rótulo longo, rótulo sem corte
 * (`truncate` só como último recurso) e o "Voltar" da última etapa em ícone.
 */
const LONG = [
  "Confirmar reajuste",
  "Registrar pagamento",
  "Encerrar recorrência",
  "Aplicar categoria",
];

describe("SheetFooter: regra do rodapé", () => {
  it.each(LONG)("o primário '%s' perde o ícone e aperta o padding no rodapé", (label) => {
    expect(label.length).toBeGreaterThan(FOOTER_ICON_MAX_CHARS);
    render(
      <SheetFooter>
        <Button icon="check" iconSide="left" class="flex-1">
          {label}
        </Button>
      </SheetFooter>,
    );
    const button = screen.getByRole("button", { name: label });
    expect(button.querySelector("svg")).toBeNull();
    expect(button.className).toContain("px-4");
    expect(button.className).not.toContain("px-6");
  });

  it("rótulo curto mantém o ícone", () => {
    render(
      <SheetFooter>
        <Button icon="check" iconSide="left" class="flex-1">
          Guardar
        </Button>
      </SheetFooter>,
    );
    expect(screen.getByRole("button", { name: "Guardar" }).querySelector("svg")).not.toBeNull();
  });

  it("mede o texto visível, mesmo com interpolação", () => {
    render(
      <SheetFooter>
        <Button icon="check">Mover {12} lançamentos</Button>
      </SheetFooter>,
    );
    expect(screen.getByRole("button", { name: /Mover 12/ }).querySelector("svg")).toBeNull();
  });

  it("fora do rodapé o botão primário não muda", () => {
    render(
      <Button icon="check" iconSide="left">
        Confirmar reajuste
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Confirmar reajuste" });
    expect(button.querySelector("svg")).not.toBeNull();
    expect(button.className).toContain("px-6");
  });

  it("FooterBack compacto é só a seta, com o nome Voltar; o normal tem o texto", () => {
    const onClick = vi.fn();
    const { rerender } = render(<FooterBack onClick={onClick} />);
    expect(screen.getByRole("button", { name: "Voltar" }).textContent).toBe("Voltar");

    rerender(<FooterBack compact onClick={onClick} />);
    const compact = screen.getByRole("button", { name: "Voltar" });
    expect(compact.textContent).toBe("");
    expect(compact.querySelector("svg")).not.toBeNull();
    fireEvent.click(compact);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
