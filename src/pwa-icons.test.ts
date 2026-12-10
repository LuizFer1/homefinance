import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (...parts: string[]) => path.join(process.cwd(), ...parts);

/** Largura e altura reais de um PNG, lidas do cabecalho IHDR (bytes 16–23). */
function pngSize(file: string): { width: number; height: number } {
  const buf = readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const config = readFileSync(read("vite.config.ts"), "utf8");
const icons = [
  ...config.matchAll(/src:\s*"(img\/icons\/[^"]+\.png)",\s*sizes:\s*"(\d+)x(\d+)"/g),
].map(([, src = "", w = "", h = ""]) => ({ src, width: Number(w), height: Number(h) }));

/** A versao atual dos nomes: ver o comentario dos icones em vite.config.ts. */
const VERSION = ".v2";

/*
 * O Chrome so escolhe icone principal quadrado: com todos em 192x204 e 512x544
 * ele recusava a instalacao com `no-acceptable-icon`, na landing e no app, e o
 * botao "Instalar" nunca aparecia. Nenhum outro criterio de instalabilidade
 * falhava — por isso a regra mora num teste, e nao so num comentario.
 */
describe("icones do manifest", () => {
  it("o manifest declara icones", () => {
    expect(icons.length).toBeGreaterThan(0);
  });

  it("todo icone e declarado quadrado", () => {
    for (const icon of icons) expect(icon.width, icon.src).toBe(icon.height);
  });

  it("o tamanho declarado e o tamanho real do arquivo", () => {
    for (const icon of icons) {
      expect(pngSize(read("public", icon.src)), icon.src).toEqual({
        width: icon.width,
        height: icon.height,
      });
    }
  });

  it("ha icone 'any' de pelo menos 144px, o minimo do Chrome", () => {
    const any = config.match(/sizes:\s*"(\d+)x\d+",\s*type:\s*"image\/png",\s*purpose:\s*"any"/g);
    const sizes = (any ?? []).map((s) => Number(/"(\d+)x/.exec(s)?.[1]));
    expect(Math.max(...sizes)).toBeGreaterThanOrEqual(144);
  });
});

/*
 * Issue #151: a logo nova entrou com os mesmos nomes de arquivo e o celular continuou com o
 * icone antigo. O nome versionado muda a URL no manifest, e e isso que faz o Chrome ver a troca.
 */
describe("nomes versionados dos icones", () => {
  const dir = read("public", "img", "icons");
  const files = readdirSync(dir);

  it("todo arquivo de public/img/icons leva a versao no nome", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file, file).toContain(`${VERSION}.`);
  });

  it("o manifest so aponta para nomes versionados", () => {
    for (const icon of icons) expect(icon.src, icon.src).toContain(`${VERSION}.png`);
  });

  it("as duas paginas so apontam para arquivos versionados que existem", () => {
    for (const page of ["index.html", path.join("app", "index.html")]) {
      const html = readFileSync(read(page), "utf8");
      const refs = [...html.matchAll(/href="\/img\/icons\/([^"]+)"/g)].map(([, name = ""]) => name);
      expect(refs.length, page).toBeGreaterThanOrEqual(4);
      for (const name of refs) {
        expect(name, `${page}: ${name}`).toContain(`${VERSION}.`);
        expect(existsSync(path.join(dir, name)), `${page}: ${name}`).toBe(true);
      }
    }
  });

  it("o precache continua pegando os icones (includeAssets por extensao)", () => {
    expect(config).toContain('"img/icons/*.png"');
    expect(config).toContain('"img/icons/*.svg"');
  });
});
