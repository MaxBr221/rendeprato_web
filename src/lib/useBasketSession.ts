import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSimulatePlanMutation } from './api-hooks';
import {
  mergePricesWithFlyerOffers,
  toPromotionalFoodIds,
  type FoodPriceMap,
} from './flyer';
import { parseBrlInput } from './format';
import {
  loadActiveBasketSession,
  loadCheckedFoodIds,
  loadPantryItems,
  loadVisitorSimulated,
  saveActiveBasketSession,
  saveCheckedFoodIds,
  savePantryItems,
  saveVisitorSimulated,
  type ActivePlanLink,
  type CachedMealPlanEntry,
  type PantryItemEntry,
} from './storage';
import {
  localUserPreferencesAdapter,
  parseDefaultProfileFromInputs,
  toDefaultProfileFormFields,
  type DefaultProfilePreferences,
  type UserPreferencesPort,
} from './user-preferences';
import type {
  FoodSubstitutionOptionResponse,
  GoalType,
  PlanSimulationRequest,
  PlanSimulationResponse,
  WeeklyMealPlanResponse,
  WeeklyPlanDetailResponse,
} from '../types/api';
import {
  mergePantryUpsert,
  removePantryById,
} from './pantry';
import {
  buildPlanSimulationRequest,
  fromWeeklyPlanDetail,
} from './plans';
import {
  applyBasketSubstitutionWithHistory,
  sumAccumulatedSavings,
  undoBasketSubstitution,
  type BasketSubstitutionRecord,
} from './substitutions';

export type SimulationMode = 'new' | 'recalculate';

export function useBasketSession(
  preferencesPort: UserPreferencesPort = localUserPreferencesAdapter
) {
  const [initialSession] = useState(() => loadActiveBasketSession());
  const [defaultProfile, setDefaultProfile] =
    useState<DefaultProfilePreferences | null>(() =>
      preferencesPort.loadDefaultProfile()
    );
  const [hasVisitorSimulated, setHasVisitorSimulated] = useState<boolean>(
    () => loadVisitorSimulated() || initialSession !== null
  );

  const initialSeed =
    initialSession ?? (defaultProfile ? toDefaultProfileFormFields(defaultProfile) : null);

  const [basketSnapshot, setBasketSnapshot] = useState<{
    result: PlanSimulationResponse;
    appliedSubstitutions: BasketSubstitutionRecord[];
    activePlan: ActivePlanLink | null;
  } | null>(() =>
    initialSession
      ? {
          result: initialSession.result,
          appliedSubstitutions: initialSession.appliedSubstitutions ?? [],
          activePlan: initialSession.activePlan ?? null,
        }
      : null
  );
  const activeBasket = basketSnapshot?.result ?? null;
  const appliedSubstitutions = basketSnapshot?.appliedSubstitutions ?? [];
  const activePlan = basketSnapshot?.activePlan ?? null;
  const accumulatedSavingsBrl = sumAccumulatedSavings(appliedSubstitutions);
  const [weeklyBudgetInput, setWeeklyBudgetInput] = useState(
    () => initialSeed?.weeklyBudgetInput ?? '130,00'
  );
  const [goal, setGoal] = useState<GoalType>(
    () => initialSeed?.goal ?? 'HIPERTROFIA'
  );
  const [proteinTargetInput, setProteinTargetInput] = useState(
    () => initialSeed?.proteinTargetInput ?? ''
  );
  const [excludedTags, setExcludedTags] = useState<string[]>(
    () => initialSeed?.excludedTags ?? []
  );
  const [customPricesBrl, setCustomPricesBrl] = useState<Record<number, number>>(
    () => initialSession?.customPricesBrl ?? {}
  );
  const [flyerOffers, setFlyerOffers] = useState<Record<number, number>>(
    () => initialSession?.flyerOffers ?? {}
  );
  const [lastSimulatedCustomPrices, setLastSimulatedCustomPrices] = useState<
    Record<number, number>
  >(() => initialSession?.lastSimulatedCustomPrices ?? {});
  const [checkedFoodIds, setCheckedFoodIds] = useState<number[]>(() =>
    loadCheckedFoodIds()
  );
  const [pantryItems, setPantryItems] = useState<PantryItemEntry[]>(() =>
    loadPantryItems()
  );
  const [cachedMealPlan, setCachedMealPlan] = useState<CachedMealPlanEntry | null>(
    () => initialSession?.cachedMealPlan ?? null
  );

  useEffect(() => {
    saveCheckedFoodIds(checkedFoodIds);
  }, [checkedFoodIds]);

  useEffect(() => {
    savePantryItems(pantryItems);
  }, [pantryItems]);

  useEffect(() => {
    if (!basketSnapshot) {
      return;
    }
    saveActiveBasketSession({
      result: basketSnapshot.result,
      weeklyBudgetInput,
      goal,
      proteinTargetInput,
      excludedTags,
      customPricesBrl,
      lastSimulatedCustomPrices,
      flyerOffers,
      appliedSubstitutions: basketSnapshot.appliedSubstitutions,
      cachedMealPlan,
      activePlan: basketSnapshot.activePlan,
    });
  }, [
    basketSnapshot,
    weeklyBudgetInput,
    goal,
    proteinTargetInput,
    excludedTags,
    customPricesBrl,
    lastSimulatedCustomPrices,
    flyerOffers,
    cachedMealPlan,
  ]);

  const simulateMutation = useSimulatePlanMutation();

  const toggleTag = useCallback((tag: string) => {
    setExcludedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }, []);

  const clearTags = useCallback(() => {
    setExcludedTags([]);
  }, []);

  const setCustomPrice = useCallback((foodId: number, price: number) => {
    setCustomPricesBrl((prev) => ({
      ...prev,
      [foodId]: price,
    }));
    setFlyerOffers((prev) => {
      if (prev[foodId] === undefined) {
        return prev;
      }
      const next = { ...prev };
      delete next[foodId];
      return next;
    });
  }, []);

  const clearFlyerOffers = useCallback(() => {
    setFlyerOffers({});
  }, []);

  const removeCustomPrice = useCallback((foodId: number) => {
    setCustomPricesBrl((prev) => {
      const next = { ...prev };
      delete next[foodId];
      return next;
    });
  }, []);

  const clearCustomPrices = useCallback(() => {
    setCustomPricesBrl({});
  }, []);

  const replaceCustomPrices = useCallback((next: Record<number, number>) => {
    setCustomPricesBrl({ ...next });
  }, []);

  const toggleChecked = useCallback((foodId: number) => {
    setCheckedFoodIds((prev) =>
      prev.includes(foodId) ? prev.filter((id) => id !== foodId) : [...prev, foodId]
    );
  }, []);

  const clearChecked = useCallback(() => {
    setCheckedFoodIds([]);
  }, []);

  const replaceCheckedFoodIds = useCallback((foodIds: number[]) => {
    setCheckedFoodIds([...foodIds]);
  }, []);

  const applySubstitution = useCallback(
    (sourceFoodId: number, option: FoodSubstitutionOptionResponse) => {
      setBasketSnapshot((prev) => {
        if (!prev) {
          return prev;
        }
        const next = applyBasketSubstitutionWithHistory(
          prev.result,
          prev.appliedSubstitutions,
          sourceFoodId,
          option
        );
        return {
          result: next.basket,
          appliedSubstitutions: next.history,
          activePlan: null,
        };
      });
      setCheckedFoodIds((prev) =>
        prev.filter((id) => id !== sourceFoodId && id !== option.foodId)
      );
      setCachedMealPlan(null);
    },
    []
  );

  const undoSubstitution = useCallback(
    (recordId: string) => {
      const targetRecord = basketSnapshot?.appliedSubstitutions.find(
        (entry) => entry.id === recordId
      );
      setBasketSnapshot((prev) => {
        if (!prev) {
          return prev;
        }
        const next = undoBasketSubstitution(
          prev.result,
          prev.appliedSubstitutions,
          recordId
        );
        return {
          result: next.basket,
          appliedSubstitutions: next.history,
          activePlan: null,
        };
      });
      if (targetRecord) {
        setCheckedFoodIds((prev) =>
          prev.filter(
            (id) =>
              id !== targetRecord.targetFoodId &&
              id !== targetRecord.previousSourceItem.foodId
          )
        );
      }
      setCachedMealPlan(null);
    },
    [basketSnapshot?.appliedSubstitutions]
  );

  const updateCachedMealPlan = useCallback(
    (signature: string, plan: WeeklyMealPlanResponse) => {
      const nextCache = { signature, plan };
      setCachedMealPlan(nextCache);
      if (basketSnapshot) {
        saveActiveBasketSession({
          result: basketSnapshot.result,
          weeklyBudgetInput,
          goal,
          proteinTargetInput,
          excludedTags,
          customPricesBrl,
          lastSimulatedCustomPrices,
          flyerOffers,
          appliedSubstitutions: basketSnapshot.appliedSubstitutions,
          cachedMealPlan: nextCache,
          activePlan: basketSnapshot.activePlan,
        });
      }
    },
    [
      basketSnapshot,
      weeklyBudgetInput,
      goal,
      proteinTargetInput,
      excludedTags,
      customPricesBrl,
      lastSimulatedCustomPrices,
      flyerOffers,
    ]
  );

  const linkActivePlan = useCallback((nextPlanLink: ActivePlanLink | null) => {
    setBasketSnapshot((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        activePlan: nextPlanLink,
      };
    });
  }, []);

  const loadSavedPlanIntoSession = useCallback(
    (detail: WeeklyPlanDetailResponse) => {
      const mapped = fromWeeklyPlanDetail(detail);
      setGoal(mapped.result.goal);
      setWeeklyBudgetInput(mapped.result.weeklyBudgetBrl.toFixed(2).replace('.', ','));
      setProteinTargetInput(String(mapped.result.targetDailyProteinGrams));
      setExcludedTags(mapped.excludedTags);
      setCheckedFoodIds(mapped.checkedFoodIds);
      setFlyerOffers({});
      setLastSimulatedCustomPrices({});
      setCachedMealPlan(null);
      saveVisitorSimulated(true);
      setHasVisitorSimulated(true);
      setBasketSnapshot({
        result: mapped.result,
        appliedSubstitutions: [],
        activePlan: mapped.activePlan,
      });
    },
    []
  );

  const saveCurrentAsDefaultProfile = useCallback((): DefaultProfilePreferences | null => {
    const parsed = parseDefaultProfileFromInputs({
      weeklyBudgetInput,
      goal,
      proteinTargetInput,
      excludedTags,
    });
    if (!parsed) {
      return null;
    }
    preferencesPort.saveDefaultProfile(parsed);
    setDefaultProfile(parsed);
    return parsed;
  }, [
    preferencesPort,
    weeklyBudgetInput,
    goal,
    proteinTargetInput,
    excludedTags,
  ]);

  const applySyncedDefaultProfile = useCallback(
    (remoteProfile: DefaultProfilePreferences) => {
      preferencesPort.saveDefaultProfile(remoteProfile);
      setDefaultProfile(remoteProfile);
      if (!activeBasket) {
        const fields = toDefaultProfileFormFields(remoteProfile);
        setWeeklyBudgetInput(fields.weeklyBudgetInput);
        setGoal(fields.goal);
        setProteinTargetInput(fields.proteinTargetInput);
        setExcludedTags(fields.excludedTags);
      }
    },
    [preferencesPort, activeBasket]
  );

  const restoreDefaultProfile = useCallback(() => {
    if (!defaultProfile) {
      return;
    }
    const restored = toDefaultProfileFormFields(defaultProfile);
    setWeeklyBudgetInput(restored.weeklyBudgetInput);
    setGoal(restored.goal);
    setProteinTargetInput(restored.proteinTargetInput);
    setExcludedTags(restored.excludedTags);
  }, [defaultProfile]);

  const clearDefaultProfile = useCallback(() => {
    preferencesPort.clearDefaultProfile();
    setDefaultProfile(null);
  }, [preferencesPort]);

  const upsertPantryItem = useCallback((entry: PantryItemEntry) => {
    setPantryItems((prev) => mergePantryUpsert(prev, entry));
  }, []);

  const removePantryItem = useCallback((foodId: number) => {
    setPantryItems((prev) => removePantryById(prev, foodId));
  }, []);

  const clearPantryItems = useCallback(() => {
    setPantryItems([]);
  }, []);

  const replacePantryItems = useCallback((items: PantryItemEntry[]) => {
    setPantryItems(
      [...items].sort((a, b) => a.foodName.localeCompare(b.foodName, 'pt-BR'))
    );
  }, []);

  function runSimulation(
    request: PlanSimulationRequest,
    options: {
      mode?: SimulationMode;
      nextFlyerOffers?: FoodPriceMap;
      onSuccess?: () => void;
    } = {}
  ) {
    const mode = options.mode ?? 'new';
    const snapshotCustomPrices = request.customPricesBrl
      ? { ...request.customPricesBrl }
      : {};

    simulateMutation.mutate(request, {
      onSuccess: (data) => {
        setBasketSnapshot({
          result: data,
          appliedSubstitutions: [],
          activePlan: null,
        });
        if (options.nextFlyerOffers !== undefined) {
          setFlyerOffers(options.nextFlyerOffers);
        }
        setCachedMealPlan(null);
        setLastSimulatedCustomPrices(snapshotCustomPrices);
        saveVisitorSimulated(true);
        setHasVisitorSimulated(true);
        if (mode === 'new') {
          setCheckedFoodIds([]);
        } else {
          const validIds = new Set(data.shoppingList.map((item) => item.foodId));
          setCheckedFoodIds((prev) => prev.filter((id) => validIds.has(id)));
        }
        options.onSuccess?.();
      },
    });
  }

  const effectiveCustomPricesBrl = useMemo(
    () => mergePricesWithFlyerOffers(customPricesBrl, flyerOffers),
    [customPricesBrl, flyerOffers]
  );
  const promotionalFoodIds = useMemo(
    () => toPromotionalFoodIds(flyerOffers),
    [flyerOffers]
  );

  function buildRequestFromCurrentParams(options?: {
    flyerOffersSnapshot?: FoodPriceMap;
    customPricesSnapshot?: FoodPriceMap;
  }): PlanSimulationRequest | null {
    const parsedBudget = parseBrlInput(weeklyBudgetInput);
    if (parsedBudget === null || parsedBudget < 30 || parsedBudget > 5000) {
      return null;
    }

    const trimmedProtein = proteinTargetInput.trim();
    const parsedProtein = trimmedProtein.length > 0 ? Number(trimmedProtein) : undefined;

    return buildPlanSimulationRequest({
      weeklyBudgetBrl: parsedBudget,
      goal,
      dailyProteinTargetGrams: parsedProtein,
      excludedTags,
      customPricesBrl: options?.customPricesSnapshot ?? customPricesBrl,
      flyerOffers: options?.flyerOffersSnapshot ?? flyerOffers,
      pantryItems,
    });
  }

  function simulateFromCurrentParams(
    options: { mode?: SimulationMode; onSuccess?: () => void } = {}
  ): boolean {
    const request = buildRequestFromCurrentParams();
    if (!request) {
      return false;
    }
    runSimulation(request, options);
    return true;
  }

  function simulateWithFlyerOffers(
    offers: FoodPriceMap,
    options: {
      customPricesSnapshot?: FoodPriceMap;
      onSuccess?: () => void;
    } = {}
  ): boolean {
    const normalizedOffers = mergePricesWithFlyerOffers({}, offers);
    const request = buildRequestFromCurrentParams({
      flyerOffersSnapshot: normalizedOffers,
      customPricesSnapshot: options.customPricesSnapshot,
    });
    if (!request) {
      return false;
    }
    runSimulation(request, {
      mode: 'new',
      nextFlyerOffers: normalizedOffers,
      onSuccess: options.onSuccess,
    });
    return true;
  }

  return {
    hasInitialSession: initialSession !== null,
    hasVisitorSimulated,
    activeBasket,
    appliedSubstitutions,
    activePlan,
    accumulatedSavingsBrl,
    defaultProfile,
    weeklyBudgetInput,
    setWeeklyBudgetInput,
    goal,
    setGoal,
    proteinTargetInput,
    setProteinTargetInput,
    excludedTags,
    toggleTag,
    clearTags,
    customPricesBrl,
    effectiveCustomPricesBrl,
    flyerOffers,
    promotionalFoodIds,
    lastSimulatedCustomPrices,
    setCustomPrice,
    removeCustomPrice,
    clearCustomPrices,
    replaceCustomPrices,
    clearFlyerOffers,
    simulateWithFlyerOffers,
    checkedFoodIds,
    toggleChecked,
    clearChecked,
    replaceCheckedFoodIds,
    pantryItems,
    upsertPantryItem,
    removePantryItem,
    clearPantryItems,
    replacePantryItems,
    cachedMealPlan,
    updateCachedMealPlan,
    linkActivePlan,
    loadSavedPlanIntoSession,
    applySubstitution,
    undoSubstitution,
    saveCurrentAsDefaultProfile,
    applySyncedDefaultProfile,
    restoreDefaultProfile,
    clearDefaultProfile,
    isSimulating: simulateMutation.isPending,
    simulationError: simulateMutation.isError ? simulateMutation.error : null,
    runSimulation,
    simulateFromCurrentParams,
  };
}
