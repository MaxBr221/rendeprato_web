import type {
  FoodResponse,
  PantryItemRequest,
  UserPantryItemResponse,
} from '../types/api';
import type { PantryItemEntry } from './storage';

export const PANTRY_MIN_GRAMS = 1;
export const PANTRY_MAX_GRAMS = 50000;

export function isValidPantryGrams(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= PANTRY_MIN_GRAMS &&
    value <= PANTRY_MAX_GRAMS
  );
}

export function clampPantryGrams(value: number): number {
  if (!Number.isFinite(value)) {
    return PANTRY_MIN_GRAMS;
  }
  return Math.min(
    PANTRY_MAX_GRAMS,
    Math.max(PANTRY_MIN_GRAMS, Math.round(value))
  );
}

export function toPantryItemRequests(
  items: readonly PantryItemEntry[]
): PantryItemRequest[] {
  return items.map(({ foodId, availableGrams }) => ({
    foodId,
    availableGrams,
  }));
}

export function mergePantryUpsert(
  items: readonly PantryItemEntry[],
  entry: PantryItemEntry
): PantryItemEntry[] {
  const normalizedEntry: PantryItemEntry = {
    ...entry,
    availableGrams: clampPantryGrams(entry.availableGrams),
  };
  const exists = items.some((item) => item.foodId === normalizedEntry.foodId);
  const next = exists
    ? items.map((item) =>
        item.foodId === normalizedEntry.foodId ? normalizedEntry : item
      )
    : [...items, normalizedEntry];
  return [...next].sort((a, b) => a.foodName.localeCompare(b.foodName, 'pt-BR'));
}

export function removePantryById(
  items: readonly PantryItemEntry[],
  foodId: number
): PantryItemEntry[] {
  return items.filter((item) => item.foodId !== foodId);
}

export function toPantryItemEntries(
  remoteItems: readonly UserPantryItemResponse[],
  existingItems: readonly PantryItemEntry[],
  catalogFoods: readonly FoodResponse[] = []
): PantryItemEntry[] {
  const localTagsById = new Map(
    existingItems.map((item) => [item.foodId, item.restrictionTags])
  );
  const catalogTagsById = new Map(
    catalogFoods.map((food) => [food.id, food.restrictionTags])
  );

  return remoteItems.map((item) => {
    const localTags = localTagsById.get(item.foodId);
    const resolvedTags =
      localTags && localTags.length > 0
        ? localTags
        : (catalogTagsById.get(item.foodId) ?? []);

    return {
      foodId: item.foodId,
      foodName: item.foodName,
      category: item.category,
      unitLabel: item.unitLabel,
      unitGrams: item.unitGrams,
      availableGrams: clampPantryGrams(item.availableGrams),
      restrictionTags: resolvedTags,
    };
  });
}
