import { normalizeDescription } from "../../domain/import/suggest-category";
import type { TransactionFilters } from "../../domain/projections/filter";
import { Icon } from "../icons/icon";
import { Button } from "../ui/button";

function activeCount(filters: TransactionFilters): number {
  return (
    Number(filters.kind !== null) +
    Number(filters.categoryId !== null) +
    Number(filters.paymentMethodId !== null) +
    Number(filters.userId !== null)
  );
}

/** O que esvaziou a lista: a busca, os filtros ou os dois. Cada causa tem seu texto e seu botão. */
function causeOf(filters: TransactionFilters): "search" | "filters" | "both" {
  const searching = normalizeDescription(filters.query) !== "";
  const filtering = activeCount(filters) > 0;
  if (searching && filtering) return "both";
  return searching ? "search" : "filters";
}

/**
 * Recorte sem resultado: não é "nenhum lançamento ainda". A mensagem diz o que esvaziou a lista
 * (a busca não é um "filtro" para quem só digitou), e o botão desfaz só essa causa.
 */
export function NothingFound({
  filters,
  where,
  onClear,
}: {
  filters: TransactionFilters;
  /** Onde se procurou, quando não foi em tudo ("em dezembro"): sem isso, parece que não existe. */
  where?: string;
  onClear: (cause: "search" | "filters" | "both") => void;
}) {
  const cause = causeOf(filters);
  const term = filters.query.trim();
  const what =
    cause === "search"
      ? `Nada com “${term}”`
      : cause === "both"
        ? `Nada com “${term}” e esses filtros`
        : "Nada com esses filtros";
  const title = where === undefined ? what : `${what} ${where}`;
  const action =
    cause === "search"
      ? "Limpar busca"
      : cause === "both"
        ? "Limpar busca e filtros"
        : "Limpar filtros";

  return (
    <section
      aria-label="Nada encontrado"
      class="mt-4 flex flex-col items-center gap-2.5 rounded-3xl border-[1.5px] border-dashed
        border-divider px-5 py-8 text-center"
    >
      <span
        aria-hidden="true"
        class="grid size-14 place-items-center rounded-full bg-surface-2 text-muted"
      >
        <Icon name={cause === "search" ? "magnifying-glass" : "funnel"} size={24} />
      </span>
      <h2 class="max-w-full text-[17px] font-bold break-words">{title}</h2>
      <p class="text-sm text-muted">
        {cause === "search" ? "Tente outro termo." : "Tente outro termo ou tire um dos filtros."}
      </p>
      <Button variant="secondary" class="mt-1" onClick={() => onClear(cause)}>
        {action}
      </Button>
    </section>
  );
}
