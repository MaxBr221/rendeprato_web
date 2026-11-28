import { useCallback, useEffect, useState } from 'react';
import { ApiError, rendePratoApi } from './api-client';
import {
  loadAuthSession,
  saveAuthSession,
  subscribeAuthSession,
  toAuthSession,
  updateAuthSessionUser,
  type AuthSession,
} from './auth-session';
import type {
  LoginRequest,
  RegisterRequest,
  UpdateUserProfileRequest,
  UserProfileResponse,
} from '../types/api';

export function useAuthSession() {
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadAuthSession()
  );
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [authError, setAuthError] = useState<ApiError | null>(null);

  useEffect(() => {
    return subscribeAuthSession((event) => {
      setSession(event.session);
      if (event.expired) {
        setSessionExpired(true);
      } else if (event.session !== null) {
        setSessionExpired(false);
      }
    });
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const dismissExpiredNotice = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const runAuthAction = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      setIsBusy(true);
      setAuthError(null);
      try {
        return await action();
      } catch (error) {
        if (error instanceof ApiError) {
          setAuthError(error);
        }
        throw error;
      } finally {
        setIsBusy(false);
      }
    },
    []
  );

  const login = useCallback(
    (payload: LoginRequest): Promise<AuthSession> =>
      runAuthAction(async () => {
        const response = await rendePratoApi.login(payload);
        const nextSession = toAuthSession(response);
        saveAuthSession(nextSession);
        return nextSession;
      }),
    [runAuthAction]
  );

  const register = useCallback(
    (payload: RegisterRequest): Promise<AuthSession> =>
      runAuthAction(async () => {
        const response = await rendePratoApi.register(payload);
        const nextSession = toAuthSession(response);
        saveAuthSession(nextSession);
        return nextSession;
      }),
    [runAuthAction]
  );

  const updateProfile = useCallback(
    (payload: UpdateUserProfileRequest): Promise<UserProfileResponse> =>
      runAuthAction(async () => {
        const updated = await rendePratoApi.updateMe(payload);
        updateAuthSessionUser(updated);
        return updated;
      }),
    [runAuthAction]
  );

  const logout = useCallback(async (): Promise<void> => {
    const current = loadAuthSession();
    setIsBusy(true);
    setAuthError(null);
    setSessionExpired(false);
    try {
      if (current?.refreshToken) {
        await rendePratoApi.logout({ refreshToken: current.refreshToken }).catch(
          () => undefined
        );
      }
    } finally {
      saveAuthSession(null);
      setIsBusy(false);
    }
  }, []);

  return {
    session,
    user: session?.user ?? null,
    isAuthenticated: session !== null,
    sessionExpired,
    dismissExpiredNotice,
    isBusy,
    authError,
    clearAuthError,
    login,
    register,
    updateProfile,
    logout,
  };
}
