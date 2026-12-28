import { normalizeDescription } from "../../domain/import/suggest-category";
import {
  HELP_STRUCTURE,
  HELP_TEXT_PT,
  HELP_TOPIC_LABELS_PT,
  type HelpEntryShape,
  type HelpText,
  type HelpTopic,
} from "./content";
import { plainText } from "./plain-text";

const MOVED_ID = "start-moved";

export interface HelpEntry extends HelpEntryShape, HelpText {
  /** Pergunta, resposta e tema já normalizados: a busca vira `includes`, sem refazer o trabalho a cada tecla. */
  haystack: string;
  /** Só a pergunta normalizada, para ela pesar mais que o corpo. */
  title: string;
}

/**
 * Junta estrutura e texto. Uma chave sem texto (o dicionário de um idioma novo
 * ainda incompleto) é pulada em vez de quebrar a tela inteira.
 */
export function buildHelpEntries(
  structure: readonly HelpEntryShape[] = HELP_STRUCTURE,
  text: Record<string, HelpText> = HELP_TEXT_PT,
  topicLabels: Record<HelpTopic, string> = HELP_TOPIC_LABELS_PT,
): HelpEntry[] {
  const entries: HelpEntry[] = [];
  for (const shape of structure) {
    const copy = text[shape.id];
    if (copy === undefined) continue;
    entries.push({
      ...shape,
      ...copy,
      title: normalizeDescription(copy.question),
      haystack: normalizeDescription(
        plainText(
          `${copy.question} ${copy.answer.join(" ")} ${stepWords(copy.steps).join(" ")} ${topicLabels[shape.topic]}`,
        ),
      ),
    });
  }
  return entries;
}

/**
 * Busca sem acento nem caixa, no texto inteiro. Todas as palavras da consulta
 * precisam aparecer (E, em qualquer ordem): "reserva retirar" acha a resposta
 * que fala das duas coisas, mesmo em frases diferentes.
 *
 * A consulta passa por `normalizeDescription`, o mesmo que o resto do app usa
 * para comparar texto, então "Alimentação" e "ALIMENTACAO" são a mesma coisa.
 * Resultado: perguntas que casam no título primeiro, depois as do corpo, cada
 * grupo na ordem do conteúdo. Consulta vazia devolve tudo.
 *
 * O artigo do que mudou de lugar cita o nome de quase tudo: fica por último, senão quem busca
 * "exportar" acharia primeiro onde o botão foi parar, e não como se exporta.
 */
export function searchHelp(entries: readonly HelpEntry[], query: string): HelpEntry[] {
  const terms = normalizeDescription(query).split(" ").filter(Boolean);
  if (terms.length === 0) return [...entries];
  const hits = entries.filter((entry) => terms.every((term) => entry.haystack.includes(term)));
  const rank = (entry: HelpEntry) => {
    // Sem o "s" final: "faturas" acha a pergunta que diz "fatura".
    if (terms.every((term) => entry.title.includes(term.replace(/S$/, "")))) return 0;
    return entry.id === MOVED_ID ? 2 : 1;
  };
  return hits.sort((a, b) => rank(a) - rank(b));
}

const WORDS_PER_MINUTE = 200;

function stepWords(steps: HelpText["steps"]): string[] {
  return (steps ?? []).flatMap((step) => [step.title, step.detail ?? ""]);
}

/**
 * Minutos de leitura: palavras do artigo ÷ 200, arredondado para cima, no
 * mínimo 1. Com variantes conta a maior das duas, que é o que a pessoa lê.
 */
export function readMinutes(entry: HelpEntry): number {
  const count = (parts: readonly string[]) =>
    plainText(parts.join(" ")).split(/\s+/).filter(Boolean).length;
  const variantWords = Object.values(entry.variants ?? {}).map((steps) => count(stepWords(steps)));
  const words = count(entry.answer) + Math.max(count(stepWords(entry.steps)), ...variantWords, 0);
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/**
 * Até 3 artigos para o "Talvez ajude" do "Não": primeiro os do mesmo tema, depois
 * as sugestões fixas e por fim os demais. Um tema com um artigo só (Resumo)
 * ficaria sem nada embaixo do título.
 */
export function relatedEntries(
  entries: readonly HelpEntry[],
  entry: HelpEntry,
  suggestions: readonly string[] = [],
): HelpEntry[] {
  const others = entries.filter((other) => other.id !== entry.id);
  const suggested = suggestions.flatMap((id) => others.filter((other) => other.id === id));
  const ordered = [
    ...others.filter((other) => other.topic === entry.topic),
    ...suggested,
    ...others,
  ];
  return [...new Set(ordered)].slice(0, 3);
}
