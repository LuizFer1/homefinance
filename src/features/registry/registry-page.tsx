import { useState } from "preact/hooks";
import { isCompleteCard } from "../../domain/cards/card";
import { pendingCardGroups } from "../../domain/cards/migration";
import type { Ulid } from "../../domain/ids/ulid";
import type { AppState } from "../../domain/model/app-state";
import type { PaymentKind, PaymentMethod } from "../../domain/model/payment-method";
import type { Transaction, TransactionKind } from "../../domain/model/transaction";
import { categoryUsage } from "../../domain/projections/insights";
import { monthOf } from "../../domain/projections/periods";
import {
  listCategories,
  listCategoriesFor,
  listPaymentMethods,
} from "../../domain/projections/selectors";
import { offersCashback } from "../../domain/transactions/cashback";
import { NewCardButton, QuickCardSheet } from "../cards/quick-card-sheet";
import { Icon } from "../icons/icon";
import { ignoreHandled } from "../session/session";
import { Modal } from "../ui/modal";
import { PageHeader } from "../ui/page-header";
import { Segmented } from "../ui/segmented";
import { REGISTRY_COPY, RegistryFormModal, type RegistryRecord } from "./registry-form-modal";
import { RegistryList } from "./registry-list";
import { PAYMENT_KIND_LABELS, type RegistryEntity } from "./registry-wizard";
import type { RegistryStore } from "./store";

export interface RegistryPageProps {
  entity: RegistryEntity;
  state: AppState;
  /** Lançamentos visíveis, para a meta de uso no mês. */
  items: Transaction[];
  today: string;
  store: RegistryStore;
  onBack: () => void;
  /** Abre o ajuste dos cartões por completar. Sem ele, o aviso de migração não aparece. */
  onFixCards?: () => void;
}

const EMPTY_BY_KIND: Record<TransactionKind, string> = {
  expense: "Nenhuma categoria de despesa ainda.",
  income: "Nenhuma categoria de receita ainda.",
};

const INSTANT_KINDS: readonly PaymentKind[] = ["cash", "pix", "debit"];

function usageLabel(count: number): string {
  if (count === 0) return "Sem lançamentos no mês";
  return count === 1 ? "1 lançamento no mês" : `${count} lançamentos no mês`;
}

/**
 * Uma composição, duas instâncias.
 *
 * Categorias e formas de pagamento têm a mesma forma — nome, cor, ícone, CRUD,
 * tela de gestão. Construídas em telas separadas, a segunda seria uma cópia da
 * primeira, e a cópia é onde a divergência mora.
 *
 * A meta de uso no mês existe para a decisão de excluir: "Sem lançamentos no
 * mês" é o que diz que dá para apagar sem perder nada de vista.
 */
export function RegistryPage({
  entity,
  state,
  items,
  today,
  store,
  onBack,
  onFixCards,
}: RegistryPageProps) {
  const [editing, setEditing] = useState<RegistryRecord | null>(null);
  const [composing, setComposing] = useState(false);
  // Cadastro rápido de cartão: sheet à parte, sem tocar no estado do cadastro completo.
  const [quickCard, setQuickCard] = useState(false);
  // Despesa é o lado mais usado no dia a dia; a aba de receita existe para
  // achar Salário sem rolar a lista misturada.
  const [categoryTab, setCategoryTab] = useState<TransactionKind>("expense");

  const isPayment = entity === "paymentMethod";
  const list: RegistryRecord[] = isPayment
    ? listPaymentMethods(state)
    : listCategoriesFor(state, categoryTab);
  const copy = REGISTRY_COPY[entity];
  const emptyHint = isPayment ? copy.empty : EMPTY_BY_KIND[categoryTab];
  const modalOpen = composing || editing !== null;
  const usage = categoryUsage(items, monthOf(today), isPayment ? "paymentMethodId" : "categoryId");

  function closeModal() {
    setComposing(false);
    setEditing(null);
  }

  function handleDelete(id: Ulid) {
    closeModal();
    // A falha aparece pelo `session.error`; aqui só não deixa a rejeição solta.
    if (isPayment) void store.removePaymentMethod(id).catch(ignoreHandled);
    else void store.removeCategory(id).catch(ignoreHandled);
  }

  const credit = isPayment ? list.filter((item) => item.kind === "credit") : [];
  const others = isPayment ? list.filter((item) => item.kind !== "credit") : list;
  const metaOf = (item: RegistryRecord): string => {
    if (!isPayment) return usageLabel(usage[item.id] ?? 0);
    // Forma que liquida na hora (dinheiro, pix, débito) diz isso, como na prancha.
    const base = INSTANT_KINDS.includes(item.kind as PaymentKind)
      ? "Sai na hora"
      : (PAYMENT_KIND_LABELS[item.kind as PaymentKind] ?? "Outro");
    const card = item as PaymentMethod;
    // Ciclo curto da prancha ("fecha 5 · vence 12"); cartão por completar fica só em "Crédito".
    return item.kind === "credit" && isCompleteCard(card)
      ? `${base} · fecha ${card.closingDay} · vence ${card.dueDay}`
      : base;
  };
  const tagOf = (item: RegistryRecord) =>
    isPayment && offersCashback(item.kind, "expense") ? "cashback" : null;
  const pendingCards = pendingCardGroups(state).reduce(
    (sum, group) => sum + group.transactions.length,
    0,
  );

  return (
    <section aria-label={copy.title}>
      <PageHeader
        title={isPayment ? "Formas de pagamento" : "Categorias"}
        subtitle={`${isPayment ? listPaymentMethods(state).length : listCategories(state).length} cadastradas`}
        onBack={onBack}
        action={
          <button
            type="button"
            aria-label={`+ ${copy.create}`}
            onClick={() => setComposing(true)}
            class="hf-press grid size-11 shrink-0 place-items-center rounded-full bg-surface
              text-fg shadow-[var(--hf-card-ring)]"
          >
            <Icon name="plus" size={20} />
          </button>
        }
      />

      <div class="mt-2 flex flex-col gap-3">
        {/*
          Só categorias separam por lado do lançamento. Forma de pagamento não
          tem esse eixo — o `kind` dela é tipo (pix, crédito…), não receita/despesa.
        */}
        {!isPayment && (
          <Segmented
            name="category-tab"
            legend="Lado do lançamento"
            options={[
              {
                value: "expense",
                label: `Despesas (${listCategoriesFor(state, "expense").length})`,
              },
              {
                value: "income",
                label: `Receitas (${listCategoriesFor(state, "income").length})`,
              },
            ]}
            value={categoryTab}
            onChange={setCategoryTab}
          />
        )}

        {isPayment && pendingCards > 0 && onFixCards !== undefined && (
          <div
            data-testid="cards-pending"
            class="flex items-center gap-3 rounded-[20px] bg-accent-900 px-4 py-3.5 text-accent-200"
          >
            <Icon name="arrow-right" size={20} class="shrink-0" />
            <div class="min-w-0 flex-1">
              <p class="text-[15px] font-semibold">{pendingCards} sem cartão definido</p>
              <p class="text-[13px] opacity-85">
                Usam “Cartão de crédito” genérico, da versão antiga
              </p>
            </div>
            <button
              type="button"
              onClick={onFixCards}
              class="hf-press inline-flex h-9 shrink-0 items-center rounded-full bg-highlight px-3.5
                text-sm font-semibold text-on-highlight"
            >
              Migrar
            </button>
          </div>
        )}

        {isPayment ? (
          <>
            <h2 class="mx-1 mt-3 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
              Cartões de crédito
            </h2>
            <RegistryList
              items={credit}
              emptyHint={copy.empty}
              onEdit={setEditing}
              meta={metaOf}
              tag={tagOf}
              footer={<NewCardButton variant="row" onClick={() => setQuickCard(true)} />}
            />
            {others.length > 0 && (
              <>
                <h2 class="mx-1 mt-3 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">
                  Outras formas
                </h2>
                <RegistryList
                  items={others}
                  emptyHint={emptyHint}
                  onEdit={setEditing}
                  meta={metaOf}
                  tag={tagOf}
                />
              </>
            )}
            {list.length === 0 && <p class="mx-1 text-sm text-muted">{emptyHint}</p>}
            {list.length > 0 && (
              <p class="text-center text-xs text-muted">Toque numa forma para editar ou excluir.</p>
            )}
          </>
        ) : (
          <RegistryList
            items={list}
            emptyHint={emptyHint}
            onEdit={setEditing}
            meta={metaOf}
            tag={tagOf}
          />
        )}
      </div>

      <RegistryFormModal
        entity={entity}
        open={modalOpen}
        editing={editing}
        state={state}
        store={store}
        onClose={closeModal}
        onDelete={handleDelete}
      />

      {isPayment && (
        <Modal open={quickCard} title="Novo cartão de crédito" onClose={() => setQuickCard(false)}>
          {/* Montado só enquanto aberto: fechar descarta o que foi digitado. */}
          {quickCard && (
            <QuickCardSheet
              existingNames={list.map((item) => item.name)}
              onCreate={store.addPaymentMethod}
              onCreated={() => setQuickCard(false)}
              onCancel={() => setQuickCard(false)}
            />
          )}
        </Modal>
      )}
    </section>
  );
}
