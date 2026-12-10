function periodOf(hour: number): string {
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return "Olá";
  if (hour < 6) return "Boa madrugada";
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Saudação pela hora local do aparelho, com o nome do perfil quando ele existe.
 *
 * A hora entra por parâmetro, como o `today` do App: ler o relógio aqui dentro
 * faria o teste depender da hora em que roda, e a suíte passaria de manhã e
 * falharia à noite.
 *
 * O nome é **opcional** e não some a saudação quando falta. Um aparelho pode
 * legitimamente não ter perfil local: enquanto o wizard não conclui, e no
 * histórico gravado antes desta fatia.
 */
export function greetingFor(hour: number, name?: string): string {
  const { period, name: person } = greetingParts(hour, name);
  return person === null ? period : `${period}, ${person}`;
}

/**
 * A saudação em duas partes, para o cabeçalho pôr "Boa tarde," numa linha e o nome na outra.
 * Em 360px o nome inteiro não cabia ao lado de "Boa tarde," e a saudação virava "Boa tarde,
 * Lui…" (#180, INI-7): o nome numa linha própria tem a coluna toda. `period` não leva a vírgula.
 */
export function greetingParts(
  hour: number,
  name?: string,
): { period: string; name: string | null } {
  const trimmed = name?.trim() ?? "";
  return { period: periodOf(hour), name: trimmed === "" ? null : trimmed };
}
