import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_APP_STATE } from "../../domain/model/app-state";
import { BudgetsPage } from "../budgets/budgets-page";
import { ReservesPage } from "../reserves/reserves-page";
import { BillsView } from "./bills-view";
import { PlanningPage, type PlanSegment } from "./planning-page";

afterEach(cleanup);

const TODAY = "2026-12-27";

function Harness() {
  const [segment, setSegment] = useState<PlanSegment>("contas");
  return (
    <PlanningPage
      segment={segment}
      onSegment={setSegment}
      bills={
        <BillsView
          state={EMPTY_APP_STATE}
          items={[]}
          today={TODAY}
          onOpenInvoices={vi.fn()}
          onAddCard={vi.fn()}
          onRegisterIncome={vi.fn()}
          onEdit={vi.fn()}
        />
      }
      limits={
        <BudgetsPage
          embedded
          state={EMPTY_APP_STATE}
          items={[]}
          today={TODAY}
          store={{ set: vi.fn(), remove: vi.fn() }}
        />
      }
      reserves={
        <ReservesPage
          embedded
          state={EMPTY_APP_STATE}
          today={TODAY}
          onOpen={vi.fn()}
          onNew={vi.fn()}
          onDeposit={vi.fn()}
          onWithdraw={vi.fn()}
          onEdit={vi.fn()}
          onCreateEmergency={vi.fn()}
        />
      }
    />
  );
}

const side = () => document.querySelector(".hf-screen")?.getAttribute("data-dir") ?? null;
const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

describe("PlanningPage", () => {
  it("mostra só o segmento escolhido, com um título de página só", () => {
    render(<Harness />);
    const only = (shown: RegExp, hidden: RegExp[]) => {
      expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
        "Planejar",
      ]);
      expect(screen.getByRole("heading", { level: 2, name: shown })).toBeDefined();
      for (const name of hidden) expect(screen.queryByRole("heading", { name })).toBeNull();
    };
    const [bills, limits, reserves] = [/^Cartões/, /^Defina quanto gastar/, /^Comece pela reserva/];
    only(bills, [limits, reserves]);
    pick("Limites");
    only(limits, [bills, reserves]);
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo limite" })).toBeNull();
    pick("Reservas");
    only(reserves, [bills, limits]);
    expect(screen.getAllByRole("button", { name: /valores/ })).toHaveLength(1);
  });

  it("entra do lado do segmento novo; ao abrir, sem movimento", () => {
    render(<Harness />);
    expect(side()).toBeNull();
    pick("Reservas");
    expect(side()).toBe("next");
    pick("Limites");
    expect(side()).toBe("back");
    pick("Contas");
    expect(side()).toBe("back");
    pick("Limites");
    expect(side()).toBe("next");
  });
});
