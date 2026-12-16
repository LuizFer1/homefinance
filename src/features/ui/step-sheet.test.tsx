import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepSheet } from "./step-sheet";

afterEach(cleanup);

function montar(initialIndex: number) {
  render(
    <StepSheet
      title="Teste"
      steps={["Um", "Dois"]}
      validate={() => null}
      renderStep={(step) => <p>etapa {step}</p>}
      finishLabel="Salvar"
      onFinish={vi.fn(async () => {})}
      onClose={vi.fn()}
      initialIndex={initialIndex}
    />,
  );
}

describe("StepSheet — initialIndex", () => {
  it("abre na etapa pedida", () => {
    montar(1);
    expect(screen.getByText("etapa Dois")).toBeTruthy();
  });

  it("fora da faixa vira a primeira ou a última, nunca uma etapa vazia", () => {
    montar(9);
    expect(screen.getByText("etapa Dois")).toBeTruthy();
    cleanup();
    montar(-3);
    expect(screen.getByText("etapa Um")).toBeTruthy();
  });
});
