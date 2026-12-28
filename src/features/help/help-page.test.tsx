import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_IDS } from "./accounts.fake";
import { pendingHelp } from "./deep-link";
import { HelpPage } from "./help-page";
import { PHASE_3_IDS } from "./phase-3.fake";
import { buildHelpEntries, type HelpEntry } from "./search";

afterEach(() => {
  cleanup();
  pendingHelp.value = null;
});

describe("HelpPage", () => {
  it("lista os temas e abre o artigo ao tocar", () => {
    render(<HelpPage onBack={() => {}} />);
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
    const { container } = render(<HelpPage onBack={() => {}} />);
    expect(container.querySelectorAll("ol > li").length).toBe(4);
    expect(screen.getByText("Abra o hub e use o mesmo Wi-Fi")).toBeTruthy();
  });

  it("artigo sem steps fica só em parágrafos", () => {
    pendingHelp.value = "privacy-hide";
    const { container } = render(<HelpPage onBack={() => {}} />);
    expect(container.querySelector("ol")).toBeNull();
  });

  it("não pergunta se o artigo ajudou e não grava nada no aparelho", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} />);

    expect(screen.queryByText("Este artigo ajudou?")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sim" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Não" })).toBeNull();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it("o fim do artigo traz Não resolveu? Veja também com até 3 artigos, do mesmo tema primeiro", () => {
    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} />);

    const section = screen.getByRole("region", { name: "Não resolveu? Veja também" });
    const rows = section.querySelectorAll("li button");
    expect(rows.length).toBe(3);
    fireEvent.click(rows[0] as HTMLElement);
    expect(screen.getByRole("article")).toBeTruthy();
  });

  it("um tema de um artigo só completa o Veja também com outros temas", () => {
    pendingHelp.value = "dashboard-heatmap";
    render(<HelpPage onBack={() => {}} />);

    const section = screen.getByRole("region", { name: "Não resolveu? Veja também" });
    expect(section.querySelectorAll("li button").length).toBe(3);
  });

  it("o nome de botões e telas sai em negrito, sem os asteriscos", () => {
    pendingHelp.value = "start-apply-similar";
    const { container } = render(<HelpPage onBack={() => {}} />);

    const strong = [...container.querySelectorAll("article strong")].map((el) => el.textContent);
    expect(strong).toContain("Aplicar às semelhantes");
    expect(strong).toContain("Cancelar");
    expect(container.textContent).not.toContain("**");
  });

  it("o botão Abrir … do fim do artigo leva à tela dele", () => {
    const onOpenTarget = vi.fn();
    pendingHelp.value = "budgets-set";
    render(<HelpPage onBack={() => {}} onOpenTarget={onOpenTarget} />);

    fireEvent.click(screen.getByRole("button", { name: /Abrir Orçamento por categoria/ }));

    expect(onOpenTarget).toHaveBeenCalledWith("budget");
  });

  it("sem onOpenTarget o botão Abrir … não aparece, e artigo sem destino também não", () => {
    pendingHelp.value = "budgets-set";
    render(<HelpPage onBack={() => {}} />);
    expect(screen.queryByRole("button", { name: /^Abrir/ })).toBeNull();
    cleanup();

    pendingHelp.value = "privacy-hide";
    render(<HelpPage onBack={() => {}} onOpenTarget={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /^Abrir/ })).toBeNull();
  });

  it("há um chip por seção, com o mesmo nome dela, e o toque leva à seção", () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
    render(<HelpPage onBack={() => {}} />);
    const nav = screen.getByRole("navigation", { name: "Tópicos" });
    const chips = [...nav.querySelectorAll("button")].map((chip) => chip.textContent);
    const sections = [...document.querySelectorAll("section[aria-label][id^='ajuda-topico-']")].map(
      (section) => section.getAttribute("aria-label"),
    );
    expect(chips).toEqual(sections);
    expect(chips).toHaveLength(11);

    fireEvent.click(screen.getByRole("button", { name: "Reservas" }));
    fireEvent.click(screen.getByRole("button", { name: "Lançamentos que se repetem" }));
    expect(scrolled).toEqual(["ajuda-topico-reserves", "ajuda-topico-recurrence"]);
  });

  it("busca sem resultado sugere artigos que abrem", () => {
    render(<HelpPage onBack={() => {}} />);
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
    render(<HelpPage onBack={() => {}} />);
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
          entries={entries}
          userAgent="Mozilla/5.0 (Linux; Android 14)"
        />,
      );
      expect(screen.getByText("Passo Android")).toBeTruthy();
    });
  });

  describe("rodapé (Atualização)", () => {
    const footer = <p>Linha da versão</p>;
    const buscar = (value: string) =>
      fireEvent.input(screen.getByLabelText("Buscar na ajuda"), { target: { value } });
    /** O rodapé vem antes do bloco de resultados na ordem do documento. */
    const antesDosResultados = () =>
      Boolean(
        screen
          .getByText("Linha da versão")
          .compareDocumentPosition(screen.getByRole("region", { name: "Resultados da busca" })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      );

    it("fecha a lista, depois do último tema, e some dentro do artigo", () => {
      const { container } = render(<HelpPage onBack={() => {}} footer={footer} />);
      const last = [...container.querySelectorAll("[id^='ajuda-topico-']")].at(-1) as Element;
      expect(
        last.compareDocumentPosition(screen.getByText("Linha da versão")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Onde ficam meus dados/ }));
      expect(screen.queryByText("Linha da versão")).toBeNull();
    });

    it.each([
      "atualização",
      "Atualizar",
      "versão",
      "versao nova",
      "atualizar o app",
      "qual a versão",
      "atual",
    ])(
      "buscar %s mostra o rodapé uma vez, antes dos resultados, sem dizer que não há nada",
      (query) => {
        render(<HelpPage onBack={() => {}} footer={footer} />);
        buscar(query);
        expect(screen.getAllByText("Linha da versão")).toHaveLength(1);
        expect(antesDosResultados()).toBe(true);
        expect(screen.queryByText(/Nada sobre/)).toBeNull();
      },
    );

    it.each(["atualizar fatura", "reserva", "zzzxyz"])(
      "buscar %s deixa o rodapé no fim",
      (query) => {
        render(<HelpPage onBack={() => {}} footer={footer} />);
        buscar(query);
        expect(antesDosResultados()).toBe(false);
      },
    );

    it("sem rodapé, buscar atualização segue dizendo que não achou", () => {
      render(<HelpPage onBack={() => {}} />);
      buscar("atualização");
      expect(screen.getByText(/Nada sobre/)).toBeTruthy();
    });
  });

  it("o voltar chama onBack", () => {
    const onBack = vi.fn();
    render(<HelpPage onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(onBack).toHaveBeenCalled();
  });
});
