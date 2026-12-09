import { describe, expect, it } from "vitest";
import { firstDetailsProblem } from "./details-validation";

describe("firstDetailsProblem", () => {
  it("aponta o valor primeiro quando os dois faltam (ordem da tela)", () => {
    expect(firstDetailsProblem(0, "")?.field).toBe("amount");
  });

  it("aponta a descrição quando só ela falta, mesmo só com espaços", () => {
    expect(firstDetailsProblem(1000, "   ")).toEqual({
      field: "description",
      message: "Informe uma descrição.",
    });
  });

  it("não aponta nada quando tudo está preenchido", () => {
    expect(firstDetailsProblem(1000, "Padaria")).toBeNull();
  });
});
