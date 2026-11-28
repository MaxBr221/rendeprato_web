import { formatMarketSection, normalizeExclusionTags } from './format';
import type {
  FindSubstitutionsRequest,
  FoodCategory,
  FoodResponse,
  FoodSubstitutionOptionResponse,
  FoodSubstitutionsResponse,
  PlanSimulationResponse,
  ShoppingBasketItemResponse,
} from '../types/api';

export const MAX_SUBSTITUTION_OPTIONS = 3;

let substitutionRecordSeq = 0;

function createSubstitutionRecordId(sourceFoodId: number, targetFoodId: number): string {
  substitutionRecordSeq += 1;
  return `${sourceFoodId}->${targetFoodId}#${Date.now()}-${substitutionRecordSeq}`;
}

export function roundBrl(value: number): number {
  return Math.round(value * 100) / 100;
}

export function roundGrams1(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeUnitRatio(target: number, perUnit: number): number | null {
  return target > 0 && perUnit > 0 ? Math.max(1, Math.round(target / perUnit)) : null;
}

function estimateEquivalentUnits(
  payload: FindSubstitutionsRequest,
  category: FoodCategory | undefined,
  unitProteinGrams: number,
  unitCalories: number
): number {
  const isProteinPrimary = category === 'PROTEINA' || category === 'LEGUMINOSA';
  const primary = isProteinPrimary
    ? computeUnitRatio(payload.sourceTotalProteinGrams, unitProteinGrams)
    : computeUnitRatio(payload.sourceTotalCalories, unitCalories);
  const secondary = isProteinPrimary
    ? computeUnitRatio(payload.sourceTotalCalories, unitCalories)
    : computeUnitRatio(payload.sourceTotalProteinGrams, unitProteinGrams);

  return primary ?? secondary ?? 1;
}

/**
 * Motor determinístico de fallback para Troca Econômica sobre o catálogo /foods
 * enquanto BACK-006 não estiver exposto no servidor.
 */
export function computeCatalogSubstitutions(
  payload: FindSubstitutionsRequest,
  catalogFoods: FoodResponse[]
): FoodSubstitutionsResponse {
  const excludedSet = new Set(normalizeExclusionTags(payload.excludedTags));
  const sourceCatalogFood = catalogFoods.find((food) => food.id === payload.sourceFoodId);
  const resolvedCategory = payload.sourceCategory ?? sourceCatalogFood?.category;
  const sourceCustomUnitPrice = payload.customPricesBrl?.[payload.sourceFoodId];
  const effectiveSourceTotalPriceBrl =
    sourceCustomUnitPrice !== undefined && payload.sourceQuantity > 0
      ? roundBrl(sourceCustomUnitPrice * payload.sourceQuantity)
      : payload.sourceTotalPriceBrl;

  const options: Array<{
    option: FoodSubstitutionOptionResponse;
    proteinPerReal: number;
  }> = [];

  for (const food of catalogFoods) {
    if (food.id === payload.sourceFoodId) {
      continue;
    }
    if (resolvedCategory && food.category !== resolvedCategory) {
      continue;
    }
    const foodTags = normalizeExclusionTags(food.restrictionTags);
    if (foodTags.some((tag) => excludedSet.has(tag))) {
      continue;
    }

    const effectiveUnitPrice =
      payload.customPricesBrl?.[food.id] ?? food.defaultPriceBrl;
    if (!Number.isFinite(effectiveUnitPrice) || effectiveUnitPrice <= 0 || food.unitGrams <= 0) {
      continue;
    }

    const unitProteinGrams = (food.proteinPer100g * food.unitGrams) / 100;
    const unitCalories = (food.kcalPer100g * food.unitGrams) / 100;
    const suggestedQuantity = estimateEquivalentUnits(
      payload,
      resolvedCategory,
      unitProteinGrams,
      unitCalories
    );

    const totalPriceBrl = roundBrl(effectiveUnitPrice * suggestedQuantity);
    const savingsBrl = roundBrl(effectiveSourceTotalPriceBrl - totalPriceBrl);
    if (savingsBrl <= 0) {
      continue;
    }

    const totalProteinGrams = roundGrams1(unitProteinGrams * suggestedQuantity);
    const totalCalories = Math.round(unitCalories * suggestedQuantity);
    const savingsPct =
      effectiveSourceTotalPriceBrl > 0
        ? roundGrams1((savingsBrl / effectiveSourceTotalPriceBrl) * 100)
        : 0;
    const proteinDeltaGrams = roundGrams1(
      totalProteinGrams - payload.sourceTotalProteinGrams
    );
    const caloriesDelta = Math.round(totalCalories - payload.sourceTotalCalories);

    options.push({
      option: {
        foodId: food.id,
        name: food.name,
        category: food.category,
        marketSection: formatMarketSection(food.marketSection),
        suggestedQuantity,
        unitLabel: food.unitLabel,
        unitPriceBrl: roundBrl(effectiveUnitPrice),
        totalPriceBrl,
        totalProteinGrams,
        totalCalories,
        savingsBrl,
        savingsPct,
        proteinDeltaGrams,
        caloriesDelta,
      },
      proteinPerReal: food.proteinPerReal,
    });
  }

  options.sort(
    (a, b) =>
      b.option.savingsBrl - a.option.savingsBrl ||
      b.option.proteinDeltaGrams - a.option.proteinDeltaGrams ||
      b.proteinPerReal - a.proteinPerReal
  );

  return {
    sourceFoodId: payload.sourceFoodId,
    options: options.slice(0, MAX_SUBSTITUTION_OPTIONS).map((entry) => entry.option),
  };
}

export function recalculateBasketTotals(
  basket: PlanSimulationResponse,
  shoppingList: ShoppingBasketItemResponse[]
): PlanSimulationResponse {
  const estimatedTotalBrl = roundBrl(
    shoppingList.reduce((sum, item) => sum + item.totalPriceBrl, 0)
  );
  const remainingBudgetBrl = roundBrl(basket.weeklyBudgetBrl - estimatedTotalBrl);
  const weeklyProtein = shoppingList.reduce(
    (sum, item) => sum + item.totalProteinGrams,
    0
  );
  const weeklyCalories = shoppingList.reduce(
    (sum, item) => sum + item.totalCalories,
    0
  );

  return {
    ...basket,
    shoppingList,
    estimatedTotalBrl,
    remainingBudgetBrl,
    estimatedDailyProteinGrams: roundGrams1(weeklyProtein / 7),
    estimatedDailyCalories: Math.round(weeklyCalories / 7),
  };
}

function mergeBasketItems(
  existing: ShoppingBasketItemResponse,
  added: ShoppingBasketItemResponse
): ShoppingBasketItemResponse {
  const mergedTotalBrl = roundBrl(existing.totalPriceBrl + added.totalPriceBrl);
  const mergedQuantity = existing.quantity + added.quantity;
  return {
    ...existing,
    quantity: mergedQuantity,
    unitPriceBrl:
      mergedQuantity > 0
        ? roundBrl(mergedTotalBrl / mergedQuantity)
        : added.unitPriceBrl,
    totalPriceBrl: mergedTotalBrl,
    totalProteinGrams: roundGrams1(
      existing.totalProteinGrams + added.totalProteinGrams
    ),
    totalCalories: Math.round(existing.totalCalories + added.totalCalories),
  };
}

export interface BasketSubstitutionRecord {
  id: string;
  targetFoodId: number;
  sourceIndex: number;
  previousSourceItem: ShoppingBasketItemResponse;
  previousTargetItem: ShoppingBasketItemResponse | null;
  addedQuantity: number;
  addedTotalPriceBrl: number;
  addedProteinGrams: number;
  addedCalories: number;
  savingsBrl: number;
}

/**
 * Aplica uma Troca Econômica em 1 clique sobre a Cesta Semanal ativa,
 * mesclando quantidades e totais caso o substituto já conste na lista e retornando o snapshot reversível.
 */
export function applyBasketSubstitutionWithHistory(
  basket: PlanSimulationResponse,
  history: BasketSubstitutionRecord[],
  sourceFoodId: number,
  option: FoodSubstitutionOptionResponse
): {
  basket: PlanSimulationResponse;
  history: BasketSubstitutionRecord[];
} {
  const sourceIndex = basket.shoppingList.findIndex(
    (item) => item.foodId === sourceFoodId
  );
  if (sourceIndex === -1) {
    return { basket, history };
  }

  const previousSourceItem = { ...basket.shoppingList[sourceIndex] };
  const targetIndex = basket.shoppingList.findIndex(
    (item) => item.foodId === option.foodId && item.foodId !== sourceFoodId
  );
  const previousTargetItem =
    targetIndex !== -1 ? { ...basket.shoppingList[targetIndex] } : null;

  const replacementItem: ShoppingBasketItemResponse = {
    foodId: option.foodId,
    name: option.name,
    category: option.category,
    marketSection: option.marketSection,
    quantity: option.suggestedQuantity,
    unitLabel: option.unitLabel,
    unitPriceBrl: option.unitPriceBrl,
    totalPriceBrl: option.totalPriceBrl,
    totalProteinGrams: option.totalProteinGrams,
    totalCalories: option.totalCalories,
  };

  let nextShoppingList: ShoppingBasketItemResponse[];

  if (targetIndex === -1) {
    nextShoppingList = basket.shoppingList.map((item, idx) =>
      idx === sourceIndex ? replacementItem : item
    );
  } else {
    nextShoppingList = basket.shoppingList
      .map((item, idx) =>
        idx === targetIndex ? mergeBasketItems(item, replacementItem) : item
      )
      .filter((_, idx) => idx !== sourceIndex);
  }

  const record: BasketSubstitutionRecord = {
    id: createSubstitutionRecordId(sourceFoodId, option.foodId),
    targetFoodId: option.foodId,
    sourceIndex,
    previousSourceItem,
    previousTargetItem,
    addedQuantity: option.suggestedQuantity,
    addedTotalPriceBrl: option.totalPriceBrl,
    addedProteinGrams: option.totalProteinGrams,
    addedCalories: option.totalCalories,
    savingsBrl: option.savingsBrl,
  };

  return {
    basket: recalculateBasketTotals(basket, nextShoppingList),
    history: [...history, record],
  };
}

function restoreSourceItemWithoutDuplicating(
  list: ShoppingBasketItemResponse[],
  previousSourceItem: ShoppingBasketItemResponse,
  insertIndex: number
): ShoppingBasketItemResponse[] {
  const existingIdx = list.findIndex(
    (item) => item.foodId === previousSourceItem.foodId
  );
  if (existingIdx !== -1) {
    return list.map((item, idx) =>
      idx === existingIdx ? mergeBasketItems(item, previousSourceItem) : item
    );
  }
  const nextList = [...list];
  const boundedIndex = Math.min(insertIndex, nextList.length);
  nextList.splice(boundedIndex, 0, { ...previousSourceItem });
  return nextList;
}

/**
 * Reverte exatamente uma Troca Econômica aplicada anteriormente, restaurando o item original
 * (ou mesclando se esse foodId voltou à cesta em outra troca) com recálculo exato da Cesta Semanal.
 */
export function undoBasketSubstitution(
  basket: PlanSimulationResponse,
  history: BasketSubstitutionRecord[],
  recordId: string
): {
  basket: PlanSimulationResponse;
  history: BasketSubstitutionRecord[];
} {
  const record = history.find((entry) => entry.id === recordId);
  if (!record) {
    return { basket, history };
  }

  const nextHistory = history.filter((entry) => entry.id !== recordId);
  const targetIndex = basket.shoppingList.findIndex(
    (item) => item.foodId === record.targetFoodId
  );

  let nextShoppingList: ShoppingBasketItemResponse[] = [...basket.shoppingList];

  if (targetIndex === -1) {
    nextShoppingList = restoreSourceItemWithoutDuplicating(
      nextShoppingList,
      record.previousSourceItem,
      record.sourceIndex
    );
  } else {
    const currentTarget = nextShoppingList[targetIndex];
    const remainingQty = currentTarget.quantity - record.addedQuantity;

    if (remainingQty <= 0) {
      const existingSourceIdx = nextShoppingList.findIndex(
        (item) => item.foodId === record.previousSourceItem.foodId
      );
      if (existingSourceIdx !== -1 && existingSourceIdx !== targetIndex) {
        nextShoppingList = nextShoppingList
          .map((item, idx) =>
            idx === existingSourceIdx
              ? mergeBasketItems(item, record.previousSourceItem)
              : item
          )
          .filter((_, idx) => idx !== targetIndex);
      } else {
        nextShoppingList[targetIndex] = { ...record.previousSourceItem };
      }
    } else {
      if (
        record.previousTargetItem &&
        remainingQty === record.previousTargetItem.quantity
      ) {
        nextShoppingList[targetIndex] = { ...record.previousTargetItem };
      } else {
        const revertedTotalBrl = roundBrl(
          Math.max(0.01, currentTarget.totalPriceBrl - record.addedTotalPriceBrl)
        );
        nextShoppingList[targetIndex] = {
          ...currentTarget,
          quantity: remainingQty,
          unitPriceBrl: roundBrl(revertedTotalBrl / remainingQty),
          totalPriceBrl: revertedTotalBrl,
          totalProteinGrams: roundGrams1(
            Math.max(0, currentTarget.totalProteinGrams - record.addedProteinGrams)
          ),
          totalCalories: Math.max(0, currentTarget.totalCalories - record.addedCalories),
        };
      }
      nextShoppingList = restoreSourceItemWithoutDuplicating(
        nextShoppingList,
        record.previousSourceItem,
        record.sourceIndex
      );
    }
  }

  return {
    basket: recalculateBasketTotals(basket, nextShoppingList),
    history: nextHistory,
  };
}

export function sumAccumulatedSavings(
  history: readonly BasketSubstitutionRecord[]
): number {
  return roundBrl(history.reduce((sum, entry) => sum + entry.savingsBrl, 0));
}
