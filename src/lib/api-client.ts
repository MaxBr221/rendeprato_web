import type {
  AuthTokenResponse,
  FindSubstitutionsRequest,
  FoodCategory,
  FoodResponse,
  FoodSubstitutionsResponse,
  LoginRequest,
  PlanSimulationRequest,
  PlanSimulationResponse,
  ProblemDetail,
  RefreshTokenRequest,
  RegisterRequest,
  UpdateUserProfileRequest,
  UpsertUserPantryRequest,
  UserPantryItemResponse,
  UserProfileResponse,
  WeeklyMealPlanRequest,
  WeeklyMealPlanResponse,
} from '../types/api';
import {
  loadAuthSession,
  saveAuthSession,
  toAuthSession,
  type AuthSession,
} from './auth-session';
import { normalizeExclusionTags } from './format';
import {
  buildFallbackWeeklyMealPlan,
  normalizeWeeklyMealPlanResponse,
} from './meal-plan';
import {
  computeCatalogSubstitutions,
  MAX_SUBSTITUTION_OPTIONS,
} from './substitutions';

const DEFAULT_API_BASE_URL = 'http://localhost:8080';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  const baseUrl =
    typeof configured === 'string' && configured.trim().length > 0
      ? configured.trim()
      : DEFAULT_API_BASE_URL;
  return baseUrl.replace(/\/+$/, '');
}

export type ApiErrorKind =
  | 'network'
  | 'validation'
  | 'business'
  | 'auth'
  | 'conflict'
  | 'http';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly problem?: ProblemDetail;
  readonly errors: string[];
  readonly detail?: string;

  constructor(options: {
    message: string;
    kind: ApiErrorKind;
    status?: number;
    problem?: ProblemDetail;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.kind = options.kind;
    this.status = options.status;
    this.problem = options.problem;
    this.errors = Array.isArray(options.problem?.errors)
      ? options.problem.errors
      : [];
    this.detail = options.problem?.detail;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function classifyHttpError(status: number): ApiErrorKind {
  switch (status) {
    case 400:
      return 'validation';
    case 401:
    case 403:
      return 'auth';
    case 409:
      return 'conflict';
    case 422:
      return 'business';
    default:
      return 'http';
  }
}

async function parseProblemDetail(response: Response): Promise<ProblemDetail | undefined> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('json')) {
    return undefined;
  }
  try {
    return (await response.json()) as ProblemDetail;
  } catch {
    return undefined;
  }
}

function mergeHeaders(init?: RequestInit): Record<string, string> {
  const merged = new Headers(init?.headers);
  if (!merged.has('Accept')) {
    merged.set('Accept', 'application/json');
  }
  if (init?.body && !merged.has('Content-Type')) {
    merged.set('Content-Type', 'application/json');
  }
  return Object.fromEntries(merged.entries());
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: mergeHeaders(init),
    });
  } catch {
    throw new ApiError({
      message: `Não foi possível conectar ao servidor da API (${getApiBaseUrl()}).`,
      kind: 'network',
    });
  }

  if (!response.ok) {
    const problem = await parseProblemDetail(response);
    throw new ApiError({
      message:
        problem?.detail ??
        problem?.title ??
        `Erro HTTP ${response.status} ao consultar ${path}.`,
      kind: classifyHttpError(response.status),
      status: response.status,
      problem,
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function withBearer(init: RequestInit | undefined, accessToken: string): RequestInit {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  return {
    ...init,
    headers,
  };
}

let inFlightRefresh: Promise<AuthSession> | null = null;

async function refreshSessionSingleFlight(): Promise<AuthSession> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const currentSession = loadAuthSession();
  if (!currentSession) {
    throw new ApiError({
      message: 'Sua sessão expirou. Entre novamente para continuar.',
      kind: 'auth',
      status: 401,
    });
  }

  inFlightRefresh = (async () => {
    try {
      const tokens = await requestJson<AuthTokenResponse>('/api/v1/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: currentSession.refreshToken }),
      });
      const updated = toAuthSession(tokens);
      saveAuthSession(updated);
      return updated;
    } catch (error) {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        saveAuthSession(null, { expired: true });
      }
      throw error;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

async function requestAuthorizedJson<T>(path: string, init?: RequestInit): Promise<T> {
  const session = loadAuthSession();
  if (!session) {
    throw new ApiError({
      message: 'Entre na sua conta para acessar este recurso.',
      kind: 'auth',
      status: 401,
    });
  }

  try {
    return await requestJson<T>(path, withBearer(init, session.accessToken));
  } catch (error) {
    if (!isApiError(error) || error.status !== 401) {
      throw error;
    }
    const refreshed = await refreshSessionSingleFlight();
    return requestJson<T>(path, withBearer(init, refreshed.accessToken));
  }
}

export const rendePratoApi = {
  listFoods(category?: FoodCategory, excludedTags?: string[]): Promise<FoodResponse[]> {
    const params = new URLSearchParams();
    if (category) {
      params.set('category', category);
    }
    const normalizedTags = normalizeExclusionTags(excludedTags);
    if (normalizedTags.length > 0) {
      params.set('excludedTags', normalizedTags.join(','));
    }
    const query = params.toString();
    return requestJson<FoodResponse[]>(`/api/v1/foods${query ? `?${query}` : ''}`);
  },

  bestProteinValue(): Promise<FoodResponse[]> {
    return requestJson<FoodResponse[]>('/api/v1/foods/best-protein-value');
  },

  simulatePlan(payload: PlanSimulationRequest): Promise<PlanSimulationResponse> {
    return requestJson<PlanSimulationResponse>('/api/v1/planner/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async findCheaperSubstitutions(
    payload: FindSubstitutionsRequest
  ): Promise<FoodSubstitutionsResponse> {
    try {
      const response = await requestJson<FoodSubstitutionsResponse>(
        '/api/v1/planner/substitutions',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return {
        sourceFoodId: response.sourceFoodId,
        options: response.options.slice(0, MAX_SUBSTITUTION_OPTIONS),
      };
    } catch (error) {
      if (
        isApiError(error) &&
        (error.status === 404 || error.status === 405 || error.status === 501)
      ) {
        const catalogFoods = await this.listFoods(
          payload.sourceCategory,
          payload.excludedTags
        );
        return computeCatalogSubstitutions(payload, catalogFoods);
      }
      throw error;
    }
  },

  register(payload: RegisterRequest): Promise<AuthTokenResponse> {
    return requestJson<AuthTokenResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: LoginRequest): Promise<AuthTokenResponse> {
    return requestJson<AuthTokenResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(payload: RefreshTokenRequest): Promise<void> {
    return requestJson<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMe(): Promise<UserProfileResponse> {
    return requestAuthorizedJson<UserProfileResponse>('/api/v1/users/me');
  },

  updateMe(payload: UpdateUserProfileRequest): Promise<UserProfileResponse> {
    return requestAuthorizedJson<UserProfileResponse>('/api/v1/users/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listMyPantry(): Promise<UserPantryItemResponse[]> {
    return requestAuthorizedJson<UserPantryItemResponse[]>('/api/v1/users/me/pantry');
  },

  upsertMyPantry(payload: UpsertUserPantryRequest): Promise<UserPantryItemResponse[]> {
    return requestAuthorizedJson<UserPantryItemResponse[]>('/api/v1/users/me/pantry', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteMyPantryItem(foodId: number): Promise<void> {
    return requestAuthorizedJson<void>(`/api/v1/users/me/pantry/${foodId}`, {
      method: 'DELETE',
    });
  },

  resetMyPantry(): Promise<void> {
    return requestAuthorizedJson<void>('/api/v1/users/me/pantry', {
      method: 'DELETE',
    });
  },

  async generateWeeklyMealPlan(
    payload: WeeklyMealPlanRequest
  ): Promise<WeeklyMealPlanResponse> {
    try {
      const response = await requestJson<unknown>(
        '/api/v1/planner/meal-plan',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      const normalized = normalizeWeeklyMealPlanResponse(response);
      if (!normalized) {
        throw new ApiError({
          message: 'Resposta inválida da API ao gerar o Cardápio Semanal.',
          kind: 'http',
          status: 502,
        });
      }
      return normalized;
    } catch (error) {
      if (
        isApiError(error) &&
        (error.status === 404 || error.status === 405 || error.status === 501)
      ) {
        return buildFallbackWeeklyMealPlan(payload);
      }
      throw error;
    }
  },
};
