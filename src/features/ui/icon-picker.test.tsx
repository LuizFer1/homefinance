import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_ICON_LABEL, ICON_LABELS, iconLabel } from "../icons/icon-labels";
import { ICON_KEYS, ICON_SET, PICKABLE_ICONS } from "../icons/icon-set";
import { IconPicker } from "./icon-picker";

afterEach(cleanup);

describe("IconPicker", () => {
  it("o nome de um ícone conhecido está em português, nunca a chave interna", () => {
    render(
      <IconPicker name="i" legend="Ícone" keys={PICKABLE_ICONS} value="baby" onChange={vi.fn()} />,
    );

    expect(screen.getByRole("radio", { name: "Bebê" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Halter" })).toBeDefined();
    expect(screen.queryByRole("radio", { name: "baby" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "dumbbell" })).toBeNull();
  });

  it("toda chave do mapa tem rótulo em português e nenhum é repetido na grade", () => {
    for (const key of ICON_KEYS) expect(ICON_LABELS[key]).toBeTruthy();
    const names = PICKABLE_ICONS.map(iconLabel);
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(ICON_LABELS).sort()).toEqual(Object.keys(ICON_SET).sort());
  });

  it("chave do protótipo (toString, constructor) cai no rótulo neutro, não numa função", () => {
    expect(iconLabel("toString")).toBe(FALLBACK_ICON_LABEL);
    expect(iconLabel("constructor")).toBe(FALLBACK_ICON_LABEL);
  });

  it("chave desconhecida não quebra: rótulo neutro e continua marcada", () => {
    expect(iconLabel("futuro-v9")).toBe(FALLBACK_ICON_LABEL);
    render(
      <IconPicker
        name="i"
        legend="Ícone"
        keys={PICKABLE_ICONS}
        value="futuro-v9"
        onChange={vi.fn()}
      />,
    );

    const marked = screen.getByRole("radio", { name: "Ícone", checked: true });
    expect((marked as HTMLInputElement).value).toBe("futuro-v9");
  });

  it("o avião inclinado gravado continua marcado, mesmo fora da lista", () => {
    render(
      <IconPicker
        name="i"
        legend="Ícone"
        keys={PICKABLE_ICONS}
        value="plane-tilt"
        onChange={vi.fn()}
      />,
    );

    expect(
      (screen.getByRole("radio", { name: "Avião inclinado" }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it("escolher um ícone avisa a chave", () => {
    const onChange = vi.fn();
    render(
      <IconPicker name="i" legend="Ícone" keys={PICKABLE_ICONS} value="baby" onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Carro" }));

    expect(onChange).toHaveBeenCalledWith("car");
  });

  it("seis colunas e alvo mínimo de 44 px", () => {
    const { container } = render(
      <IconPicker name="i" legend="Ícone" keys={PICKABLE_ICONS} value="baby" onChange={vi.fn()} />,
    );

    expect(container.querySelector(".grid-cols-6")).not.toBeNull();
    const cell = screen.getByRole("radio", { name: "Carro" }).closest("label") as HTMLElement;
    expect(cell.className).toContain("min-h-11");
    expect(cell.className).toContain("min-w-11");
    expect(PICKABLE_ICONS.length % 6).toBe(0);
  });
});
