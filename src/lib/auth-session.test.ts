import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthTokenResponse } from '../types/api';
import {
  AUTH_SESSION_STORAGE_KEY,
  loadAuthSession,
  saveAuthSession,
  subscribeAuthSession,
  toAuthSession,
} from './auth-session';

const SAMPLE_AUTH_RESPONSE: AuthTokenResponse = {
  tokenType: 'Bearer',
  accessToken: 'access-jwt-1',
  refreshToken: 'refresh-opaque-1',
  expiresInSeconds: 900,
  user: {
    id: 7,
    name: 'Maria Silva',
    email: 'maria@rendeprato.com.br',
    role: 'USER',
    defaultWeeklyBudgetBrl: 180,
    defaultGoal: 'EMAGRECIMENTO',
    defaultDailyProteinTargetGrams: 110,
    defaultExcludedTags: ['lactose'],
    createdAt: '2026-11-27T12:00:00Z',
  },
};

describe('AuthSessionStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists, loads, clears, and notifies subscribers on Sessão Autenticada changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAuthSession(listener);

    expect(loadAuthSession()).toBeNull();

    const session = toAuthSession(SAMPLE_AUTH_RESPONSE, 1_000_000);
    expect(session.expiresAtMs).toBe(1_900_000);

    saveAuthSession(session);
    expect(loadAuthSession()).toEqual(session);
    expect(listener).toHaveBeenLastCalledWith({ session, expired: false });

    saveAuthSession(null);
    expect(loadAuthSession()).toBeNull();
    expect(listener).toHaveBeenLastCalledWith({ session: null, expired: false });

    saveAuthSession(null, { expired: true });
    expect(listener).toHaveBeenLastCalledWith({ session: null, expired: true });

    unsubscribe();
  });

  it('ignores corrupted JSON and invalid Sessão Autenticada payloads', () => {
    window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, '{broken');
    expect(loadAuthSession()).toBeNull();

    window.localStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({ accessToken: '', refreshToken: 'r', user: {} })
    );
    expect(loadAuthSession()).toBeNull();
  });
});
