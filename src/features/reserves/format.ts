import { EMERGENCY_NAME, type Reserve } from "../../domain/model/reserve";
import { monthLabelLong, monthLabelShort } from "../../domain/projections/periods";

/** Como a reserva de emergência com o nome padrão aparece onde "Reserva de emergência" não cabe. */
export const EMERGENCY_LABEL = "Emergência";

/**
 * Rótulo mostrado da reserva. Só a emergência com o nome padrão encurta: o nome
 * gravado não muda (é o que sincroniza e o que a prévia de exclusão cita), e uma
 * caixinha, ou emergência que alguém renomeou, mostra o nome que tem.
 */
export function reserveLabel(reserve: Reserve, isEmergency: boolean): string {
  if (isEmergency && (reserve.name === EMERGENCY_NAME || reserve.name.trim() === "")) {
    return EMERGENCY_LABEL;
  }
  return reserve.name;
}

/** "jul 2027"; no ano de `today`, só "dez" (como no handoff). */
export function deadlineLabel(deadline: string, today: string): string {
  const name = monthLabelShort(deadline);
  return deadline.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${deadline.slice(0, 4)}`;
}

/** Dia do mês de uma data 'YYYY-MM-DD' (o `day` da regra mensal nasce daqui). */
export function dayOfDate(date: string): number {
  return Number(date.slice(8, 10));
}

/** "6 set" — linha de autor do movimento. */
export function movementDateLabel(date: string): string {
  return `${dayOfDate(date)} ${monthLabelShort(date)}`;
}

/** Nome do mês sozinho, minúsculo ("setembro"): é como o handoff o escreve nas linhas. */
export function monthName(month: string): string {
  return monthLabelLong(month).split(" ")[0]?.toLocaleLowerCase("pt-BR") ?? "";
}
