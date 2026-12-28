import { cleanup, render, screen } from "@testing-library/preact";
import { useRef } from "preact/hooks";
import { afterEach, describe, expect, it } from "vitest";
import { useFocusRescue } from "./use-focus-rescue";

afterEach(cleanup);

interface Section {
  title: string;
  rows: string[];
}

function Screen({ name, sections }: { name: string; sections: Section[] }) {
  const main = useRef<HTMLElement>(null);
  const rescue = useFocusRescue(main);
  return (
    <>
      <main ref={main} {...rescue}>
        <div key={name}>
          <h1>{name}</h1>
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {section.rows.map((row) => (
                <button key={row} type="button">
                  {row}
                </button>
              ))}
            </section>
          ))}
        </div>
      </main>
      <button type="button">Fora</button>
    </>
  );
}

const last = { title: "Últimos", rows: ["Padaria"] };
const heading = (name: string) => screen.getByRole("heading", { name });
const button = (name: string) => screen.getByRole("button", { name });

describe("useFocusRescue", () => {
  it("a linha some: o foco vai para o título da seção dela", () => {
    const bills = { title: "Contas", rows: ["Seguro", "Escola"] };
    const { rerender } = render(<Screen name="Início" sections={[last, bills]} />);
    button("Seguro").focus();
    rerender(<Screen name="Início" sections={[last, { ...bills, rows: ["Escola"] }]} />);
    expect(document.activeElement).toBe(heading("Contas"));
  });

  it("a seção some junto: vai para o título anterior", () => {
    const { rerender } = render(
      <Screen name="Início" sections={[last, { title: "Contas", rows: ["Seguro"] }]} />,
    );
    button("Seguro").focus();
    rerender(<Screen name="Início" sections={[last]} />);
    expect(document.activeElement).toBe(heading("Últimos"));
  });

  it("trocou de tela: vai para o título da nova", () => {
    const { rerender } = render(<Screen name="Início" sections={[last]} />);
    button("Padaria").focus();
    rerender(<Screen name="Extrato" sections={[last]} />);
    expect(document.activeElement).toBe(heading("Extrato"));
  });

  it("foco preso num sheet que já fechou: o close devolve ao título da linha apagada", () => {
    const bills = { title: "Contas", rows: ["Seguro", "Escola"] };
    const { rerender } = render(<Screen name="Início" sections={[last, bills]} />);
    button("Seguro").focus();
    const sheet = document.createElement("dialog");
    const confirm = sheet.appendChild(document.createElement("button"));
    document.querySelector("main")?.append(sheet);
    sheet.setAttribute("open", "");
    confirm.focus();
    rerender(<Screen name="Início" sections={[last, { ...bills, rows: ["Escola"] }]} />);
    expect(document.activeElement).toBe(confirm);
    sheet.removeAttribute("open");
    sheet.dispatchEvent(new Event("close"));
    expect(document.activeElement).toBe(heading("Contas"));
    sheet.remove();
  });

  it("não puxa quem está em outro lugar, nem quem nunca focou nada", () => {
    const { rerender } = render(<Screen name="Início" sections={[last]} />);
    rerender(<Screen name="Extrato" sections={[last]} />);
    expect(document.activeElement).toBe(document.body);
    button("Padaria").focus();
    button("Fora").focus();
    rerender(<Screen name="Início" sections={[last]} />);
    expect(document.activeElement).toBe(button("Fora"));
    button("Fora").blur();
    rerender(<Screen name="Extrato" sections={[last]} />);
    expect(document.activeElement).toBe(document.body);
  });
});
