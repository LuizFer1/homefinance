import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hideValues } from "../privacy/privacy";
import { OnboardingWizard } from "./wizard";

afterEach(cleanup);

const FOTO = "data:image/webp;base64,AAAA";
const ARQUIVO = new File(["x"], "eu.jpg", { type: "image/jpeg" });

function montar(
  over: {
    onComplete?: (draft: unknown) => Promise<void> | void;
    processFile?: (file: Blob) => Promise<string>;
  } = {},
) {
  const onComplete = vi.fn(over.onComplete ?? (() => Promise.resolve()));
  const processFile = vi.fn(over.processFile ?? (() => Promise.resolve(FOTO)));
  render(<OnboardingWizard onComplete={onComplete} processFile={processFile} />);
  return { onComplete, processFile };
}

function digitarNome(valor: string) {
  fireEvent.input(screen.getByLabelText(/seu nome/i), { target: { value: valor } });
}

function continuar() {
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
}

function comecar() {
  fireEvent.click(screen.getByRole("button", { name: /começar/i }));
}

/** Nome preenchido e avanco ate a etapa da foto. */
function ateAFoto(nome = "Luiz") {
  digitarNome(nome);
  continuar();
}

/** Da etapa da foto ate a Previa, onde mora o "Comecar". */
function ateAPrevia() {
  continuar();
  continuar();
}

/** Nome preenchido e avanco ate a Previa. */
function ateComecar(nome = "Luiz") {
  ateAFoto(nome);
  ateAPrevia();
}

describe("primeiro uso: Continuar e cabeçalho", () => {
  it("Continuar com o nome vazio tem a cor cheia, sem opacidade de desligado", () => {
    montar();

    const botao = screen.getByRole("button", { name: "Continuar" });

    expect(botao.className).not.toMatch(/opacity/);
    // Continua clicável: o toque é o que mostra o motivo.
    fireEvent.click(botao);
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("a logo aparece nas quatro etapas, para a barra de progresso não saltar", () => {
    montar();
    expect(screen.getByText("Finance")).toBeDefined();

    ateAFoto("Ana");
    expect(screen.getByText("Finance")).toBeDefined();
    continuar();
    expect(screen.getByText("Finance")).toBeDefined();
    continuar();
    expect(screen.getByText("Finance")).toBeDefined();
  });
});

describe("navegacao entre etapas", () => {
  it("comeca no nome e bloqueia avancar vazio", () => {
    montar();

    continuar();

    // O erro mora sob o campo: marcado, ligado por aria-describedby e com o foco.
    const campo = screen.getByLabelText(/seu nome/i);
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toMatch(/informe seu nome/i);
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.getAttribute("aria-describedby")).toBe(alerta.id);
    expect(document.activeElement).toBe(campo);

    // Digitar apaga o erro, sem novo toque em "Continuar".
    digitarNome("L");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(campo.getAttribute("aria-invalid")).toBeNull();
  });

  it("a segunda tela oferece os doze tokens da paleta", () => {
    montar();

    digitarNome("Luiz");
    continuar();
    continuar();

    expect(screen.getAllByRole("radio")).toHaveLength(12);
  });

  it("voltar da cor para o nome preserva o que foi digitado", () => {
    montar();
    digitarNome("Luiz");
    continuar();

    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

    expect(screen.getByLabelText<HTMLInputElement>(/seu nome/i).value).toBe("Luiz");
  });

  it("nome so com espacos nao passa da primeira etapa", () => {
    montar();

    digitarNome("   ");
    continuar();

    expect(screen.getByRole("alert").textContent).toMatch(/informe seu nome/i);
  });
});

describe("foto", () => {
  it("concluir sem foto chama onComplete com avatar nulo", async () => {
    // Exigir foto para abrir contraria "nenhuma conta obrigatoria" do README e
    // trava quem nao tem foto a mao. As iniciais nao sao degradacao.
    const { onComplete } = montar();
    ateComecar();

    comecar();

    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith({ name: "Luiz", color: "slate", avatar: null }),
    );
  });

  it("a foto escolhida passa pelo pipeline antes de virar rascunho", async () => {
    const { onComplete, processFile } = montar();
    ateAFoto();

    fireEvent.change(screen.getByLabelText(/escolher foto/i), { target: { files: [ARQUIVO] } });
    await waitFor(() => expect(processFile).toHaveBeenCalledWith(ARQUIVO));
    ateAPrevia();
    comecar();

    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ avatar: FOTO })),
    );
  });

  it("foto grande demais mostra o motivo e nao vira rascunho", async () => {
    // O pipeline recusa em vez de gravar: uma foto gigante incharia a linha
    // do perfil, que viaja inteira em todo sync.
    const { onComplete } = montar({
      processFile: () => Promise.reject(new Error("Essa imagem e grande demais.")),
    });
    ateAFoto();

    fireEvent.change(screen.getByLabelText(/escolher foto/i), { target: { files: [ARQUIVO] } });

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/grande demais/i));
    ateAPrevia();
    comecar();
    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ avatar: null })),
    );
  });

  it("usar a inicial volta o rascunho para nulo", async () => {
    const { onComplete } = montar();
    ateAFoto();
    fireEvent.change(screen.getByLabelText(/escolher foto/i), { target: { files: [ARQUIVO] } });
    await screen.findByRole("button", { name: /usar a inicial/i, pressed: false });

    fireEvent.click(screen.getByRole("button", { name: /usar a inicial/i }));
    ateAPrevia();
    comecar();

    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ avatar: null })),
    );
  });

  it("a legenda de usar a inicial mostra as mesmas letras do avatar", () => {
    montar();
    ateAFoto("Maria Oliveira");

    // O avatar desenha "MO"; a legenda não pode prometer só o "M".
    expect(screen.getByText("As letras MO na sua cor")).toBeDefined();
  });

  it("nome de uma palavra só: a legenda fala de uma letra", () => {
    montar();
    ateAFoto("Luiz");

    expect(screen.getByText("A letra L na sua cor")).toBeDefined();
  });

  it("usar a inicial ja nasce marcado quando nao ha foto", () => {
    montar();
    ateAFoto();

    expect(screen.getByRole("button", { name: /usar a inicial/i, pressed: true })).toBeDefined();
  });
});

describe("enter", () => {
  it("enter no nome avanca a etapa em vez de concluir", () => {
    const { onComplete } = montar();
    digitarNome("Luiz");
    fireEvent.submit(screen.getByLabelText(/seu nome/i).closest("form") as HTMLFormElement);

    expect(screen.getByText("Foto ou inicial?")).toBeDefined();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("enter com o nome vazio nao avanca", () => {
    montar();
    fireEvent.submit(screen.getByLabelText(/seu nome/i).closest("form") as HTMLFormElement);

    expect(screen.getByRole("alert").textContent).toMatch(/informe seu nome/i);
    expect(screen.getByLabelText(/seu nome/i)).toBeDefined();
  });
});

describe("conclusao", () => {
  it("leva a cor escolhida para o rascunho", async () => {
    const { onComplete } = montar();
    digitarNome("Luiz");
    continuar();
    continuar();
    fireEvent.click(screen.getByRole("radio", { name: "Turquesa" }));
    continuar();

    comecar();

    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ color: "teal" })),
    );
  });

  it("apara espacos do nome antes de gravar", async () => {
    const { onComplete } = montar();
    ateComecar("  Luiz  ");

    comecar();

    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ name: "Luiz" })),
    );
  });

  it("erro na conclusao mantem o wizard na tela, com a mensagem visivel", async () => {
    // Avancar deixaria o usuario num app sem perfil. O lote e atomico, entao
    // nada foi gravado pela metade e tentar de novo e seguro.
    montar({ onComplete: () => Promise.reject(new Error("quota excedida")) });
    ateComecar();

    comecar();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/quota/i));
    expect(screen.getByRole("button", { name: /começar/i })).toBeDefined();
  });
});

describe("regressao: avancar nao pode virar submit", () => {
  it("ir da cor para a previa nao conclui o cadastro", () => {
    // Era o sintoma mais grave dos tres: a etapa da foto nunca aparecia, porque
    // o no de "Continuar" virava type="submit" sob o proprio clique e o
    // navegador submetia o formulario. Ver o comentario em registry-wizard.tsx.
    const { onComplete } = montar();
    digitarNome("Luiz");
    continuar();
    continuar();

    const avancar = screen.getByRole("button", { name: "Continuar" });
    fireEvent.click(avancar);

    expect(avancar.getAttribute("type")).toBe("button");
    expect(screen.getByText("Assim seus lançamentos vão aparecer")).toBeDefined();
    expect(screen.getByRole("button", { name: /começar/i })).not.toBe(avancar);
    expect(onComplete).not.toHaveBeenCalled();
  });
});

describe("ordem das etapas", () => {
  it("segue a prancha: Nome, Foto, Cor e Previa", () => {
    montar();
    digitarNome("Luiz");

    const titulos: string[] = [];
    for (let i = 0; i < 4; i++) {
      titulos.push(screen.getByRole("heading", { level: 1 }).textContent ?? "");
      if (i < 3) continuar();
    }

    expect(titulos).toEqual([
      "Como quer ser chamado?",
      "Foto ou inicial?",
      "Escolha sua cor",
      "Assim seus lançamentos vão aparecer",
    ]);
  });

  it("so a ultima etapa tem o Comecar", () => {
    montar();
    digitarNome("Luiz");

    for (let i = 0; i < 3; i++) {
      expect(screen.queryByRole("button", { name: /começar/i })).toBeNull();
      continuar();
    }

    expect(screen.getByRole("button", { name: /começar/i })).toBeDefined();
  });
});

describe("tirar uma foto", () => {
  it("usa capture=user e o mesmo pipeline da galeria", async () => {
    const { onComplete, processFile } = montar();
    ateAFoto();

    const camera = screen.getByLabelText<HTMLInputElement>(/tirar foto/i);
    expect(camera.getAttribute("capture")).toBe("user");
    expect(camera.getAttribute("accept")).toBe("image/*");
    expect(screen.getByLabelText(/escolher foto/i).getAttribute("capture")).toBeNull();

    fireEvent.change(camera, { target: { files: [ARQUIVO] } });
    await waitFor(() => expect(processFile).toHaveBeenCalledWith(ARQUIVO));
    ateAPrevia();
    comecar();

    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ avatar: FOTO })),
    );
  });
});

describe("previa", () => {
  it("mostra a inicial, as linhas de exemplo e as tres legendas", () => {
    montar();
    ateComecar("Ana");

    expect(screen.getByText("Supermercado")).toBeDefined();
    expect(screen.getByText("Combustível")).toBeDefined();
    expect(screen.getByText("Exemplo")).toBeDefined();
    expect(screen.getAllByText("A")).toHaveLength(2);
    expect(screen.getAllByText("?")).toHaveLength(2);
    expect(screen.getByText(/marca o que/i)).toBeDefined();
    expect(screen.getByText(/quem mora com você chegam com a cor da pessoa/i)).toBeDefined();
    expect(screen.queryByText(/hub/i)).toBeNull();
    // O exemplo usa só o que um app recém-criado tem: categoria e forma de pagamento padrão.
    expect(screen.getByText("Alimentação · Pix")).toBeDefined();
    expect(screen.getByText("Transporte · Dinheiro")).toBeDefined();
    // Em 360px a coluna do texto tem uns 136px e "Transporte · Dinheiro" mede 131: a linha do
    // exemplo usa a folga menor (px-3.5, gap-2.5) para a legenda não sair com reticências.
    const linha = screen.getByText("Transporte · Dinheiro").parentElement?.parentElement;
    expect(linha?.className).toContain("gap-2.5");
    expect(linha?.parentElement?.className).toContain("px-3.5");
    expect(screen.queryByText(/Nubank/)).toBeNull();
    expect(screen.getByText(/mostra a categoria/i)).toBeDefined();
  });

  it("usa a cor escolhida na bolinha da pessoa", () => {
    montar();
    digitarNome("Ana");
    continuar();
    continuar();
    fireEvent.click(screen.getByRole("radio", { name: "Turquesa" }));
    continuar();

    const bolinha = screen.getAllByText("A")[0] as HTMLElement;

    expect(bolinha.getAttribute("style")).toContain("--color-tag-teal");
  });

  it("mostra a foto na bolinha da pessoa quando ha avatar", async () => {
    montar();
    ateAFoto();
    fireEvent.change(screen.getByLabelText(/escolher foto/i), { target: { files: [ARQUIVO] } });
    await screen.findByRole("button", { name: /usar a inicial/i, pressed: false });
    ateAPrevia();

    const foto = screen.getByTestId("author-avatar");

    expect(foto.tagName).toBe("IMG");
    expect(foto.getAttribute("src")).toBe(FOTO);
  });

  it("mascara os valores quando estao ocultos", () => {
    hideValues.value = true;
    try {
      montar();
      ateComecar();

      expect(screen.queryByText(/412,38/)).toBeNull();
      expect(screen.queryByText(/250,00/)).toBeNull();
    } finally {
      hideValues.value = false;
    }
  });

  it("nao grava antes do Comecar", () => {
    const { onComplete } = montar();
    ateComecar();

    expect(onComplete).not.toHaveBeenCalled();
  });
});
