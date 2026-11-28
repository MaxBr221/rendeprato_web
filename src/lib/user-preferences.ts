import type {
  GoalType,
  UpdateUserProfileRequest,
  UserProfileResponse,
} from '../types/api';
import {
  formatPriceForInput,
  normalizeExclusionTags,
  parseBrlInput,
} from './format';
import {
  isGoalType,
  isPlainObject,
  readStorageItem,
  writeStorageItem,
} from './storage';

export const DEFAULT_PROFILE_STORAGE_KEY = 'rendeprato:default-profile:v1';

export interface DefaultProfilePreferences {
  weeklyBudgetBrl: number;
  goal: GoalType;
  dailyProteinTargetGrams: number | null;
  excludedTags: string[];
}

export interface DefaultProfileFormFields {
  weeklyBudgetInput: string;
  goal: GoalType;
  proteinTargetInput: string;
  excludedTags: string[];
}

export interface UserPreferencesPort {
  loadDefaultProfile: () => DefaultProfilePreferences | null;
  saveDefaultProfile: (profile: DefaultProfilePreferences) => void;
  clearDefaultProfile: () => void;
}

export function isValidWeeklyBudget(value: number): boolean {
  return Number.isFinite(value) && value >= 30 && value <= 5000;
}

export function isValidProteinTarget(value: number): boolean {
  return Number.isInteger(value) && value >= 30 && value <= 350;
}

export function parseDefaultProfileFromInputs(
  fields: DefaultProfileFormFields
): DefaultProfilePreferences | null {
  const parsedBudget = parseBrlInput(fields.weeklyBudgetInput);
  if (parsedBudget === null || !isValidWeeklyBudget(parsedBudget)) {
    return null;
  }

  const trimmedProtein = fields.proteinTargetInput.trim();
  let dailyProteinTargetGrams: number | null = null;
  if (trimmedProtein.length > 0) {
    const parsedProtein = Number(trimmedProtein);
    if (!isValidProteinTarget(parsedProtein)) {
      return null;
    }
    dailyProteinTargetGrams = parsedProtein;
  }

  return {
    weeklyBudgetBrl: parsedBudget,
    goal: fields.goal,
    dailyProteinTargetGrams,
    excludedTags: normalizeExclusionTags(fields.excludedTags),
  };
}

export function toDefaultProfileFormFields(
  profile: DefaultProfilePreferences
): DefaultProfileFormFields {
  return {
    weeklyBudgetInput: formatPriceForInput(profile.weeklyBudgetBrl),
    goal: profile.goal,
    proteinTargetInput:
      profile.dailyProteinTargetGrams !== null
        ? String(profile.dailyProteinTargetGrams)
        : '',
    excludedTags: [...profile.excludedTags],
  };
}

export function areDefaultProfilesEqual(
  saved: DefaultProfilePreferences,
  currentFields: DefaultProfileFormFields
): boolean {
  const parsedCurrent = parseDefaultProfileFromInputs(currentFields);
  if (!parsedCurrent) {
    return false;
  }
  const tagsSaved = [...saved.excludedTags].sort();
  const tagsCurrent = [...parsedCurrent.excludedTags].sort();
  return (
    saved.weeklyBudgetBrl === parsedCurrent.weeklyBudgetBrl &&
    saved.goal === parsedCurrent.goal &&
    saved.dailyProteinTargetGrams === parsedCurrent.dailyProteinTargetGrams &&
    tagsSaved.length === tagsCurrent.length &&
    tagsSaved.every((tag, idx) => tag === tagsCurrent[idx])
  );
}

function validateDefaultProfile(value: unknown): DefaultProfilePreferences | null {
  if (!isPlainObject(value)) {
    return null;
  }
  if (
    typeof value.weeklyBudgetBrl !== 'number' ||
    !isValidWeeklyBudget(value.weeklyBudgetBrl) ||
    !isGoalType(value.goal) ||
    (value.dailyProteinTargetGrams !== null &&
      (typeof value.dailyProteinTargetGrams !== 'number' ||
        !isValidProteinTarget(value.dailyProteinTargetGrams))) ||
    !Array.isArray(value.excludedTags) ||
    !value.excludedTags.every((tag): tag is string => typeof tag === 'string')
  ) {
    return null;
  }

  return {
    weeklyBudgetBrl: Math.round(value.weeklyBudgetBrl * 100) / 100,
    goal: value.goal,
    dailyProteinTargetGrams: value.dailyProteinTargetGrams,
    excludedTags: normalizeExclusionTags(value.excludedTags),
  };
}

/**
 * Adaptador local-first da porta UserPreferencesPort.
 * Será conectado aos endpoints GET/PUT /api/v1/users/me quando FRONT-001/BACK-003 entrarem.
 */
export const localUserPreferencesAdapter: UserPreferencesPort = {
  loadDefaultProfile(): DefaultProfilePreferences | null {
    const raw = readStorageItem(DEFAULT_PROFILE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    try {
      return validateDefaultProfile(JSON.parse(raw));
    } catch {
      return null;
    }
  },

  saveDefaultProfile(profile: DefaultProfilePreferences): void {
    const validated = validateDefaultProfile(profile);
    if (!validated) {
      return;
    }
    writeStorageItem(DEFAULT_PROFILE_STORAGE_KEY, JSON.stringify(validated));
  },

  clearDefaultProfile(): void {
    writeStorageItem(DEFAULT_PROFILE_STORAGE_KEY, null);
  },
};

export function profileFromUserResponse(
  user: UserProfileResponse
): DefaultProfilePreferences | null {
  return validateDefaultProfile({
    weeklyBudgetBrl: user.defaultWeeklyBudgetBrl,
    goal: user.defaultGoal,
    dailyProteinTargetGrams: user.defaultDailyProteinTargetGrams,
    excludedTags: user.defaultExcludedTags,
  });
}

export function toUpdateUserProfileRequest(
  name: string,
  profile: DefaultProfilePreferences | null
): UpdateUserProfileRequest {
  if (!profile) {
    return { name };
  }
  return {
    name,
    defaultWeeklyBudgetBrl: profile.weeklyBudgetBrl,
    defaultGoal: profile.goal,
    defaultDailyProteinTargetGrams: profile.dailyProteinTargetGrams,
    defaultExcludedTags: profile.excludedTags,
  };
}
