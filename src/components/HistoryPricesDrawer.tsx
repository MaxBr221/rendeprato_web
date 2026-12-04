import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  History,
  Pencil,
  RotateCcw,
  Share2,
  ShoppingBasket,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { ApiError } from '../lib/api-client';
import { useFoodsQuery } from '../lib/api-hooks';
import {
  GOAL_METADATA,
  formatBrl,
  formatCalories,
  formatDecimal1,
  formatGrams,
  formatPriceForInput,
  parseCustomPriceInput,
} from '../lib/format';
import type {
  UserFoodPriceResponse,
  WeeklyPlanDetailResponse,
  WeeklyPlanSummaryResponse,
} from '../types/api';
import { ApiErrorAlert, LoadingCardsSkeleton } from './ApiFeedback';

export type HistoryPricesDrawerTab = 'history' | 'prices';

interface HistoryPricesDrawerProps {
  isOpen: boolean;
  activeTab: HistoryPricesDrawerTab;
  onChangeTab: (tab: HistoryPricesDrawerTab) => void;
  onClose: () => void;
  isAuthenticated: boolean;
  onRequestAuth: (reason: string) => void;
  hasUnsavedLocalBasket: boolean;
  summaries: WeeklyPlanSummaryResponse[];
  isLoadingHistory: boolean;
  selectedDetail: WeeklyPlanDetailResponse | null;
  loadingDetailPlanId: number | null;
  busyPlanId: number | null;
  drawerError: ApiError | null;
  onRefreshHistory: () => void;
  onRetryDrawerAction: () => void;
  onInspectPlan: (planId: number) => void;
  onOpenPlanInMarket: (planId: number) => Promise<boolean>;
  onDuplicatePlan: (planId: number) => Promise<boolean>;
  onDeletePlan: (planId: number) => Promise<boolean>;
  onSharePlan?: (planId: number) => void;
  customPricesBrl: Record<number, number>;
  remotePriceDetails: UserFoodPriceResponse[];
  isSyncingPrices: boolean;
  pricesSyncError: ApiError | null;
  onSetCustomPrice: (foodId: number, priceBrl: number) => void;
  onRemoveCustomPrice: (foodId: number) => void;
  onClearAllPrices: () => void;
  onRetrySyncPrices: () => void;
}

interface PriceEntryViewModel {
  foodId: number;
  foodName: string;
  unitLabel: string;
  defaultPriceBrl: number | null;
  customPriceBrl: number;
}

/**
 * Painel unificado de Histórico de Cestas (BACK-007) e Meus Preços do Bairro (BACK-004),
 * preservando a navegação mobile enxuta em 3 abas principais.
 */
export function HistoryPricesDrawer({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  isAuthenticated,
  onRequestAuth,
  hasUnsavedLocalBasket,
  summaries,
  isLoadingHistory,
  selectedDetail,
  loadingDetailPlanId,
  busyPlanId,
  drawerError,
  onRefreshHistory,
  onRetryDrawerAction,
  onInspectPlan,
  onOpenPlanInMarket,
  onDuplicatePlan,
  onDeletePlan,
  onSharePlan,
  customPricesBrl,
  remotePriceDetails,
  isSyncingPrices,
  pricesSyncError,
  onSetCustomPrice,
  onRemoveCustomPrice,
  onClearAllPrices,
  onRetrySyncPrices,
}: HistoryPricesDrawerProps) {
  const [pendingOverwriteAction, setPendingOverwriteAction] = useState<{
    type: 'open' | 'duplicate';
    planId: number;
  } | null>(null);
  const [pendingDeletePlanId, setPendingDeletePlanId] = useState<number | null>(null);
  const [editingPriceFoodId, setEditingPriceFoodId] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [priceDraftError, setPriceDraftError] = useState<string | null>(null);
  const [confirmClearAllPrices, setConfirmClearAllPrices] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const foodsQuery = useFoodsQuery(
    undefined,
    undefined,
    isOpen && activeTab === 'prices'
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setPendingOverwriteAction(null);
    setPendingDeletePlanId(null);
    setEditingPriceFoodId(null);
    setPriceDraftError(null);
    setConfirmClearAllPrices(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const priceEntries = useMemo<PriceEntryViewModel[]>(() => {
    const foodsById = new Map(
      (foodsQuery.data ?? []).map((food) => [food.id, food])
    );
    const remoteById = new Map(
      remotePriceDetails.map((detail) => [detail.foodId, detail])
    );

    return Object.entries(customPricesBrl)
      .map(([foodIdRaw, customPriceBrl]) => {
        const foodId = Number(foodIdRaw);
        if (
          !Number.isInteger(foodId) ||
          foodId <= 0 ||
          typeof customPriceBrl !== 'number' ||
          !Number.isFinite(customPriceBrl) ||
          customPriceBrl <= 0
        ) {
          return null;
        }
        const remote = remoteById.get(foodId);
        const food = foodsById.get(foodId);
        return {
          foodId,
          foodName: remote?.foodName ?? food?.name ?? `Alimento #${foodId}`,
          unitLabel: remote?.unitLabel ?? food?.unitLabel ?? 'unidade',
          defaultPriceBrl: remote?.defaultPriceBrl ?? food?.defaultPriceBrl ?? null,
          customPriceBrl,
        };
      })
      .filter((entry): entry is PriceEntryViewModel => entry !== null)
      .sort((a, b) => a.foodName.localeCompare(b.foodName, 'pt-BR'));
  }, [customPricesBrl, remotePriceDetails, foodsQuery.data]);

  if (!isOpen) {
    return null;
  }

  function handlePlanActivation(type: 'open' | 'duplicate', planId: number) {
    if (hasUnsavedLocalBasket) {
      setPendingOverwriteAction({ type, planId });
      return;
    }
    if (type === 'duplicate') {
      void onDuplicatePlan(planId);
    } else {
      void onOpenPlanInMarket(planId);
    }
  }

  function handleConfirmOverwrite() {
    if (!pendingOverwriteAction) {
      return;
    }
    const { type, planId } = pendingOverwriteAction;
    setPendingOverwriteAction(null);
    if (type === 'duplicate') {
      void onDuplicatePlan(planId);
    } else {
      void onOpenPlanInMarket(planId);
    }
  }

  function startEditPrice(entry: PriceEntryViewModel) {
    setEditingPriceFoodId(entry.foodId);
    setPriceDraft(formatPriceForInput(entry.customPriceBrl));
    setPriceDraftError(null);
  }

  function savePriceEdit(foodId: number) {
    const parsed = parseCustomPriceInput(priceDraft);
    if (parsed === null) {
      setPriceDraftError('Informe um preço entre R$ 0,01 e R$ 5.000,00.');
      return;
    }
    onSetCustomPrice(foodId, parsed);
    setEditingPriceFoodId(null);
    setPriceDraftError(null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-prices-drawer-title"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="border-b border-stone-200 px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                  <History className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2
                  id="history-prices-drawer-title"
                  className="text-base font-bold text-stone-900 sm:text-lg"
                >
                  Histórico &amp; Meus Preços
                </h2>
              </div>
              <p className="mt-1 text-xs text-stone-600">
                Repita compras de semanas anteriores e gerencie seus Preços de Prateleira do
                bairro.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar histórico e preços"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 text-stone-600 transition hover:bg-stone-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            role="group"
            aria-label="Seções do painel"
            className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1"
          >
            <button
              type="button"
              aria-pressed={activeTab === 'history'}
              onClick={() => {
                onChangeTab('history');
                if (isAuthenticated) {
                  onRefreshHistory();
                }
              }}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'history'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Minhas Semanas
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'prices'}
              onClick={() => onChangeTab('prices')}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'prices'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              Meus Preços do Bairro ({priceEntries.length})
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {activeTab === 'history' && (
            <>
              {!isAuthenticated ? (
                <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-950">
                  <p className="text-sm font-bold">Histórico disponível na conta</p>
                  <p className="mt-1 leading-relaxed">
                    Entre ou crie sua conta gratuita para salvar suas Cestas Semanais, consultar
                    semanas passadas e duplicar uma compra com 1 clique.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestAuth(
                        'Entre ou crie sua conta para consultar e duplicar seu histórico de semanas.'
                      )
                    }
                    className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Entrar para ver histórico
                  </button>
                </section>
              ) : (
                <>
                  {drawerError && (
                    <ApiErrorAlert
                      error={drawerError}
                      onRetry={onRetryDrawerAction}
                      contextLabel="consultar ou atualizar seu histórico de semanas"
                    />
                  )}

                  {isLoadingHistory && summaries.length === 0 && (
                    <LoadingCardsSkeleton count={2} />
                  )}

                  {!isLoadingHistory && !drawerError && summaries.length === 0 && (
                    <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-xs text-stone-600">
                      <ShoppingBasket
                        className="mx-auto h-7 w-7 text-stone-400"
                        aria-hidden="true"
                      />
                      <p className="mt-2 font-bold text-stone-800">
                        Nenhum Plano Semanal salvo ainda
                      </p>
                      <p className="mt-1">
                        Monte uma Cesta Semanal e toque em{' '}
                        <strong>Salvar semana na conta</strong> no resumo da compra.
                      </p>
                    </div>
                  )}

                  <div className="space-y-3">
                    {summaries.map((plan) => {
                      const isExpanded = selectedDetail?.id === plan.id;
                      const isLoadingThisDetail = loadingDetailPlanId === plan.id;
                      const isBusy = busyPlanId === plan.id;
                      const isCompleted = plan.status === 'COMPLETED';
                      const goalLabel = GOAL_METADATA[plan.goal]?.label ?? plan.goal;
                      const confirmingThisOverwrite =
                        pendingOverwriteAction?.planId === plan.id;
                      const confirmingDelete = pendingDeletePlanId === plan.id;

                      return (
                        <article
                          key={plan.id}
                          className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3 className="text-sm font-bold text-stone-900">
                                  {plan.title}
                                </h3>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isCompleted
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-amber-100 text-amber-950'
                                  }`}
                                >
                                  {isCompleted ? 'Concluída' : 'Ativa'}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-stone-600">
                                {goalLabel} • {formatBrl(plan.estimatedTotalBrl)} de{' '}
                                {formatBrl(plan.weeklyBudgetBrl)} •{' '}
                                {plan.checkedItemsCount}/{plan.totalItemsCount} no carrinho
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Ocultar detalhes (${plan.title})`
                                  : `Ver detalhes (${plan.title})`
                              }
                              onClick={() => onInspectPlan(plan.id)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-100 disabled:opacity-60"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              {isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Abrir no Modo Mercado (${plan.title})`}
                              onClick={() => handlePlanActivation('open', plan.id)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
                            >
                              <ShoppingBasket
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Abrir no Modo Mercado
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Duplicar compra da semana (${plan.title})`}
                              onClick={() => handlePlanActivation('duplicate', plan.id)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Duplicar compra da semana
                            </button>

                            {onSharePlan && (
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-label={`Compartilhar / Exportar (${plan.title})`}
                                onClick={() => onSharePlan(plan.id)}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-60"
                              >
                                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Compartilhar / Exportar
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Excluir semana (${plan.title})`}
                              onClick={() => setPendingDeletePlanId(plan.id)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Excluir semana
                            </button>
                          </div>

                          {confirmingThisOverwrite && (
                            <div
                              role="status"
                              className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
                            >
                              <p className="font-semibold">
                                Você tem uma Cesta Semanal local ainda não salva na conta.
                                Substituir pela semana selecionada?
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={handleConfirmOverwrite}
                                  className="inline-flex min-h-9 items-center rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-950"
                                >
                                  {pendingOverwriteAction?.type === 'duplicate'
                                    ? 'Confirmar e duplicar'
                                    : 'Confirmar e abrir'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingOverwriteAction(null)}
                                  className="inline-flex min-h-9 items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}

                          {confirmingDelete && (
                            <div
                              role="status"
                              className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-950"
                            >
                              <p className="font-semibold">
                                Excluir permanentemente &ldquo;{plan.title}&rdquo; do
                                histórico?
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPendingDeletePlanId(null);
                                    void onDeletePlan(plan.id);
                                  }}
                                  className="inline-flex min-h-9 items-center rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
                                >
                                  Confirmar exclusão
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeletePlanId(null)}
                                  className="inline-flex min-h-9 items-center rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}

                          {isLoadingThisDetail && (
                            <p className="mt-3 text-xs text-stone-500">
                              Carregando detalhes da semana...
                            </p>
                          )}

                          {isExpanded && !isLoadingThisDetail && selectedDetail && (
                            <div className="mt-3 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
                              <div className="flex flex-wrap gap-2 font-semibold text-stone-900">
                                <span>
                                  Meta: {formatGrams(selectedDetail.targetDailyProteinGrams)}{' '}
                                  proteína/dia
                                </span>
                                <span>•</span>
                                <span>
                                  Estimado: {formatDecimal1(selectedDetail.estimatedDailyProteinGrams)}g
                                  prot ({formatCalories(selectedDetail.estimatedDailyCalories)})
                                </span>
                              </div>
                              <ul className="space-y-1">
                                {selectedDetail.items.map((item) => (
                                  <li
                                    key={item.id}
                                    className="flex items-center justify-between gap-2"
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      {item.checked && (
                                        <Check
                                          className="h-3 w-3 text-emerald-700"
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>
                                        {item.quantity}x {item.name}
                                      </span>
                                    </span>
                                    <span className="font-semibold text-stone-900">
                                      {formatBrl(item.totalPriceBrl)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {activeTab === 'prices' && (
            <>
              {!isAuthenticated && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
                  <span>Preços do bairro salvos apenas neste aparelho.</span>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestAuth(
                        'Entre ou crie sua conta gratuita para sincronizar seus Preços de Prateleira do bairro.'
                      )
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 font-bold text-white transition hover:bg-emerald-800"
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Entrar para sincronizar na nuvem
                  </button>
                </div>
              )}

              {pricesSyncError && (
                <ApiErrorAlert
                  error={pricesSyncError}
                  onRetry={onRetrySyncPrices}
                  contextLabel="sincronizar seus Preços do Bairro"
                />
              )}

              {foodsQuery.isError && (
                <ApiErrorAlert
                  error={foodsQuery.error}
                  onRetry={() => void foodsQuery.refetch()}
                  contextLabel="carregar os nomes de referência do catálogo"
                />
              )}

              {foodsQuery.isLoading && priceEntries.length > 0 && (
                <p role="status" className="text-xs text-stone-500">
                  Carregando nomes e preços de referência do catálogo...
                </p>
              )}

              {priceEntries.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-xs text-stone-600">
                  <Tag className="mx-auto h-7 w-7 text-stone-400" aria-hidden="true" />
                  <p className="mt-2 font-bold text-stone-800">
                    Nenhum Preço de Prateleira personalizado
                  </p>
                  <p className="mt-1">
                    Ajuste valores encontrados no mercado diretamente no Modo Mercado ou no
                    Catálogo para montar seus preços regionais.
                  </p>
                </div>
              ) : (
                <>
                  <ul className="space-y-2.5">
                    {priceEntries.map((entry) => {
                      const isEditing = editingPriceFoodId === entry.foodId;
                      return (
                        <li
                          key={entry.foodId}
                          className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-2xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-stone-900">
                                {entry.foodName}
                              </p>
                              <p className="text-[11px] text-stone-500">{entry.unitLabel}</p>
                            </div>
                            <div className="text-right text-xs">
                              <p className="font-extrabold text-emerald-800">
                                Meu preço: {formatBrl(entry.customPriceBrl)}
                              </p>
                              {entry.defaultPriceBrl !== null && (
                                <p className="text-[11px] text-stone-500">
                                  Referência: {formatBrl(entry.defaultPriceBrl)}
                                </p>
                              )}
                            </div>
                          </div>

                          {!isEditing ? (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={isSyncingPrices}
                                aria-label={`Editar preço de ${entry.foodName}`}
                                onClick={() => startEditPrice(entry)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-60"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Editar preço
                              </button>
                              <button
                                type="button"
                                disabled={isSyncingPrices}
                                aria-label={`Remover preço de ${entry.foodName}`}
                                onClick={() => onRemoveCustomPrice(entry.foodId)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                Remover
                              </button>
                            </div>
                          ) : (
                            <div className="mt-2.5 space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label={`Novo preço do bairro para ${entry.foodName}`}
                                  value={priceDraft}
                                  onChange={(e) => {
                                    setPriceDraft(e.target.value);
                                    if (priceDraftError) setPriceDraftError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      savePriceEdit(entry.foodId);
                                    }
                                  }}
                                  className="w-28 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-900 outline-none focus:border-emerald-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => savePriceEdit(entry.foodId)}
                                  className="min-h-9 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                                >
                                  Salvar preço
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPriceFoodId(null);
                                    setPriceDraftError(null);
                                  }}
                                  className="min-h-9 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
                                >
                                  Cancelar
                                </button>
                              </div>
                              {priceDraftError && (
                                <p className="text-xs font-medium text-rose-700">
                                  {priceDraftError}
                                </p>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  <div className="border-t border-stone-200 pt-3">
                    {!confirmClearAllPrices ? (
                      <button
                        type="button"
                        disabled={isSyncingPrices}
                        onClick={() => setConfirmClearAllPrices(true)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Limpar todos os preços
                      </button>
                    ) : (
                      <div
                        role="status"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-950"
                      >
                        <span className="font-semibold">
                          Restaurar todos para os preços de referência?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmClearAllPrices(false);
                              onClearAllPrices();
                            }}
                            className="min-h-9 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
                          >
                            Confirmar limpeza
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearAllPrices(false)}
                            className="min-h-9 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
