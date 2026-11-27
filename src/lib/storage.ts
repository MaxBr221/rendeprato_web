const CHECKED_ITEMS_STORAGE_KEY = 'rendeprato:market-checked-items:v1';

export function loadCheckedFoodIds(): number[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(CHECKED_ITEMS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id));
  } catch {
    return [];
  }
}

export function saveCheckedFoodIds(foodIds: number[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(CHECKED_ITEMS_STORAGE_KEY, JSON.stringify(foodIds));
  } catch {
    // Ignore storage quota or private-mode restriction errors.
  }
}
