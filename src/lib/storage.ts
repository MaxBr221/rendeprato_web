import type { GoalType, PlanSimulationResponse } from '../types/api';

const CHECKED_ITEMS_STORAGE_KEY = 'rendeprato:market-checked-items:v1';
const ACTIVE_BASKET_STORAGE_KEY = 'rendeprato:active-basket:v1';
const INSTALL_DISMISSED_STORAGE_KEY = 'rendeprato:pwa-install-dismissed:v1';
const VISITOR_SIMULATED_STORAGE_KEY = 'rendeprato:visitor-simulated:v1';

export interface PersistedBasketSession {
  result: PlanSimulationResponse;
  weeklyBudgetInput: string;
  goal: GoalType;
  proteinTargetInput: string;
  excludedTags: string[];
  customPricesBrl: Record<number, number>;
  lastSimulatedCustomPrices: Record<number, number>;
}

export function readStorageItem(key: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageItem(key: string, value: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restriction errors.
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isPriceRecord(value: unknown): value is Record<number, number> {
  if (!isPlainObject(value)) {
    return false;
  }
  return Object.entries(value).every(
    ([key, val]) =>
      Number.isInteger(Number(key)) && typeof val === 'number' && Number.isFinite(val)
  );
}

export function isGoalType(value: unknown): value is GoalType {
  return (
    value === 'HIPERTROFIA' ||
    value === 'EMAGRECIMENTO' ||
    value === 'ECONOMIA_SAUDAVEL'
  );
}

function isPlanSimulationResponse(value: unknown): value is PlanSimulationResponse {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    isGoalType(value.goal) &&
    typeof value.weeklyBudgetBrl === 'number' &&
    typeof value.estimatedTotalBrl === 'number' &&
    typeof value.remainingBudgetBrl === 'number' &&
    typeof value.targetDailyProteinGrams === 'number' &&
    typeof value.estimatedDailyProteinGrams === 'number' &&
    typeof value.estimatedDailyCalories === 'number' &&
    Array.isArray(value.shoppingList) &&
    Array.isArray(value.notes)
  );
}

export function loadCheckedFoodIds(): number[] {
  const raw = readStorageItem(CHECKED_ITEMS_STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (id): id is number => typeof id === 'number' && Number.isInteger(id)
    );
  } catch {
    return [];
  }
}

export function saveCheckedFoodIds(foodIds: number[]): void {
  writeStorageItem(CHECKED_ITEMS_STORAGE_KEY, JSON.stringify(foodIds));
}

export function loadActiveBasketSession(): PersistedBasketSession | null {
  const raw = readStorageItem(ACTIVE_BASKET_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return null;
    }
    if (
      !isPlanSimulationResponse(parsed.result) ||
      typeof parsed.weeklyBudgetInput !== 'string' ||
      !isGoalType(parsed.goal) ||
      typeof parsed.proteinTargetInput !== 'string' ||
      !Array.isArray(parsed.excludedTags) ||
      !parsed.excludedTags.every((tag): tag is string => typeof tag === 'string') ||
      !isPriceRecord(parsed.customPricesBrl) ||
      !isPriceRecord(parsed.lastSimulatedCustomPrices)
    ) {
      return null;
    }

    return {
      result: parsed.result,
      weeklyBudgetInput: parsed.weeklyBudgetInput,
      goal: parsed.goal,
      proteinTargetInput: parsed.proteinTargetInput,
      excludedTags: parsed.excludedTags,
      customPricesBrl: parsed.customPricesBrl,
      lastSimulatedCustomPrices: parsed.lastSimulatedCustomPrices,
    };
  } catch {
    return null;
  }
}

export function saveActiveBasketSession(session: PersistedBasketSession | null): void {
  writeStorageItem(
    ACTIVE_BASKET_STORAGE_KEY,
    session ? JSON.stringify(session) : null
  );
}

export function loadInstallPromptDismissed(): boolean {
  return readStorageItem(INSTALL_DISMISSED_STORAGE_KEY) === 'true';
}

export function saveInstallPromptDismissed(dismissed: boolean): void {
  writeStorageItem(INSTALL_DISMISSED_STORAGE_KEY, dismissed ? 'true' : null);
}

export function loadVisitorSimulated(): boolean {
  return readStorageItem(VISITOR_SIMULATED_STORAGE_KEY) === 'true';
}

export function saveVisitorSimulated(simulated: boolean): void {
  writeStorageItem(VISITOR_SIMULATED_STORAGE_KEY, simulated ? 'true' : null);
}
