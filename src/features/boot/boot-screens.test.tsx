import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseErrorScreen, LoadingScreen } from "./boot-screens";

afterEach(cleanup);

describe("DatabaseErrorScreen", () => {
  it("mostra a mensagem do navegador no card de detalhes", () => {
    render(<DatabaseErrorScreen message="QuotaExceededError" onRetry={() => {}} />);

    expect(screen.getByText("Detalhes do erro")).toBeDefined();
    expect(screen.getByText("QuotaExceededError")).toBeDefined();
  });

  it("IndexedDB ausente: explica em português e não mostra o link do Dexie", () => {
    render(
      <DatabaseErrorScreen
        message="MissingAPIError IndexedDB API missing. Please visit https://tinyurl.com/y2uuvskb"
        onRetry={() => {}}
      />,
    );

    expect(screen.getByRole("alert").textContent).toMatch(/aba privada/);
    expect(document.body.textContent).not.toMatch(/tinyurl|https?:/);
    const detalhes = screen.getByText("Detalhes do erro").closest("details");
    expect(detalhes?.open).toBe(false);
    expect(detalhes?.textContent).toContain("IndexedDB API missing");
  });

  it("sem causa conhecida, mantém o texto de falta de espaço", () => {
    render(<DatabaseErrorScreen message="algo estranho" onRetry={() => {}} />);

    expect(screen.getByRole("alert").textContent).toMatch(/falta de espaço/);
  });

  it.each([null, ""])("esconde o card de detalhes com %j", (message) => {
    render(<DatabaseErrorScreen message={message} onRetry={() => {}} />);

    expect(screen.queryByText("Detalhes do erro")).toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/nada foi apagado/i);
  });

  it("tentar de novo chama onRetry", () => {
    const onRetry = vi.fn();
    render(<DatabaseErrorScreen message={null} onRetry={onRetry} />);

    fireEvent.click(screen.getByRole("button", { name: /tentar de novo/i }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("LoadingScreen", () => {
  it("diz que esta abrindo os dados", () => {
    render(<LoadingScreen />);

    expect(screen.getByText(/abrindo seus dados/i)).toBeDefined();
  });
});
