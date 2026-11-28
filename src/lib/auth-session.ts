import type { AuthTokenResponse, UserProfileResponse, UserRole } from '../types/api';
import {
  isGoalType,
  isPlainObject,
  readStorageItem,
  writeStorageItem,
} from './storage';

export const AUTH_SESSION_STORAGE_KEY = 'rendeprato:auth-session:v1';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  user: UserProfileResponse;
}

export interface AuthSessionEvent {
  session: AuthSession | null;
  expired: boolean;
}

type SessionListener = (event: AuthSessionEvent) => void;

const listeners = new Set<SessionListener>();

function isUserRole(value: unknown): value is UserRole {
  return value === 'USER' || value === 'PROFESSIONAL' || value === 'ADMIN';
}

function isUserProfileResponse(value: unknown): value is UserProfileResponse {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.id === 'number' &&
    Number.isInteger(value.id) &&
    typeof value.name === 'string' &&
    typeof value.email === 'string' &&
    isUserRole(value.role) &&
    (value.defaultWeeklyBudgetBrl === null ||
      typeof value.defaultWeeklyBudgetBrl === 'number') &&
    (value.defaultGoal === null || isGoalType(value.defaultGoal)) &&
    (value.defaultDailyProteinTargetGrams === null ||
      typeof value.defaultDailyProteinTargetGrams === 'number') &&
    Array.isArray(value.defaultExcludedTags) &&
    value.defaultExcludedTags.every((tag): tag is string => typeof tag === 'string') &&
    typeof value.createdAt === 'string'
  );
}

function isAuthSession(value: unknown): value is AuthSession {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.accessToken === 'string' &&
    value.accessToken.trim().length > 0 &&
    typeof value.refreshToken === 'string' &&
    value.refreshToken.trim().length > 0 &&
    typeof value.expiresAtMs === 'number' &&
    Number.isFinite(value.expiresAtMs) &&
    isUserProfileResponse(value.user)
  );
}

function notifyListeners(event: AuthSessionEvent): void {
  for (const listener of listeners) {
    listener(event);
  }
}

export function subscribeAuthSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toAuthSession(
  response: AuthTokenResponse,
  nowMs: number = Date.now()
): AuthSession {
  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    expiresAtMs: nowMs + response.expiresInSeconds * 1000,
    user: response.user,
  };
}

export function loadAuthSession(): AuthSession | null {
  const raw = readStorageItem(AUTH_SESSION_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isAuthSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(
  session: AuthSession | null,
  options?: { expired?: boolean }
): void {
  writeStorageItem(
    AUTH_SESSION_STORAGE_KEY,
    session ? JSON.stringify(session) : null
  );
  notifyListeners({
    session,
    expired: Boolean(options?.expired && session === null),
  });
}

export function updateAuthSessionUser(user: UserProfileResponse): void {
  const current = loadAuthSession();
  if (!current) {
    return;
  }
  saveAuthSession({
    ...current,
    user,
  });
}
