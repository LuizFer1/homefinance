/**
 * Entrada do `import()` do leitor de QR. O nome do arquivo vira o nome do chunk
 * (`qr-scan-<hash>.js`), e é por ele que `scripts/check-size.mjs` e o Workbox o
 * reconhecem: renomear aqui exige renomear lá. O `jsqr` só entra por este
 * módulo, e este só é importado quando a câmera existe mas não há
 * `BarcodeDetector` (Safari) — o shell nunca paga o decodificador.
 */
import jsQR from "jsqr";

/** Lê um quadro. Roda só no aparelho: o quadro nunca sai da memória desta chamada. */
export function decodeQr(frame: ImageData): string | null {
  return (
    jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" })?.data ?? null
  );
}
