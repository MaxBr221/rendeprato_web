import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Filter,
  Pencil,
  RotateCcw,
  Tag,
  Trophy,
} from 'lucide-react';
import { useBestProteinValueQuery, useFoodsQuery } from '../lib/api-hooks';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  RESTRICTION_TAG_LABELS,
  calculateProteinPerReal,
  formatBrl,
  formatDecimal1,
  formatMarketSection,
  formatPriceForInput,
  normalizeExclusionTags,
  parseCustomPriceInput,
} from '../lib/format';
import type { ApiError } from '../lib/api-client';
import type { FoodCategory, FoodResponse } from '../types/api';
import { ApiErrorAlert, LoadingCardsSkeleton } from './ApiFeedback';
import { SavedPricesNotice, SavePricesButton } from './SavePricesControl';

interface CatalogSectionProps {
  excludedTags?: string[];
  customPricesBrl: Record<number, number>;
  onSetCustomPrice: (foodId: number, price: number) => void;
  onRemoveCustomPrice: (foodId: number) => void;
  onGoToSimulator: () => void;
  isAuthenticated?: boolean;
  isSyncingPrices?: boolean;
  pricesSyncError?: ApiError | null;
  pricesSyncedVisible?: boolean;
  onSyncPricesNow?: () => Promise<boolean> | void;
  onOpenNeighborhoodPrices?: () => void;
  onRequestAuthToSavePrices?: () => void;
}

export function CatalogSection({
  excludedTags = [],
  customPricesBrl,
  onSetCustomPrice,
  onRemoveCustomPrice,
  onGoToSimulator,
  isAuthenticated = false,
  isSyncingPrices = false,
  pricesSyncError = null,
  pricesSyncedVisible = false,
  onSyncPricesNow,
  onOpenNeighborhoodPrices,
  onRequestAuthToSavePrices,
}: CatalogSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | undefined>(
    undefined
  );
  const [applyUserFilters, setApplyUserFilters] = useState(true);
  const [showAllRanking, setShowAllRanking] = useState(false);
  const [editingFoodId, setEditingFoodId] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [priceError, setPriceError] = useState<string | null>(null);

  const activeExcludedTags = useMemo(
    () => (applyUserFilters ? excludedTags : []),
    [applyUserFilters, excludedTags]
  );

  const rankingQuery = useBestProteinValueQuery();
  const foodsQuery = useFoodsQuery(selectedCategory, activeExcludedTags);

  const visibleFoods = useMemo(() => {
    const rawFoods = foodsQuery.data ?? [];
    const excludedSet = new Set(normalizeExclusionTags(activeExcludedTags));
    if (excludedSet.size === 0) {
      return rawFoods;
    }
    return rawFoods.filter(
      (food) =>
        !normalizeExclusionTags(food.restrictionTags).some((tag) =>
          excludedSet.has(tag)
        )
    );
  }, [foodsQuery.data, activeExcludedTags]);

  const customPricesCount = Object.keys(customPricesBrl).length;

  function startEditing(food: FoodResponse) {
    const activePrice = customPricesBrl[food.id] ?? food.defaultPriceBrl;
    setEditingFoodId(food.id);
    setPriceDraft(formatPriceForInput(activePrice));
    setPriceError(null);
  }

  function savePrice(foodId: number) {
    const parsed = parseCustomPriceInput(priceDraft);
    if (parsed === null) {
      setPriceError('Informe um preço entre R$ 0,01 e R$ 5.000,00.');
      return;
    }
    onSetCustomPrice(foodId, parsed);
    setEditingFoodId(null);
    setPriceError(null);
  }

  const rankedFoods = rankingQuery.data ?? [];
  const visibleRanking = showAllRanking ? rankedFoods : rankedFoods.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Banner quando houver preços personalizados */}
      {customPricesCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950 sm:text-sm">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>
              <strong>{customPricesCount}</strong>{' '}
              {customPricesCount === 1
                ? 'preço personalizado salvo'
                : 'preços personalizados salvos'}{' '}
              para a próxima simulação.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SavePricesButton
              isAuthenticated={isAuthenticated}
              isSyncing={isSyncingPrices}
              onRequestAuth={onRequestAuthToSavePrices}
              onSyncPrices={onSyncPricesNow}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
            />
            {onOpenNeighborhoodPrices && (
              <button
                type="button"
                onClick={onOpenNeighborhoodPrices}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                Gerenciar meus preços
              </button>
            )}
            <button
              type="button"
              onClick={onGoToSimulator}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Simular com estes preços
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {pricesSyncError && (
        <ApiErrorAlert
          error={pricesSyncError}
          onRetry={onSyncPricesNow ? () => void onSyncPricesNow() : undefined}
          contextLabel="sincronizar seus Preços de Prateleira"
        />
      )}

      <SavedPricesNotice
        visible={pricesSyncedVisible && customPricesCount > 0}
        isAuthenticated={isAuthenticated}
        className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-900"
      />

      {/* Bloco 1: Ranking Proteína por Real */}
      <section aria-label="Ranking de proteína por Real" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Trophy className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
                Ranking Proteína por Real
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600 sm:text-sm">
              Quantos gramas de proteína cada R$ 1,00 compra usando o preço de referência.
            </p>
          </div>

          {rankedFoods.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllRanking((prev) => !prev)}
              className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              {showAllRanking
                ? 'Ver top 5'
                : `Ver ranking completo (${rankedFoods.length})`}
            </button>
          )}
        </div>

        {rankingQuery.isLoading && <LoadingCardsSkeleton count={3} />}

        {rankingQuery.isError && (
          <ApiErrorAlert
            error={rankingQuery.error}
            onRetry={() => void rankingQuery.refetch()}
            contextLabel="carregar o ranking de proteína por Real"
          />
        )}

        {rankingQuery.isSuccess && (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleRanking.map((food, index) => {
              const rank = index + 1;
              return (
                <article
                  key={food.id}
                  className={`rounded-2xl border p-3.5 shadow-xs ${
                    rank <= 3
                      ? 'border-amber-200 bg-gradient-to-br from-amber-50/90 to-white'
                      : 'border-stone-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                          rank === 1
                            ? 'bg-amber-500 text-white'
                            : rank <= 3
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        #{rank}
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-stone-900">{food.name}</h3>
                        <p className="text-[11px] text-stone-500">
                          {formatBrl(food.defaultPriceBrl)} • {food.unitLabel}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-900">
                      <Award className="h-3 w-3" aria-hidden="true" />
                      {formatDecimal1(food.proteinPerReal)} g/R$
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bloco 2: Catálogo completo com filtro por categoria */}
      <section aria-label="Catálogo de alimentos" className="space-y-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
            Catálogo nutricional e preços
          </h2>
          <p className="mt-1 text-xs text-stone-600 sm:text-sm">
            Valores nutricionais por 100g e personalização rápida de preço para sua região.
          </p>
        </div>

        {/* Filtro de categoria e restrições do perfil */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filtrar alimentos por categoria"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === undefined}
              onClick={() => setSelectedCategory(undefined)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === undefined
                  ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              Todos
            </button>
            {CATEGORY_ORDER.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {CATEGORY_LABELS[category]}
                </button>
              );
            })}
          </div>

          {excludedTags.length > 0 && (
            <button
              type="button"
              aria-pressed={applyUserFilters}
              onClick={() => setApplyUserFilters((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                applyUserFilters
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Aplicar meus filtros ({excludedTags.length})
            </button>
          )}
        </div>

        {foodsQuery.isLoading && <LoadingCardsSkeleton count={6} />}

        {foodsQuery.isError && !rankingQuery.isError && (
          <ApiErrorAlert
            error={foodsQuery.error}
            onRetry={() => void foodsQuery.refetch()}
            contextLabel="carregar o catálogo de alimentos"
          />
        )}

        {foodsQuery.isSuccess && visibleFoods.length === 0 && (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-600">
            Nenhum alimento encontrado para os filtros selecionados.
          </div>
        )}

        {foodsQuery.isSuccess && visibleFoods.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleFoods.map((food) => {
              const customPrice = customPricesBrl[food.id];
              const activePrice = customPrice ?? food.defaultPriceBrl;
              const effectiveProteinPerReal =
                customPrice !== undefined
                  ? calculateProteinPerReal(
                      food.proteinPer100g,
                      food.unitGrams,
                      customPrice
                    )
                  : food.proteinPerReal;
              const isEditing = editingFoodId === food.id;

              return (
                <article
                  key={food.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                            {CATEGORY_LABELS[food.category]}
                          </span>
                          <span className="text-[11px] text-stone-500">
                            {formatMarketSection(food.marketSection)}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-stone-900">
                          {food.name}
                        </h3>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-extrabold text-stone-900">
                          {formatBrl(activePrice)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {food.unitLabel} ({food.unitGrams}g)
                        </p>
                      </div>
                    </div>

                    {/* Destaque Proteína por Real */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                        {formatDecimal1(effectiveProteinPerReal)} g proteína/R$
                      </span>
                      {customPrice !== undefined && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                          Ref. padrão: {formatBrl(food.defaultPriceBrl)}
                        </span>
                      )}
                    </div>

                    {/* Macros por 100g */}
                    <dl className="mt-3 grid grid-cols-5 gap-1.5 rounded-xl bg-stone-50 p-2.5 text-center">
                      <div>
                        <dt className="text-[10px] font-medium text-stone-500">Kcal</dt>
                        <dd className="text-xs font-bold text-stone-900">
                          {Math.round(food.kcalPer100g)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium text-stone-500">Prot</dt>
                        <dd className="text-xs font-bold text-emerald-800">
                          {formatDecimal1(food.proteinPer100g)}g
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium text-stone-500">Carb</dt>
                        <dd className="text-xs font-bold text-stone-900">
                          {formatDecimal1(food.carbsPer100g)}g
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium text-stone-500">Gord</dt>
                        <dd className="text-xs font-bold text-stone-900">
                          {formatDecimal1(food.fatPer100g)}g
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium text-stone-500">Fibra</dt>
                        <dd className="text-xs font-bold text-stone-900">
                          {formatDecimal1(food.fiberPer100g)}g
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-1 text-[10px] text-stone-400">Macros por 100g</p>

                    {/* Tags de restrição */}
                    {food.restrictionTags.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Tag className="h-3 w-3 text-stone-400" aria-hidden="true" />
                        {food.restrictionTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-600"
                          >
                            {RESTRICTION_TAG_LABELS[tag] ?? tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Personalização de preço para próxima simulação */}
                  <div className="mt-3 border-t border-stone-100 pt-3">
                    {!isEditing ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(food)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          {customPrice !== undefined
                            ? 'Alterar preço salvo'
                            : 'Personalizar preço'}
                        </button>

                        {customPrice !== undefined && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomPrice(food.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Restaurar padrão
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1">
                            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-bold text-stone-500">
                              R$
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Preço personalizado para ${food.name}`}
                              value={priceDraft}
                              onChange={(e) => {
                                setPriceDraft(e.target.value);
                                if (priceError) setPriceError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  savePrice(food.id);
                                }
                              }}
                              className="w-full rounded-xl border border-stone-300 bg-stone-50 py-1.5 pr-3 pl-8 text-xs font-bold text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => savePrice(food.id)}
                            className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFoodId(null);
                              setPriceError(null);
                            }}
                            className="rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
                          >
                            Cancelar
                          </button>
                        </div>
                        {priceError && (
                          <p className="text-xs font-medium text-rose-700">{priceError}</p>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
