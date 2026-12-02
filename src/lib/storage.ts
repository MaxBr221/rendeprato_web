import type {
  FoodCategory,
  GoalType,
  PantryItemUsedResponse,
  PlanSimulationResponse,
  ShoppingBasketItemResponse,
  WeeklyMealPlanResponse,
  WeeklyPlanStatus,
} from '../types/api';
import {
  POSITIVE_INT_KEY_REGEX,
  isPlainRecord,
  isPositivePriceMap,
} from './format';
import { normalizeWeeklyMealPlanResponse } from './meal-plan';
import { isValidPantryGrams } from './pantry';
import type { BasketSubstitutionRecord } from './substitutions';

const CHECKED_ITEMS_STORAGE_KEY = 'rendeprato:market-checked-items:v1';
const ACTIVE_BASKET_STORAGE_KEY = 'rendeprato:active-basket:v1';
const INSTALL_DISMISSED_STORAGE_KEY = 'rendeprato:pwa-install-dismissed:v1';
const VISITOR_SIMULATED_STORAGE_KEY = 'rendeprato:visitor-simulated:v1';
const PANTRY_ITEMS_STORAGE_KEY = 'rendeprato:pantry-items:v1';

export interface PantryItemEntry {
  foodId: number;
  foodName: string;
  category: FoodCategory;
  unitLabel: string;
  unitGrams: number;
  availableGrams: number;
  restrictionTags: string[];
}

export interface CachedMealPlanEntry {
  signature: string;
  plan: WeeklyMealPlanResponse;
}

export interface ActivePlanLink {
  planId: number;
  title: string;
  status: WeeklyPlanStatus;
  itemIdsByFoodId: Record<number, number>;
}

export interface PersistedBasketSession {
  result: PlanSimulationResponse;
  weeklyBudgetInput: string;
  goal: GoalType;
  proteinTargetInput: string;
  excludedTags: string[];
  customPricesBrl: Record<number, number>;
  lastSimulatedCustomPrices: Record<number, number>;
  flyerOffers?: Record<number, number>;
  appliedSubstitutions?: BasketSubstitutionRecord[];
  cachedMealPlan?: CachedMealPlanEntry | null;
  activePlan?: ActivePlanLink | null;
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
  return isPlainRecord(value);
}

export function isGoalType(value: unknown): value is GoalType {
  return (
    value === 'HIPERTROFIA' ||
    value === 'EMAGRECIMENTO' ||
    value === 'ECONOMIA_SAUDAVEL'
  );
}

function isPantryItemUsedResponse(value: unknown): value is PantryItemUsedResponse {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.foodId === 'number' &&
    typeof value.name === 'string' &&
    typeof value.category === 'string' &&
    typeof value.availableGrams === 'number' &&
    typeof value.totalProteinGrams === 'number' &&
    typeof value.totalCalories === 'number'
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
    value.shoppingList.every(isShoppingBasketItem) &&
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

function isShoppingBasketItem(value: unknown): value is ShoppingBasketItemResponse {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.foodId === 'number' &&
    typeof value.name === 'string' &&
    typeof value.category === 'string' &&
    typeof value.marketSection === 'string' &&
    typeof value.quantity === 'number' &&
    typeof value.unitLabel === 'string' &&
    typeof value.unitPriceBrl === 'number' &&
    typeof value.totalPriceBrl === 'number' &&
    typeof value.totalProteinGrams === 'number' &&
    typeof value.totalCalories === 'number'
  );
}

function isSubstitutionRecord(value: unknown): value is BasketSubstitutionRecord {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.targetFoodId === 'number' &&
    typeof value.sourceIndex === 'number' &&
    isShoppingBasketItem(value.previousSourceItem) &&
    (value.previousTargetItem === null ||
      isShoppingBasketItem(value.previousTargetItem)) &&
    typeof value.addedQuantity === 'number' &&
    typeof value.addedTotalPriceBrl === 'number' &&
    typeof value.addedProteinGrams === 'number' &&
    typeof value.addedCalories === 'number' &&
    typeof value.savingsBrl === 'number'
  );
}

function parseCachedMealPlanEntry(value: unknown): CachedMealPlanEntry | null {
  if (!isPlainObject(value)) {
    return null;
  }
  if (typeof value.signature !== 'string' || value.signature.length === 0) {
    return null;
  }
  const normalizedPlan = normalizeWeeklyMealPlanResponse(value.plan, {
    requireExplicitSource: true,
  });
  if (!normalizedPlan) {
    return null;
  }
  return {
    signature: value.signature,
    plan: normalizedPlan,
  };
}

function parseActivePlanLink(value: unknown): ActivePlanLink | null {
  if (!isPlainObject(value)) {
    return null;
  }
  if (
    typeof value.planId !== 'number' ||
    !Number.isInteger(value.planId) ||
    value.planId <= 0 ||
    typeof value.title !== 'string' ||
    value.title.trim().length === 0 ||
    (value.status !== 'ACTIVE' && value.status !== 'COMPLETED') ||
    !isPlainObject(value.itemIdsByFoodId)
  ) {
    return null;
  }

  const itemIdsByFoodId: Record<number, number> = {};
  for (const [foodIdKey, itemId] of Object.entries(value.itemIdsByFoodId)) {
    if (
      !POSITIVE_INT_KEY_REGEX.test(foodIdKey) ||
      typeof itemId !== 'number' ||
      !Number.isInteger(itemId) ||
      itemId <= 0
    ) {
      return null;
    }
    itemIdsByFoodId[Number(foodIdKey)] = itemId;
  }

  return {
    planId: value.planId,
    title: value.title,
    status: value.status,
    itemIdsByFoodId,
  };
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
      !isPositivePriceMap(parsed.customPricesBrl) ||
      !isPositivePriceMap(parsed.lastSimulatedCustomPrices)
    ) {
      return null;
    }

    const appliedSubstitutions = Array.isArray(parsed.appliedSubstitutions)
      ? parsed.appliedSubstitutions.filter(isSubstitutionRecord)
      : [];

    const cachedMealPlan = parseCachedMealPlanEntry(parsed.cachedMealPlan);
    const activePlan = parseActivePlanLink(parsed.activePlan);
    const flyerOffers = isPositivePriceMap(parsed.flyerOffers) ? parsed.flyerOffers : {};

    const safeResult: PlanSimulationResponse = {
      ...parsed.result,
      ...(Array.isArray(parsed.result.pantryItemsUsed)
        ? {
            pantryItemsUsed: parsed.result.pantryItemsUsed.filter(
              isPantryItemUsedResponse
            ),
          }
        : {}),
    };

    return {
      result: safeResult,
      weeklyBudgetInput: parsed.weeklyBudgetInput,
      goal: parsed.goal,
      proteinTargetInput: parsed.proteinTargetInput,
      excludedTags: parsed.excludedTags,
      customPricesBrl: parsed.customPricesBrl,
      lastSimulatedCustomPrices: parsed.lastSimulatedCustomPrices,
      flyerOffers,
      appliedSubstitutions,
      cachedMealPlan,
      activePlan,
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

function isPantryItemEntry(value: unknown): value is PantryItemEntry {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.foodId === 'number' &&
    Number.isInteger(value.foodId) &&
    value.foodId > 0 &&
    typeof value.foodName === 'string' &&
    typeof value.category === 'string' &&
    typeof value.unitLabel === 'string' &&
    typeof value.unitGrams === 'number' &&
    value.unitGrams > 0 &&
    typeof value.availableGrams === 'number' &&
    isValidPantryGrams(value.availableGrams) &&
    Array.isArray(value.restrictionTags) &&
    value.restrictionTags.every((tag): tag is string => typeof tag === 'string')
  );
}

export function loadPantryItems(): PantryItemEntry[] {
  const raw = readStorageItem(PANTRY_ITEMS_STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isPantryItemEntry);
  } catch {
    return [];
  }
}

export function savePantryItems(items: PantryItemEntry[]): void {
  writeStorageItem(PANTRY_ITEMS_STORAGE_KEY, JSON.stringify(items));
}
