import { useEffect, useMemo, useState } from 'react';
import {
  Apple,
  ArrowLeftRight,
  Beef,
  Check,
  Eraser,
  Milk,
  Package,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShoppingBasket,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  formatBrl,
  formatCalories,
  formatDecimal1,
  formatMarketSection,
  formatPriceForInput,
  getMarketSectionOrder,
  parseCustomPriceInput,
} from '../lib/format';
import {
  mergePricesWithFlyerOffers,
  toPromotionalFoodIds,
} from '../lib/flyer';
import type { ApiError } from '../lib/api-client';
import type { BasketSubstitutionRecord } from '../lib/substitutions';
import type {
  FoodSubstitutionOptionResponse,
  GoalType,
  ShoppingBasketItemResponse,
} from '../types/api';
import { ApiErrorAlert } from './ApiFeedback';
import { SavedPricesNotice, SavePricesButton } from './SavePricesControl';
import { SubstitutionPanel } from './SubstitutionPanel';

interface MarketModeListProps {
  items: ShoppingBasketItemResponse[];
  checkedFoodIds: number[];
  onToggleChecked: (foodId: number) => void;
  onClearChecked: () => void;
  customPricesBrl: Record<number, number>;
  lastSimulatedCustomPrices: Record<number, number>;
  onSetCustomPrice: (foodId: number, price: number) => void;
  onRemoveCustomPrice: (foodId: number) => void;
  onRecalculate: () => void;
  isRecalculating: boolean;
  goal: GoalType;
  excludedTags: string[];
  appliedSubstitutions?: BasketSubstitutionRecord[];
  onApplySubstitution: (
    sourceFoodId: number,
    option: FoodSubstitutionOptionResponse
  ) => void;
  onUndoSubstitution?: (recordId: string) => void;
  isAuthenticated?: boolean;
  isSyncingPrices?: boolean;
  pricesSyncError?: ApiError | null;
  pricesSyncedVisible?: boolean;
  onSyncPricesNow?: () => Promise<boolean> | void;
  onOpenNeighborhoodPrices?: () => void;
  onRequestAuthToSavePrices?: () => void;
  isCompletedPlan?: boolean;
  isUpdatingPlanStatus?: boolean;
  onReopenCompletedPlan?: () => void;
  flyerOffers?: Record<number, number>;
  onClearFlyerOffers?: () => void;
}

function arePriceMapsEqual(a: Record<number, number>, b: Record<number, number>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every((key) => a[Number(key)] === b[Number(key)]);
}

function getSectionDomId(sectionLabel: string): string {
  return `setor-${sectionLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;
}

function SectionIcon({ section }: { section: string }) {
  const normalized = formatMarketSection(section);
  switch (normalized) {
    case 'Açougue e Ovos':
      return <Beef className="h-4 w-4 text-rose-700" aria-hidden="true" />;
    case 'Hortifruti':
      return <Apple className="h-4 w-4 text-emerald-700" aria-hidden="true" />;
    case 'Laticínios':
      return <Milk className="h-4 w-4 text-sky-700" aria-hidden="true" />;
    default:
      return <Package className="h-4 w-4 text-amber-700" aria-hidden="true" />;
  }
}

export function MarketModeList({
  items,
  checkedFoodIds,
  onToggleChecked,
  onClearChecked,
  customPricesBrl,
  lastSimulatedCustomPrices,
  onSetCustomPrice,
  onRemoveCustomPrice,
  onRecalculate,
  isRecalculating,
  goal,
  excludedTags,
  appliedSubstitutions = [],
  onApplySubstitution,
  onUndoSubstitution,
  isAuthenticated = false,
  isSyncingPrices = false,
  pricesSyncError = null,
  pricesSyncedVisible = false,
  onSyncPricesNow,
  onOpenNeighborhoodPrices,
  onRequestAuthToSavePrices,
  isCompletedPlan = false,
  isUpdatingPlanStatus = false,
  onReopenCompletedPlan,
  flyerOffers = {},
  onClearFlyerOffers,
}: MarketModeListProps) {
  const [editingFoodId, setEditingFoodId] = useState<number | null>(null);
  const [swappingFoodId, setSwappingFoodId] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [priceDraftError, setPriceDraftError] = useState<string | null>(null);
  const [hideChecked, setHideChecked] = useState(false);
  const [pendingScrollDomId, setPendingScrollDomId] = useState<string | null>(null);

  const activeEditingFoodId = isCompletedPlan ? null : editingFoodId;
  const activeSwappingFoodId = isCompletedPlan ? null : swappingFoodId;

  const checkedSet = useMemo(() => new Set(checkedFoodIds), [checkedFoodIds]);

  const groupedSections = useMemo(() => {
    const groups = new Map<string, ShoppingBasketItemResponse[]>();

    for (const item of items) {
      const displaySection = formatMarketSection(item.marketSection);
      const list = groups.get(displaySection) ?? [];
      list.push(item);
      groups.set(displaySection, list);
    }

    return Array.from(groups.entries())
      .map(([sectionLabel, sectionItems]) => ({
        sectionLabel,
        domId: getSectionDomId(sectionLabel),
        order: getMarketSectionOrder(sectionLabel),
        items: sectionItems,
        remainingCount: sectionItems.filter((item) => !checkedSet.has(item.foodId)).length,
        subtotalBrl: sectionItems.reduce((sum, item) => sum + item.totalPriceBrl, 0),
      }))
      .sort((a, b) => a.order - b.order || a.sectionLabel.localeCompare(b.sectionLabel));
  }, [items, checkedSet]);

  const checkedInBasketCount = items.filter((item) => checkedSet.has(item.foodId)).length;
  const progressPct =
    items.length > 0 ? Math.round((checkedInBasketCount / items.length) * 100) : 0;

  const effectiveCustomPricesBrl = useMemo(
    () => mergePricesWithFlyerOffers(customPricesBrl, flyerOffers),
    [customPricesBrl, flyerOffers]
  );
  const flyerFoodIdSet = useMemo(
    () => new Set(toPromotionalFoodIds(flyerOffers)),
    [flyerOffers]
  );

  const hasPendingPriceChanges = !arePriceMapsEqual(
    effectiveCustomPricesBrl,
    lastSimulatedCustomPrices
  );
  const customPricesCount = Object.keys(customPricesBrl).length;

  useEffect(() => {
    if (!pendingScrollDomId) {
      return;
    }
    const element = document.getElementById(pendingScrollDomId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setPendingScrollDomId(null);
    }
  }, [pendingScrollDomId, hideChecked]);

  function jumpToSection(domId: string) {
    const targetGroup = groupedSections.find((group) => group.domId === domId);
    if (hideChecked && targetGroup && targetGroup.remainingCount === 0) {
      setHideChecked(false);
      setPendingScrollDomId(domId);
      return;
    }
    const element = document.getElementById(domId);
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openPriceEditor(item: ShoppingBasketItemResponse) {
    const initialPrice = effectiveCustomPricesBrl[item.foodId] ?? item.unitPriceBrl;
    setEditingFoodId(item.foodId);
    setPriceDraft(formatPriceForInput(initialPrice));
    setPriceDraftError(null);
  }

  function savePriceEditor(foodId: number) {
    const parsed = parseCustomPriceInput(priceDraft);
    if (parsed === null) {
      setPriceDraftError('Informe um preço entre R$ 0,01 e R$ 5.000,00.');
      return;
    }
    onSetCustomPrice(foodId, parsed);
    setEditingFoodId(null);
    setPriceDraftError(null);
  }

  return (
    <section aria-label="Modo Mercado - Lista de compras por setor" className="space-y-4">
      {/* Cabeçalho Modo Mercado */}
      <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
                Modo Mercado
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600 sm:text-sm">
              Toque em qualquer item para marcar com uma mão e ajuste preços de prateleira na hora.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {checkedInBasketCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setHideChecked((prev) => !prev)}
                  className="min-h-10 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                >
                  {hideChecked ? 'Mostrar marcados' : 'Ocultar marcados'}
                </button>
                <button
                  type="button"
                  disabled={isCompletedPlan}
                  onClick={onClearChecked}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  Limpar carrinho
                </button>
              </>
            )}
          </div>
        </div>

        {/* Barra de progresso do carrinho */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-stone-700">
            <span>
              No carrinho: {checkedInBasketCount} de {items.length} itens
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Ofertas de Encarte ativas na simulação */}
        {flyerFoodIdSet.size > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
            <span>
              <strong>
                {flyerFoodIdSet.size}{' '}
                {flyerFoodIdSet.size === 1
                  ? 'Oferta de Encarte ativa'
                  : 'Ofertas de Encarte ativas'}
              </strong>{' '}
              aplicadas na simulação atual sem alterar seus Preços de Prateleira da conta.
            </span>
            {onClearFlyerOffers && (
              <button
                type="button"
                disabled={isCompletedPlan}
                onClick={onClearFlyerOffers}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Limpar Ofertas de Encarte
              </button>
            )}
          </div>
        )}

        {/* Ação de recálculo com Preços de Prateleira */}
        {(hasPendingPriceChanges || customPricesCount > 0) && (
          <div
            className={`mt-4 flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
              hasPendingPriceChanges
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
            }`}
          >
            <div className="text-xs leading-relaxed">
              {hasPendingPriceChanges ? (
                <>
                  <strong className="font-bold">Preços de prateleira alterados:</strong> toque
                  para recalcular a cesta otimizada com seus novos valores.
                </>
              ) : (
                <>
                  Cesta já calculada com <strong>{customPricesCount}</strong>{' '}
                  {customPricesCount === 1 ? 'preço personalizado' : 'preços personalizados'}.
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {customPricesCount > 0 && (
                <SavePricesButton
                  isAuthenticated={isAuthenticated}
                  isSyncing={isSyncingPrices}
                  onRequestAuth={onRequestAuthToSavePrices}
                  onSyncPrices={onSyncPricesNow}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 transition hover:bg-stone-100 disabled:opacity-60"
                />
              )}
              {onOpenNeighborhoodPrices && customPricesCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenNeighborhoodPrices}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 transition hover:bg-stone-100"
                >
                  Gerenciar meus preços
                </button>
              )}

              <button
                type="button"
                onClick={onRecalculate}
                disabled={isRecalculating || isCompletedPlan}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRecalculating ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {isRecalculating
                  ? 'Recalculando...'
                  : 'Recalcular cesta com novos preços'}
              </button>
            </div>
          </div>
        )}

        {pricesSyncError && (
          <div className="mt-3">
            <ApiErrorAlert
              error={pricesSyncError}
              onRetry={onSyncPricesNow ? () => void onSyncPricesNow() : undefined}
              contextLabel="sincronizar seus Preços de Prateleira"
            />
          </div>
        )}

        <SavedPricesNotice
          visible={pricesSyncedVisible && customPricesCount > 0}
          isAuthenticated={isAuthenticated}
          className="mt-2 text-xs font-medium text-emerald-800"
        />

        {isCompletedPlan && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
          >
            <span>
              <strong>Plano Semanal concluído</strong> — reabra a semana para marcar itens ou
              editar preços no carrinho.
            </span>
            {onReopenCompletedPlan && (
              <button
                type="button"
                disabled={isUpdatingPlanStatus}
                onClick={onReopenCompletedPlan}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-amber-950 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reabrir semana
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pílulas horizontais fixas de salto rápido por Setor do Mercado */}
      {groupedSections.length > 0 && (
        <nav
          aria-label="Atalhos por setor do mercado"
          className="sticky top-[65px] z-20 -mx-4 overflow-x-auto border-y border-stone-200/80 bg-stone-50/95 px-4 py-2 backdrop-blur-md sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/95 sm:px-3"
        >
          <div className="flex items-center gap-2">
            {groupedSections.map((group) => {
              const sectionDone = group.remainingCount === 0;
              return (
                <button
                  key={group.domId}
                  type="button"
                  onClick={() => jumpToSection(group.domId)}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    sectionDone
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-stone-200 bg-white text-stone-800 shadow-2xs hover:bg-stone-50'
                  }`}
                >
                  <SectionIcon section={group.sectionLabel} />
                  <span>{group.sectionLabel}</span>
                  <span
                    className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      sectionDone
                        ? 'bg-emerald-700 text-white'
                        : 'bg-stone-200 text-stone-800'
                    }`}
                  >
                    {sectionDone ? '✓' : group.remainingCount}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Grupos por setor do mercado */}
      <div className="space-y-4">
        {groupedSections.map((group) => {
          const visibleItems = hideChecked
            ? group.items.filter((item) => !checkedSet.has(item.foodId))
            : group.items;

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <div
              id={group.domId}
              key={group.sectionLabel}
              className="scroll-mt-32 overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-100 bg-stone-50/80 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2">
                  <SectionIcon section={group.sectionLabel} />
                  <h3 className="text-sm font-bold text-stone-900 sm:text-base">
                    {group.sectionLabel}
                  </h3>
                  <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    {group.items.length}
                  </span>
                </div>
                <span className="text-xs font-semibold text-stone-600">
                  Subtotal: {formatBrl(group.subtotalBrl)}
                </span>
              </div>

              <ul className="divide-y divide-stone-100">
                {visibleItems.map((item) => {
                  const isChecked = checkedSet.has(item.foodId);
                  const customPrice = customPricesBrl[item.foodId];
                  const isCustomPriceSet = customPrice !== undefined;
                  const isEditing = activeEditingFoodId === item.foodId;
                  const isSwapping = activeSwappingFoodId === item.foodId;
                  const itemSwaps = appliedSubstitutions.filter(
                    (record) => record.targetFoodId === item.foodId
                  );
                  const hasMergedSwap = itemSwaps.some(
                    (record) => record.previousTargetItem !== null
                  );

                  return (
                    <li
                      key={item.foodId}
                      className={`p-3.5 transition sm:px-5 sm:py-4 ${
                        isChecked ? 'bg-emerald-50/40' : 'bg-white'
                      }`}
                    >
                      {/* Linha principal clicável com uma mão (>= 48px) */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        disabled={isCompletedPlan}
                        aria-label={`Marcar ${item.name} no carrinho`}
                        onClick={() => onToggleChecked(item.foodId)}
                        className="flex min-h-12 w-full cursor-pointer items-start gap-3 rounded-2xl p-1 text-left transition active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-75"
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border-2 transition ${
                            isChecked
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-stone-300 bg-white text-transparent'
                          }`}
                        >
                          <Check className="h-4 w-4 stroke-[3]" />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-start justify-between gap-2">
                            <span>
                              <span
                                className={`block text-sm font-bold sm:text-base ${
                                  isChecked
                                    ? 'text-stone-500 line-through'
                                    : 'text-stone-900'
                                }`}
                              >
                                {item.name}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-600">
                                <span className="rounded-md bg-stone-100 px-2 py-0.5 font-semibold text-stone-800">
                                  {item.quantity}x {item.unitLabel}
                                </span>
                                <span className="text-stone-400">•</span>
                                <span>{CATEGORY_LABELS[item.category]}</span>
                                <span className="text-stone-400">•</span>
                                <span>{formatDecimal1(item.totalProteinGrams)}g prot</span>
                                <span className="text-stone-400">•</span>
                                <span>{formatCalories(item.totalCalories)}</span>
                                {flyerFoodIdSet.has(item.foodId) && (
                                  <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                    Oferta de Encarte
                                  </span>
                                )}
                              </span>
                            </span>

                            <span className="text-right">
                              <span className="block text-sm font-extrabold text-stone-900 sm:text-base">
                                {formatBrl(item.totalPriceBrl)}
                              </span>
                              <span className="block text-[11px] text-stone-500">
                                {formatBrl(item.unitPriceBrl)} / un.
                              </span>
                            </span>
                          </span>
                        </span>
                      </button>

                      {/* Controles secundários de Preço de Prateleira e Troca Econômica */}
                      <div className="mt-2 pl-11 flex flex-wrap items-center gap-2">
                        {!isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={isCompletedPlan}
                              onClick={() => {
                                setSwappingFoodId(null);
                                openPriceEditor(item);
                              }}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Ajustar preço na prateleira
                            </button>

                            <button
                              type="button"
                              disabled={isCompletedPlan}
                              aria-expanded={isSwapping}
                              onClick={() => {
                                setEditingFoodId(null);
                                setSwappingFoodId((prev) =>
                                  prev === item.foodId ? null : item.foodId
                                );
                              }}
                              className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                isSwapping
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300 hover:bg-emerald-100'
                              }`}
                            >
                              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                              {isSwapping
                                ? 'Fechar opções'
                                : 'Trocar por opção mais barata'}
                            </button>

                            {hasMergedSwap && (
                              <span className="inline-flex min-h-9 items-center rounded-lg bg-emerald-100/80 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                                Mesclado via Troca Econômica
                              </span>
                            )}

                            {onUndoSubstitution &&
                              [...itemSwaps].reverse().map((swap) => (
                                <button
                                  key={swap.id}
                                  type="button"
                                  disabled={isCompletedPlan}
                                  onClick={() => onUndoSubstitution(swap.id)}
                                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  Desfazer troca ({swap.previousSourceItem.name})
                                </button>
                              ))}

                            {isCustomPriceSet && (
                              <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950">
                                Preço informado: {formatBrl(customPrice)}
                                <button
                                  type="button"
                                  disabled={isCompletedPlan}
                                  onClick={() => onRemoveCustomPrice(item.foodId)}
                                  aria-label={`Restaurar preço padrão de ${item.name}`}
                                  className="rounded p-1 text-amber-800 hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </span>
                            )}
                          </>
                        ) : (
                          <div className="w-full rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor={`shelf-price-${item.foodId}`}
                                className="text-xs font-semibold text-stone-700"
                              >
                                Preço da unidade ({item.unitLabel}):
                              </label>
                              <div className="relative w-28">
                                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-bold text-stone-500">
                                  R$
                                </span>
                                <input
                                  id={`shelf-price-${item.foodId}`}
                                  type="text"
                                  inputMode="decimal"
                                  value={priceDraft}
                                  onChange={(e) => {
                                    setPriceDraft(e.target.value);
                                    if (priceDraftError) setPriceDraftError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      savePriceEditor(item.foodId);
                                    }
                                  }}
                                  className="w-full rounded-lg border border-stone-300 bg-white py-1.5 pr-2 pl-8 text-xs font-bold text-stone-900 outline-none focus:border-emerald-600"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => savePriceEditor(item.foodId)}
                                className="min-h-9 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                              >
                                Aplicar preço
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFoodId(null);
                                  setPriceDraftError(null);
                                }}
                                aria-label="Cancelar edição de preço"
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                Cancelar
                              </button>
                            </div>
                            {priceDraftError && (
                              <p className="mt-1.5 text-xs font-medium text-rose-700">
                                {priceDraftError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {isSwapping && (
                        <SubstitutionPanel
                          sourceItem={item}
                          goal={goal}
                          excludedTags={excludedTags}
                          customPricesBrl={effectiveCustomPricesBrl}
                          onConfirm={(option) => {
                            onApplySubstitution(item.foodId, option);
                            setSwappingFoodId(null);
                          }}
                          onClose={() => setSwappingFoodId(null)}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
