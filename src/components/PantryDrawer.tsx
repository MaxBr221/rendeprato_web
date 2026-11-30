import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Minus,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useFoodsQuery } from '../lib/api-hooks';
import type { ApiError } from '../lib/api-client';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  formatGrams,
  normalizeExclusionTags,
} from '../lib/format';
import {
  PANTRY_MAX_GRAMS,
  PANTRY_MIN_GRAMS,
  clampPantryGrams,
  isValidPantryGrams,
} from '../lib/pantry';
import type { PantryItemEntry } from '../lib/storage';
import type { FoodCategory, FoodResponse } from '../types/api';
import { ApiErrorAlert } from './ApiFeedback';

interface PantryDrawerProps {
  isOpen: boolean;
  pantryItems: PantryItemEntry[];
  excludedTags: string[];
  isAuthenticated?: boolean;
  syncError?: ApiError | null;
  isSyncing?: boolean;
  simulationError?: ApiError | null;
  simulationFormWarning?: string | null;
  onRequestAuthToSyncPantry?: () => void;
  onUpsertItem: (entry: PantryItemEntry) => void;
  onRemoveItem: (foodId: number) => void;
  onClearAll: () => void;
  onSimulateWithPantry: () => void;
  onGoToSimulator?: () => void;
  isSimulating?: boolean;
  onClose: () => void;
}

export function PantryDrawer({
  isOpen,
  pantryItems,
  excludedTags,
  isAuthenticated = false,
  syncError = null,
  isSyncing = false,
  simulationError = null,
  simulationFormWarning = null,
  onRequestAuthToSyncPantry,
  onUpsertItem,
  onRemoveItem,
  onClearAll,
  onSimulateWithPantry,
  onGoToSimulator,
  isSimulating = false,
  onClose,
}: PantryDrawerProps) {
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | undefined>(
    undefined
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [draftValues, setDraftValues] = useState<Record<number, string>>({});
  const [validationErrors, setValidationErrors] = useState<Record<number, string>>({});

  // Busca catálogo completo (sem filtro de tag) para detectar conflitos em itens vindos do servidor
  const foodsQuery = useFoodsQuery(undefined, undefined, isOpen);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setValidationErrors({});
    setDraftValues(
      Object.fromEntries(pantryItems.map((item) => [item.foodId, String(item.availableGrams)]))
    );
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setDraftValues((prev) => {
      const next: Record<number, string> = {};
      for (const item of pantryItems) {
        if (!validationErrors[item.foodId]) {
          next[item.foodId] = String(item.availableGrams);
        } else {
          next[item.foodId] = prev[item.foodId] ?? String(item.availableGrams);
        }
      }
      return next;
    });
  }, [pantryItems, validationErrors]);

  const excludedSet = useMemo(
    () => new Set(normalizeExclusionTags(excludedTags)),
    [excludedTags]
  );

  const pantryById = useMemo(
    () => new Map(pantryItems.map((item) => [item.foodId, item])),
    [pantryItems]
  );

  const catalogById = useMemo(
    () => new Map((foodsQuery.data ?? []).map((food) => [food.id, food])),
    [foodsQuery.data]
  );

  const eligibleFoods = useMemo(() => {
    const rawFoods = foodsQuery.data ?? [];
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return rawFoods.filter((food) => {
      if (selectedCategory && food.category !== selectedCategory) {
        return false;
      }
      const hasRestrictedTag = normalizeExclusionTags(food.restrictionTags).some((tag) =>
        excludedSet.has(tag)
      );
      if (hasRestrictedTag) {
        return false;
      }
      if (
        normalizedQuery.length > 0 &&
        !food.name.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }
      return true;
    });
  }, [foodsQuery.data, selectedCategory, excludedSet, searchQuery]);

  if (!isOpen) {
    return null;
  }

  function addFoodWithDefaultUnit(food: FoodResponse) {
    const defaultGrams = clampPantryGrams(food.unitGrams);
    onUpsertItem({
      foodId: food.id,
      foodName: food.name,
      category: food.category,
      unitLabel: food.unitLabel,
      unitGrams: food.unitGrams,
      availableGrams: defaultGrams,
      restrictionTags: food.restrictionTags,
    });
  }

  function stepItemGrams(item: PantryItemEntry, direction: 1 | -1) {
    const stepSize =
      direction > 0
        ? item.unitGrams
        : item.availableGrams > item.unitGrams
          ? item.unitGrams
          : item.availableGrams > 100
            ? 100
            : item.availableGrams > 10
              ? 10
              : 1;

    const nextGrams = clampPantryGrams(item.availableGrams + direction * stepSize);
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next[item.foodId];
      return next;
    });
    setDraftValues((prev) => ({ ...prev, [item.foodId]: String(nextGrams) }));
    onUpsertItem({ ...item, availableGrams: nextGrams });
  }

  function handleGramsInputChange(item: PantryItemEntry, rawValue: string) {
    setDraftValues((prev) => ({ ...prev, [item.foodId]: rawValue }));
    const trimmed = rawValue.trim();
    const parsed = Number(trimmed);

    if (trimmed.length === 0 || !isValidPantryGrams(parsed)) {
      setValidationErrors((prev) => ({
        ...prev,
        [item.foodId]: 'Informe entre 1g e 50.000g.',
      }));
      return;
    }

    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next[item.foodId];
      return next;
    });
    onUpsertItem({ ...item, availableGrams: parsed });
  }

  function handleRemoveItem(foodId: number) {
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next[foodId];
      return next;
    });
    setDraftValues((prev) => {
      const next = { ...prev };
      delete next[foodId];
      return next;
    });
    onRemoveItem(foodId);
  }

  function handleClearAll() {
    setDraftValues({});
    setValidationErrors({});
    onClearAll();
  }

  const totalGrams = pantryItems.reduce((sum, item) => sum + item.availableGrams, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pantry-drawer-title"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        {/* Cabeçalho do Drawer */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2
                id="pantry-drawer-title"
                className="text-base font-bold text-stone-900 sm:text-lg"
              >
                O que já tenho em casa
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              {pantryItems.length === 0
                ? 'Marque o que você já tem na despensa para não comprar repetido.'
                : `${pantryItems.length} ${pantryItems.length === 1 ? 'alimento' : 'alimentos'} (${formatGrams(totalGrams)}) serão descontados a R$ 0,00.`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {pantryItems.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-rose-50 hover:text-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Limpar despensa
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar despensa"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 text-stone-600 transition hover:bg-stone-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Status de persistência / sincronização */}
          {isAuthenticated ? (
            <div className="space-y-2">
              <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
                {isSyncing
                  ? 'Sincronizando Despensa com sua conta...'
                  : 'Sessão ativa — sua Despensa é sincronizada automaticamente com sua conta.'}
              </p>
              {syncError && (
                <p
                  role="alert"
                  className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950"
                >
                  Sua Despensa foi salva neste aparelho, mas não foi possível sincronizar agora com o servidor.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
              <span>Despensa salva neste aparelho.</span>
              {onRequestAuthToSyncPantry && (
                <button
                  type="button"
                  onClick={onRequestAuthToSyncPantry}
                  className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:underline"
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Entrar para sincronizar
                </button>
              )}
            </div>
          )}

          {/* Lista atual da Despensa */}
          {pantryItems.length > 0 && (
            <section aria-label="Itens atualmente na Despensa" className="space-y-2.5">
              <h3 className="text-xs font-bold tracking-wide text-stone-600 uppercase">
                Selecionados na sua Despensa ({pantryItems.length})
              </h3>
              <ul className="space-y-2">
                {pantryItems.map((item) => {
                  const catalogTags = catalogById.get(item.foodId)?.restrictionTags ?? [];
                  const effectiveTags =
                    item.restrictionTags.length > 0 ? item.restrictionTags : catalogTags;
                  const isPausedByRestriction = normalizeExclusionTags(
                    effectiveTags
                  ).some((tag) => excludedSet.has(tag));
                  const draft = draftValues[item.foodId] ?? String(item.availableGrams);
                  const errorMessage = validationErrors[item.foodId];

                  return (
                    <li
                      key={item.foodId}
                      className="rounded-2xl border border-stone-200 bg-white p-3 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-stone-900">
                            {item.foodName}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {CATEGORY_LABELS[item.category]} • Ref.: {item.unitLabel} (
                            {item.unitGrams}g)
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.foodId)}
                          aria-label={`Remover ${item.foodName} da despensa`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-500 transition hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {isPausedByRestriction && (
                        <p className="mt-2 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950">
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                          Pausado nesta simulação por Restrição Alimentar ativa — segue
                          salvo se você remover o filtro.
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => stepItemGrams(item, -1)}
                          aria-label={`Diminuir ${item.foodName}`}
                          disabled={item.availableGrams <= PANTRY_MIN_GRAMS}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <div className="relative w-28">
                          <input
                            type="number"
                            min={PANTRY_MIN_GRAMS}
                            max={PANTRY_MAX_GRAMS}
                            aria-label={`Quantidade em gramas de ${item.foodName}`}
                            value={draft}
                            onChange={(event) =>
                              handleGramsInputChange(item, event.target.value)
                            }
                            className="w-full rounded-xl border border-stone-300 bg-stone-50 py-1.5 pr-7 pl-2.5 text-xs font-bold text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
                          />
                          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] font-semibold text-stone-500">
                            g
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => stepItemGrams(item, 1)}
                          aria-label={`Aumentar ${item.foodName}`}
                          disabled={item.availableGrams >= PANTRY_MAX_GRAMS}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {errorMessage && (
                        <p className="mt-1.5 text-[11px] font-medium text-rose-700">
                          {errorMessage}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Catálogo para adicionar alimentos */}
          <section aria-label="Adicionar alimentos à Despensa" className="space-y-3">
            <h3 className="text-xs font-bold tracking-wide text-stone-600 uppercase">
              Adicionar do catálogo
            </h3>

            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Buscar alimento para a despensa"
                placeholder="Buscar alimento (ex.: arroz, ovo, frango)..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-stone-50 py-2 pr-3 pl-9 text-xs font-medium text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
              />
            </div>

            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filtrar catálogo da despensa por categoria"
            >
              <button
                type="button"
                aria-pressed={selectedCategory === undefined}
                onClick={() => setSelectedCategory(undefined)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  selectedCategory === undefined
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                Todos
              </button>
              {CATEGORY_ORDER.map((category) => (
                <button
                  key={category}
                  type="button"
                  aria-pressed={selectedCategory === category}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selectedCategory === category
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {CATEGORY_LABELS[category]}
                </button>
              ))}
            </div>

            {foodsQuery.isLoading && (
              <p className="text-xs text-stone-500">Carregando catálogo...</p>
            )}

            {foodsQuery.isError && (
              <ApiErrorAlert
                error={foodsQuery.error}
                onRetry={() => {
                  void foodsQuery.refetch();
                }}
                contextLabel="carregar alimentos para a despensa"
              />
            )}

            {foodsQuery.isSuccess && eligibleFoods.length === 0 && (
              <p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-600">
                Nenhum alimento compatível encontrado para essa busca.
              </p>
            )}

            {foodsQuery.isSuccess && eligibleFoods.length > 0 && (
              <ul className="space-y-2">
                {eligibleFoods.map((food) => {
                  const existing = pantryById.get(food.id);
                  return (
                    <li
                      key={food.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-stone-900">{food.name}</p>
                        <p className="text-[11px] text-stone-500">
                          {CATEGORY_LABELS[food.category]} • 1 un. = {food.unitLabel} (
                          {food.unitGrams}g)
                        </p>
                      </div>

                      {existing ? (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                          Na despensa ({formatGrams(existing.availableGrams)})
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Adicionar ${food.name} à despensa`}
                          onClick={() => addFoodWithDefaultUnit(food)}
                          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Tenho em casa
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Rodapé com feedback de simulação e ação direta */}
        <div className="space-y-2.5 border-t border-stone-200 bg-stone-50 px-4 py-3.5 sm:px-6">
          {simulationError && (
            <ApiErrorAlert
              error={simulationError}
              onRetry={onSimulateWithPantry}
              contextLabel="simular sua Cesta Semanal com a despensa"
            />
          )}

          {simulationFormWarning && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
            >
              <span>{simulationFormWarning}</span>
              {onGoToSimulator && (
                <button
                  type="button"
                  onClick={onGoToSimulator}
                  className="font-bold underline hover:text-rose-950"
                >
                  Revisar em Simular
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={isSimulating || Object.keys(validationErrors).length > 0}
            onClick={onSimulateWithPantry}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            {isSimulating ? 'Simulando...' : 'Simular com esta despensa'}
          </button>
        </div>
      </div>
    </div>
  );
}
