import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PHOSPHOR, type PhosphorName } from "../icons/phosphor-paths";
import { TabBar, type TabItem } from "./tab-bar";

afterEach(cleanup);

type Id = "inicio" | "extrato" | "planejar" | "resumo";
const TABS: TabItem<Id>[] = [
  { id: "inicio", label: "Início", icon: "house" },
  { id: "extrato", label: "Extrato", icon: "file-text" },
  { id: "planejar", label: "Planejar", icon: "calendar-check" },
  { id: "resumo", label: "Resumo", icon: "chart-pie-slice" },
];

function tree(current: Id | null, onSelect = vi.fn(), onCompose = vi.fn()) {
  return <TabBar tabs={TABS} current={current} onSelect={onSelect} onCompose={onCompose} />;
}
const pill = () => screen.getByTestId("tab-pill");

describe("TabBar", () => {
  it("quatro abas com o Lançar no meio; só a atual leva aria-current", () => {
    render(tree("planejar"));
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual([
      "Início",
      "Extrato",
      "Lançar",
      "Planejar",
      "Resumo",
    ]);
    expect(buttons.map((b) => b.getAttribute("aria-current"))).toEqual([
      null,
      null,
      null,
      "page",
      null,
    ]);
  });

  it("só a aba atual tem o ícone preenchido", () => {
    for (const { id, label, icon } of TABS) {
      render(tree(id));
      for (const tab of TABS) {
        const d = screen.getByRole("button", { name: tab.label }).querySelector("path");
        const glyph = tab.label === label ? `${icon}-fill` : tab.icon;
        expect(d?.getAttribute("d")).toBe(PHOSPHOR[glyph as PhosphorName]);
      }
      cleanup();
    }
  });

  it("a aba avisa o id e o Lançar chama só onCompose", () => {
    const onSelect = vi.fn();
    const onCompose = vi.fn();
    render(tree("inicio", onSelect, onCompose));

    fireEvent.click(screen.getByRole("button", { name: "Lançar" }));
    expect(onCompose).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Resumo" }));
    expect(onSelect).toHaveBeenCalledWith("resumo");
  });

  it("uma pílula só, que anda pelas colunas 0, 1, 3 e 4", () => {
    const { rerender } = render(tree("inicio"));
    const node = pill();
    const at = (id: Id) => {
      rerender(tree(id));
      expect(pill()).toBe(node);
      return node.style.transform;
    };
    expect(at("inicio")).toBe("translateX(0%)");
    expect(at("extrato")).toBe("translateX(100%)");
    expect(at("planejar")).toBe("translateX(300%)");
    expect(at("resumo")).toBe("translateX(400%)");
  });

  it("sem aba marcada a pílula some onde estava, sem correr para outra coluna", () => {
    const { rerender } = render(tree("resumo"));
    rerender(tree(null));

    expect(pill().style.opacity).toBe("0");
    expect(pill().style.transform).toBe("translateX(400%)");
    expect(document.querySelector("[aria-current]")).toBeNull();
  });
});
