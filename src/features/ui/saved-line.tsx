import { brl } from "./money";

/**
 * O que o mês guardou (ou tirou) das reservas, em texto: "Guardado nas reservas: R$ 1.700,00".
 *
 * Um texto só para o Início e para o Resumo: antes um dizia "Guardado: R$ 1.700" e o outro
 * "R$ 1.700 foram para reservas neste mês", com e sem centavos (#180, INI-6). O valor é exato (é
 * o que foi movido), então sempre com centavos, como os totais ao lado. `minor` zero não
 * escreve nada: quem chama decide se a linha existe.
 */
export function SavedText({ minor }: { minor: number }) {
  return (
    <>
      {minor > 0 ? "Guardado nas reservas: " : "Voltou das reservas: "}
      <span class="hf-num">{brl(Math.abs(minor))}</span>
    </>
  );
}
