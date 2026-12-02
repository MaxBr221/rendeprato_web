import {
  mergePricesWithFlyerOffers,
  toPromotionalFoodIds,
  type FoodPriceMap,
} from './flyer';
import { GOAL_METADATA, isPlainRecord } from './format';
import { toPantryItemRequests } from './pantry';
import type { ActivePlanLink, PantryItemEntry } from './storage';
import type {
  CreateWeeklyPlanRequest,
  GoalType,
  PlanSimulationRequest,
  PlanSimulationResponse,
  ShoppingBasketItemResponse,
  UserFoodPriceResponse,
  WeeklyPlanDetailResponse,
  WeeklyPlanSummaryResponse,
} from '../types/api';

const VALID_GOALS = new Set<GoalType>([
  'HIPERTROFIA',
  'EMAGRECIMENTO',
  'ECONOMIA_SAUDAVEL',
]);

/**
 * Monta o payload de simulação da Cesta Semanal mesclando Preços de Prateleira e Ofertas de Encarte ativas.
 */
export function buildPlanSimulationRequest(params: {
  weeklyBudgetBrl: number;
  goal: GoalType;
  dailyProteinTargetGrams?: number;
  excludedTags: string[];
  customPricesBrl: FoodPriceMap;
  flyerOffers?: FoodPriceMap;
  pantryItems: PantryItemEntry[];
}): PlanSimulationRequest {
  const effectivePrices = mergePricesWithFlyerOffers(
    params.customPricesBrl,
    params.flyerOffers ?? {}
  );
  const promotionalFoodIds = toPromotionalFoodIds(params.flyerOffers ?? {});

  return {
    weeklyBudgetBrl: params.weeklyBudgetBrl,
    goal: params.goal,
    ...(params.dailyProteinTargetGrams !== undefined &&
    Number.isInteger(params.dailyProteinTargetGrams)
      ? { dailyProteinTargetGrams: params.dailyProteinTargetGrams }
      : {}),
    ...(params.excludedTags.length > 0 ? { excludedTags: params.excludedTags } : {}),
    ...(Object.keys(effectivePrices).length > 0
      ? { customPricesBrl: effectivePrices }
      : {}),
    ...(promotionalFoodIds.length > 0 ? { promotionalFoodIds } : {}),
    pantryItems: toPantryItemRequests(params.pantryItems),
  };
}

/**
 * Gera um título amigável automático para salvar a Cesta Semanal como Plano Semanal.
 */
export function buildDefaultPlanTitle(
  goal: GoalType,
  referenceDate: Date = new Date()
): string {
  const goalLabel = GOAL_METADATA[goal].label;
  const day = String(referenceDate.getDate()).padStart(2, '0');
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  return `Cesta ${goalLabel} — ${day}/${month}`.slice(0, 120);
}

/**
 * Converte a Cesta Semanal ativa em payload de criação de Plano Semanal (BACK-007).
 */
export function toCreateWeeklyPlanRequest(
  basket: PlanSimulationResponse,
  excludedTags: string[],
  customPricesBrl: Record<number, number>,
  title?: string
): CreateWeeklyPlanRequest {
  const normalizedTitle = (title ?? '').trim() || buildDefaultPlanTitle(basket.goal);

  const items = basket.shoppingList.map((item) => {
    const effectivePrice = customPricesBrl[item.foodId] ?? item.unitPriceBrl;
    return {
      foodId: item.foodId,
      quantity: item.quantity,
      unitPriceBrl: Math.round(effectivePrice * 100) / 100,
    };
  });

  const pantryUsed = (basket.pantryItemsUsed ?? []).map((entry) => ({
    foodId: entry.foodId,
    availableGrams: entry.availableGrams,
  }));

  return {
    title: normalizedTitle,
    goal: basket.goal,
    weeklyBudgetBrl: Math.round(basket.weeklyBudgetBrl * 100) / 100,
    targetDailyProteinGrams: basket.targetDailyProteinGrams,
    excludedTags,
    items,
    pantryItems: pantryUsed,
  };
}

/**
 * Extrai metadados de vínculo de um Plano Semanal retornado pela API.
 */
export function toActivePlanLink(detail: WeeklyPlanDetailResponse): ActivePlanLink {
  const itemIdsByFoodId: Record<number, number> = {};
  for (const item of detail.items) {
    itemIdsByFoodId[item.foodId] = item.id;
  }

  return {
    planId: detail.id,
    title: detail.title,
    status: detail.status,
    itemIdsByFoodId,
  };
}

/**
 * Projeta um detalhe de Plano Semanal para o item resumido exibido no histórico.
 */
export function toWeeklyPlanSummary(
  detail: WeeklyPlanDetailResponse
): WeeklyPlanSummaryResponse {
  return {
    id: detail.id,
    title: detail.title,
    status: detail.status,
    goal: detail.goal,
    weeklyBudgetBrl: detail.weeklyBudgetBrl,
    estimatedTotalBrl: detail.estimatedTotalBrl,
    checkedItemsTotalBrl: detail.checkedItemsTotalBrl,
    remainingBudgetBrl: detail.remainingBudgetBrl,
    overBudget: detail.overBudget,
    totalItemsCount: detail.totalItemsCount,
    checkedItemsCount: detail.checkedItemsCount,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  };
}

/**
 * Reconstrói a Cesta Semanal local, itens marcados e vínculo ativo a partir de um Plano Semanal salvo.
 */
export function fromWeeklyPlanDetail(detail: WeeklyPlanDetailResponse): {
  result: PlanSimulationResponse;
  checkedFoodIds: number[];
  activePlan: ActivePlanLink;
  excludedTags: string[];
} {
  const shoppingList: ShoppingBasketItemResponse[] = detail.items.map((item) => ({
    foodId: item.foodId,
    name: item.name,
    category: item.category,
    marketSection: item.marketSection,
    quantity: item.quantity,
    unitLabel: item.unitLabel,
    unitPriceBrl: item.unitPriceBrl,
    totalPriceBrl: item.totalPriceBrl,
    totalProteinGrams: item.totalProteinGrams,
    totalCalories: item.totalCalories,
  }));

  const checkedFoodIds = detail.items
    .filter((item) => item.checked)
    .map((item) => item.foodId);

  return {
    result: {
      goal: detail.goal,
      weeklyBudgetBrl: detail.weeklyBudgetBrl,
      estimatedTotalBrl: detail.estimatedTotalBrl,
      remainingBudgetBrl: detail.remainingBudgetBrl,
      targetDailyProteinGrams: detail.targetDailyProteinGrams,
      estimatedDailyProteinGrams: detail.estimatedDailyProteinGrams,
      estimatedDailyCalories: detail.estimatedDailyCalories,
      shoppingList,
      pantryItemsUsed: detail.pantryItemsUsed,
      notes: detail.notes,
    },
    checkedFoodIds,
    activePlan: toActivePlanLink(detail),
    excludedTags: detail.excludedTags ?? [],
  };
}

function isValidPlanSummaryRecord(value: unknown): value is WeeklyPlanSummaryResponse {
  if (!isPlainRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'number' &&
    Number.isInteger(value.id) &&
    value.id > 0 &&
    typeof value.title === 'string' &&
    (value.status === 'ACTIVE' || value.status === 'COMPLETED') &&
    typeof value.goal === 'string' &&
    VALID_GOALS.has(value.goal as GoalType) &&
    typeof value.weeklyBudgetBrl === 'number' &&
    typeof value.estimatedTotalBrl === 'number' &&
    typeof value.totalItemsCount === 'number' &&
    typeof value.checkedItemsCount === 'number'
  );
}

/**
 * Valida a resposta JSON da lista de Preços Personalizados da conta na fronteira HTTP.
 */
export function normalizeUserFoodPricesResponse(
  raw: unknown
): UserFoodPriceResponse[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  for (const item of raw) {
    if (
      !isPlainRecord(item) ||
      typeof item.foodId !== 'number' ||
      !Number.isInteger(item.foodId) ||
      item.foodId <= 0 ||
      typeof item.foodName !== 'string' ||
      typeof item.unitLabel !== 'string' ||
      typeof item.defaultPriceBrl !== 'number' ||
      !Number.isFinite(item.defaultPriceBrl) ||
      typeof item.customPriceBrl !== 'number' ||
      !Number.isFinite(item.customPriceBrl) ||
      item.customPriceBrl <= 0
    ) {
      return null;
    }
  }
  return raw as UserFoodPriceResponse[];
}

/**
 * Valida a resposta JSON da listagem de histórico de Planos Semanais na fronteira HTTP.
 */
export function normalizeWeeklyPlanSummariesResponse(
  raw: unknown
): WeeklyPlanSummaryResponse[] | null {
  if (!Array.isArray(raw) || !raw.every(isValidPlanSummaryRecord)) {
    return null;
  }
  return raw;
}

/**
 * Valida o detalhe completo de um Plano Semanal na fronteira HTTP.
 */
export function normalizeWeeklyPlanDetailResponse(
  raw: unknown
): WeeklyPlanDetailResponse | null {
  if (!isValidPlanSummaryRecord(raw)) {
    return null;
  }
  const obj = raw as unknown as Record<string, unknown>;
  if (
    typeof obj.targetDailyProteinGrams !== 'number' ||
    typeof obj.estimatedDailyProteinGrams !== 'number' ||
    typeof obj.estimatedDailyCalories !== 'number' ||
    !Array.isArray(obj.items)
  ) {
    return null;
  }
  for (const item of obj.items) {
    if (
      !isPlainRecord(item) ||
      typeof item.id !== 'number' ||
      !Number.isInteger(item.id) ||
      item.id <= 0 ||
      typeof item.foodId !== 'number' ||
      !Number.isInteger(item.foodId) ||
      item.foodId <= 0 ||
      typeof item.name !== 'string' ||
      typeof item.quantity !== 'number' ||
      typeof item.unitLabel !== 'string' ||
      typeof item.unitPriceBrl !== 'number' ||
      typeof item.totalPriceBrl !== 'number' ||
      typeof item.checked !== 'boolean'
    ) {
      return null;
    }
  }
  return {
    ...(raw as WeeklyPlanDetailResponse),
    excludedTags: Array.isArray(obj.excludedTags)
      ? obj.excludedTags.filter((tag): tag is string => typeof tag === 'string')
      : [],
    pantryItemsUsed: Array.isArray(obj.pantryItemsUsed)
      ? (obj.pantryItemsUsed as WeeklyPlanDetailResponse['pantryItemsUsed'])
      : [],
    notes: Array.isArray(obj.notes)
      ? obj.notes.filter((note): note is string => typeof note === 'string')
      : [],
  };
}
