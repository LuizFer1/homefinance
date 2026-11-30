import { describe, expect, it } from "vitest";
import { createHelpFeedback, FEEDBACK_KEY, type FeedbackStorage } from "./feedback";

function memoryStorage(initial: Record<string, string> = {}): FeedbackStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe("createHelpFeedback", () => {
  it("grava e lê o voto por artigo, e troca de ideia", () => {
    const storage = memoryStorage();
    const feedback = createHelpFeedback(storage);
    expect(feedback.get("a")).toBeNull();
    feedback.set("a", "yes");
    feedback.set("b", "no");
    feedback.set("a", "no");
    expect(createHelpFeedback(storage).get("a")).toBe("no");
    expect(JSON.parse(storage.data[FEEDBACK_KEY] ?? "")).toEqual({ a: "no", b: "no" });
  });

  it("conteúdo quebrado ou desconhecido vira sem resposta", () => {
    expect(createHelpFeedback(memoryStorage({ [FEEDBACK_KEY]: "{oops" })).get("a")).toBeNull();
    expect(createHelpFeedback(memoryStorage({ [FEEDBACK_KEY]: "[1]" })).get("a")).toBeNull();
    expect(
      createHelpFeedback(memoryStorage({ [FEEDBACK_KEY]: '{"a":"talvez"}' })).get("a"),
    ).toBeNull();
  });

  it("armazenamento que lança não derruba e o voto vale na sessão", () => {
    const boom: FeedbackStorage = {
      getItem: () => {
        throw new Error("negado");
      },
      setItem: () => {
        throw new Error("cheio");
      },
    };
    const feedback = createHelpFeedback(boom);
    expect(feedback.get("a")).toBeNull();
    feedback.set("a", "yes");
    expect(feedback.get("a")).toBe("yes");
  });

  it("sem armazenamento também funciona", () => {
    const feedback = createHelpFeedback(null);
    feedback.set("a", "no");
    expect(feedback.get("a")).toBe("no");
  });
});
