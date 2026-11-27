import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PROFILE_STORAGE_KEY,
  localUserPreferencesAdapter,
  type DefaultProfilePreferences,
} from './user-preferences';

describe('UserPreferencesPort (localUserPreferencesAdapter)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, loads, and clears Perfil Padrão preferences', () => {
    expect(localUserPreferencesAdapter.loadDefaultProfile()).toBeNull();

    const profile: DefaultProfilePreferences = {
      weeklyBudgetBrl: 180,
      goal: 'EMAGRECIMENTO',
      dailyProteinTargetGrams: 110,
      excludedTags: ['lactose', 'alto_sodio'],
    };

    localUserPreferencesAdapter.saveDefaultProfile(profile);
    expect(localUserPreferencesAdapter.loadDefaultProfile()).toEqual(profile);

    localUserPreferencesAdapter.clearDefaultProfile();
    expect(localUserPreferencesAdapter.loadDefaultProfile()).toBeNull();
  });

  it('rejects malformed JSON and out-of-bounds Perfil Padrão values', () => {
    window.localStorage.setItem(DEFAULT_PROFILE_STORAGE_KEY, '{invalid-json');
    expect(localUserPreferencesAdapter.loadDefaultProfile()).toBeNull();

    const invalidPayloads = [
      {
        weeklyBudgetBrl: 'abc',
        goal: 'EMAGRECIMENTO',
        dailyProteinTargetGrams: 110,
        excludedTags: [],
      },
      {
        weeklyBudgetBrl: 15,
        goal: 'EMAGRECIMENTO',
        dailyProteinTargetGrams: 110,
        excludedTags: [],
      },
      {
        weeklyBudgetBrl: 180,
        goal: 'EMAGRECIMENTO',
        dailyProteinTargetGrams: 999,
        excludedTags: [],
      },
      {
        weeklyBudgetBrl: 180,
        goal: 'INVALID_GOAL',
        dailyProteinTargetGrams: null,
        excludedTags: [],
      },
    ];

    for (const payload of invalidPayloads) {
      window.localStorage.setItem(
        DEFAULT_PROFILE_STORAGE_KEY,
        JSON.stringify(payload)
      );
      expect(localUserPreferencesAdapter.loadDefaultProfile()).toBeNull();
    }
  });
});
