import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it } from "vitest";
import { Field, fieldErrorId, focusField } from "./form-field";

afterEach(cleanup);

function Exemplo({ initial = null }: { initial?: string | null }) {
  const [error, setError] = useState<string | null>(initial);
  return (
    <Field id="nome" label="Nome" error={error}>
      {(control) => <input {...control} type="text" onInput={() => setError(null)} />}
    </Field>
  );
}

describe("Field", () => {
  it("liga o rótulo ao controle e não desenha erro quando o campo é válido", () => {
    render(<Exemplo />);

    const input = screen.getByLabelText("Nome");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("com erro marca o controle e liga a mensagem por aria-describedby", () => {
    render(<Exemplo initial="Informe o nome." />);

    const input = screen.getByLabelText("Nome");
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toBe("Informe o nome.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(fieldErrorId("nome"));
    expect(alerta.id).toBe(fieldErrorId("nome"));
  });

  it("o erro some quando quem chama o limpa no onInput", () => {
    render(<Exemplo initial="Informe o nome." />);

    fireEvent.input(screen.getByLabelText("Nome"), { target: { value: "Ana" } });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Nome").getAttribute("aria-invalid")).toBeNull();
  });

  it("focusField leva o foco ao controle e ignora id inexistente", () => {
    render(<Exemplo />);

    focusField("nome");
    expect(document.activeElement).toBe(screen.getByLabelText("Nome"));
    expect(() => focusField("nao-existe")).not.toThrow();
  });
});
