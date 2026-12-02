import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_IDS } from "./accounts.fake";
import { pendingHelp } from "./deep-link";
import type { HelpFeedback, HelpVote } from "./feedback";
import { HelpPage } from "./help-page";
import { PHASE_3_IDS } from "./phase-3.fake";
import { buildHelpEntries, type HelpEntry } from "./search";

afterEach(() => {
  cleanup();
  pendingHelp.value = null;
});

function memoryFeedback(initial: Record<string, HelpVote> = {}): HelpFeedback & {
  votes: Map<string, HelpVote>;
} {
  const votes = new Map(Object.entries(initial));
  return { votes, get: (id) => votes.get(id) ?? null, set: (id, vote) => void votes.set(id, vote) };
}

describe("HelpPage", () => {
  it("lista os temas e abre o artigo ao tocar", () => {
    render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    expect(screen.getByRole("heading", { name: "Privacidade" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Onde ficam meus dados/ }));
    expect(screen.getByRole("heading", { level: 1, name: /Onde ficam meus dados/ })).toBeTruthy();
    expect(screen.getByText(/Seus dados ficam no aparelho/)).toBeTruthy();
    expect(screen.getByText(/Privacidade · \d+ min de leitura/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voltar para a Ajuda" }));
    expect(screen.getByRole("heading", { name: "Privacidade" })).toBeTruthy();
  });

  it("busca sem acento pelo texto da resposta", () => {
    render(<HelpPage onBack={() => {}} />);
    fireEvent.input(screen.getByLabelText("Buscar na ajuda"), { target: { value: "ORCAMENTO" } });
    expect(screen.getByRole("button", { name: /quanto posso gastar/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Onde ficam meus dados/ })).toBeNull();
  });

  it("avisa quando nada casa", () => {
    render(<HelpPage onBack={() => {}} />);
    fireEvent.input(screen.getByLabelText("Buscar na ajuda"), { target: { value: "zzzxyz" } });
    expect(screen.getByText(/Nenhuma pergunta encontrada/)).toBeTruthy();
  });

  it("abre direto a pergunta pedida por link e zera o pedido", () => {
    pendingHelp.value = "sync-pair";
    render(<HelpPage onBack={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: /Como pareio/ })).toBeTruthy();
    expect(pendingHelp.value).toBeNull();
  });

  it("o link #ajuda abre cada pergunta nova da Fase 3", () => {
    for (const id of PHASE_3_IDS) {
      pendingHelp.value = id;
      const { container, unmount } = render(<HelpPage onBack={() => {}} />);
      expect(container.querySelectorAll("article").length, id).toBe(1);
      expect(pendingHelp.value).toBeNull();
      unmount();
    }
  });

  it("lista o tema Conta comercial e o link #ajuda abre cada pergunta dele", () => {
    render(<HelpPage onBack={() => {}} />);
    expect(screen.getByRole("heading", { name: "Conta comercial" })).toBeTruthy();
    cleanup();

    for (const id of ACCOUNT_IDS) {
      pendingHelp.value = id;
      const { container, unmount } = render(<HelpPage onBack={() => {}} />);
      expect(container.querySelectorAll("article").length, id).toBe(1);
      unmount();
    }
  });

  it("copia o link do artigo", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Copiar link/ }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("#ajuda=privacy-hide"));
    expect(await screen.findByText("Link copiado")).toBeTruthy();
  });

  it("o passo a passo numerado aparece no artigo que tem steps", () => {
    pendingHelp.value = "sync-pair";
    const { container } = render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    expect(container.querySelectorAll("ol > li").length).toBe(4);
    expect(screen.getByText("Abra o hub e use o mesmo Wi-Fi")).toBeTruthy();
  });

  it("artigo sem steps fica só em parágrafos", () => {
    pendingHelp.value = "privacy-hide";
    const { container } = render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    expect(container.querySelector("ol")).toBeNull();
  });

  it("o voto grava no armazenamento injetado, reaparece marcado e pode ser trocado", () => {
    const feedback = memoryFeedback();
    pendingHelp.value = "privacy-hide";
    const { unmount } = render(<HelpPage onBack={() => {}} feedback={feedback} />);
    fireEvent.click(screen.getByRole("button", { name: "Sim" }));
    expect(feedback.votes.get("privacy-hide")).toBe("yes");
    expect(screen.getByText("Que bom.")).toBeTruthy();
    unmount();

    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} feedback={feedback} />);
    expect(screen.getByRole("button", { name: "Sim" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Não" }));
    expect(feedback.votes.get("privacy-hide")).toBe("no");
    expect(screen.queryByText("Que bom.")).toBeNull();
  });

  it("Não mostra Talvez ajude com até 3 artigos do mesmo tema", () => {
    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    fireEvent.click(screen.getByRole("button", { name: "Não" }));
    const section = screen.getByRole("region", { name: "Talvez ajude" });
    const rows = section.querySelectorAll("li button");
    expect(rows.length).toBe(3);
    fireEvent.click(rows[0] as HTMLElement);
    expect(screen.getByRole("article")).toBeTruthy();
  });

  it("localStorage que lança não derruba o voto", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("negado");
    });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("cheio");
    });
    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Sim" }));
    expect(screen.getByText("Que bom.")).toBeTruthy();
    get.mockRestore();
    set.mockRestore();
  });

  it("chips de tópico levam à seção, e Backup à pergunta de exportar", () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
    render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    fireEvent.click(screen.getByRole("button", { name: "Reservas" }));
    fireEvent.click(screen.getByRole("button", { name: "Backup" }));
    expect(scrolled).toEqual(["ajuda-topico-reserves", "ajuda-privacy-export"]);
  });

  it("busca sem resultado sugere artigos que abrem", () => {
    render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    fireEvent.input(screen.getByLabelText("Buscar na ajuda"), {
      target: { value: "pix agendado" },
    });
    expect(screen.getByText(/Nada sobre/)).toBeTruthy();
    const section = screen.getByRole("region", { name: "Talvez ajude" });
    const rows = section.querySelectorAll("li button");
    expect(rows.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(rows[0] as HTMLElement);
    expect(screen.getByRole("article")).toBeTruthy();
  });

  it("ao abrir o artigo o foco vai ao título, e ao voltar a rolagem e o foco retornam à linha", () => {
    const scrollTo = vi.fn();
    Object.defineProperty(window, "scrollTo", { value: scrollTo, configurable: true });
    Object.defineProperty(window, "scrollY", { value: 420, configurable: true });
    render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    const row = screen.getByRole("button", { name: /Onde ficam meus dados/ });
    fireEvent.click(row);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

    fireEvent.click(screen.getByRole("button", { name: "Voltar para a Ajuda" }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 420);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: /Onde ficam meus dados/ }),
    );
  });

  it("Não num tema de um artigo só completa o Talvez ajude com outros temas", () => {
    pendingHelp.value = "dashboard-heatmap";
    render(<HelpPage onBack={() => {}} feedback={memoryFeedback()} />);
    fireEvent.click(screen.getByRole("button", { name: "Não" }));
    const section = screen.getByRole("region", { name: "Talvez ajude" });
    expect(section.querySelectorAll("li button").length).toBe(3);
  });

  describe("variantes por plataforma", () => {
    const fake: HelpEntry = {
      id: "fake-cert",
      topic: "sync",
      question: "Instalar o certificado",
      answer: ["Texto."],
      variants: {
        android: [{ title: "Passo Android" }],
        iphone: [{ title: "Passo iPhone" }],
      },
      haystack: "",
      title: "",
    };
    const entries = [fake, ...buildHelpEntries()];

    it("o padrão vem do user agent e a troca muda os passos", () => {
      pendingHelp.value = "fake-cert";
      render(
        <HelpPage
          onBack={() => {}}
          feedback={memoryFeedback()}
          entries={entries}
          userAgent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"
        />,
      );
      expect(screen.getByText("Passo iPhone")).toBeTruthy();
      expect(screen.queryByText("Passo Android")).toBeNull();
      fireEvent.click(screen.getByRole("radio", { name: "Android" }));
      expect(screen.getByText("Passo Android")).toBeTruthy();
      expect(screen.queryByText("Passo iPhone")).toBeNull();
    });

    it("fora do iPhone o padrão é Android", () => {
      pendingHelp.value = "fake-cert";
      render(
        <HelpPage
          onBack={() => {}}
          feedback={memoryFeedback()}
          entries={entries}
          userAgent="Mozilla/5.0 (Linux; Android 14)"
        />,
      );
      expect(screen.getByText("Passo Android")).toBeTruthy();
    });
  });

  it("o voltar chama onBack", () => {
    const onBack = vi.fn();
    render(<HelpPage onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Voltar para configurações" }));
    expect(onBack).toHaveBeenCalled();
  });
});
