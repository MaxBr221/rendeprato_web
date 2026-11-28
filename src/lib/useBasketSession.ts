import { useCallback, useEffect, useState } from 'react';
import { useSimulatePlanMutation } from './api-hooks';
import { parseBrlInput } from './format';
import {
  loadActiveBasketSession,
  loadCheckedFoodIds,
  loadVisitorSimulated,
  saveActiveBasketSession,
  saveCheckedFoodIds,
  saveVisitorSimulated,
} from './storage';
import {
  localUserPreferencesAdapter,
  parseDefaultProfileFromInputs,
  toDefaultProfileFormFields,
  type DefaultProfilePreferences,
  type UserPreferencesPort,
} from './user-preferences';
import type {
  GoalType,
  PlanSimulationRequest,
  PlanSimulationResponse,
} from '../types/api';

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

  const [activeBasket, setActiveBasket] = useState<PlanSimulationResponse | null>(
    () => initialSession?.result ?? null
  );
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
  const [lastSimulatedCustomPrices, setLastSimulatedCustomPrices] = useState<
    Record<number, number>
  >(() => initialSession?.lastSimulatedCustomPrices ?? {});
  const [checkedFoodIds, setCheckedFoodIds] = useState<number[]>(() =>
    loadCheckedFoodIds()
  );

  useEffect(() => {
    saveCheckedFoodIds(checkedFoodIds);
  }, [checkedFoodIds]);

  useEffect(() => {
    if (!activeBasket) {
      return;
    }
    saveActiveBasketSession({
      result: activeBasket,
      weeklyBudgetInput,
      goal,
      proteinTargetInput,
      excludedTags,
      customPricesBrl,
      lastSimulatedCustomPrices,
    });
  }, [
    activeBasket,
    weeklyBudgetInput,
    goal,
    proteinTargetInput,
    excludedTags,
    customPricesBrl,
    lastSimulatedCustomPrices,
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

  const toggleChecked = useCallback((foodId: number) => {
    setCheckedFoodIds((prev) =>
      prev.includes(foodId) ? prev.filter((id) => id !== foodId) : [...prev, foodId]
    );
  }, []);

  const clearChecked = useCallback(() => {
    setCheckedFoodIds([]);
  }, []);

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

  function runSimulation(
    request: PlanSimulationRequest,
    options: { mode?: SimulationMode; onSuccess?: () => void } = {}
  ) {
    const mode = options.mode ?? 'new';
    const snapshotCustomPrices = request.customPricesBrl
      ? { ...request.customPricesBrl }
      : {};

    simulateMutation.mutate(request, {
      onSuccess: (data) => {
        setActiveBasket(data);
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

  function buildRequestFromCurrentParams(): PlanSimulationRequest | null {
    const parsedBudget = parseBrlInput(weeklyBudgetInput);
    if (parsedBudget === null || parsedBudget < 30 || parsedBudget > 5000) {
      return null;
    }

    const trimmedProtein = proteinTargetInput.trim();
    const parsedProtein = trimmedProtein.length > 0 ? Number(trimmedProtein) : undefined;
    const customCount = Object.keys(customPricesBrl).length;

    return {
      weeklyBudgetBrl: parsedBudget,
      goal,
      ...(parsedProtein !== undefined && Number.isInteger(parsedProtein)
        ? { dailyProteinTargetGrams: parsedProtein }
        : {}),
      ...(excludedTags.length > 0 ? { excludedTags } : {}),
      ...(customCount > 0 ? { customPricesBrl } : {}),
    };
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

  return {
    hasInitialSession: initialSession !== null,
    hasVisitorSimulated,
    activeBasket,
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
    lastSimulatedCustomPrices,
    setCustomPrice,
    removeCustomPrice,
    clearCustomPrices,
    checkedFoodIds,
    toggleChecked,
    clearChecked,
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
