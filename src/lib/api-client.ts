import type {
  AuthTokenResponse,
  CreateWeeklyPlanRequest,
  DuplicateWeeklyPlanRequest,
  FindSubstitutionsRequest,
  FlyerExtractionResponse,
  FoodCategory,
  FoodResponse,
  FoodSubstitutionsResponse,
  LoginRequest,
  PlanSimulationRequest,
  PlanSimulationResponse,
  ProblemDetail,
  RefreshTokenRequest,
  RegisterRequest,
  ShareLinkResponse,
  SharedPlanResponse,
  UpdatePlanItemMarketRequest,
  UpdateUserProfileRequest,
  UpdateWeeklyPlanStatusRequest,
  UpsertUserFoodPricesRequest,
  UpsertUserPantryRequest,
  UserFoodPriceResponse,
  UserPantryItemResponse,
  UserProfileResponse,
  WeeklyMealPlanRequest,
  WeeklyMealPlanResponse,
  WeeklyPlanDetailResponse,
  WeeklyPlanSummaryResponse,
  WhatsAppExportResponse,
} from '../types/api';
import {
  loadAuthSession,
  saveAuthSession,
  toAuthSession,
  type AuthSession,
} from './auth-session';
import { normalizeExclusionTags } from './format';
import {
  normalizeFlyerExtractionResponse,
  normalizeFlyerFileMime,
} from './flyer';
import {
  buildFallbackWeeklyMealPlan,
  normalizeWeeklyMealPlanResponse,
} from './meal-plan';
import {
  normalizeShareLinkResponse,
  normalizeSharedPlanResponse,
  normalizeUserFoodPricesResponse,
  normalizeWeeklyPlanDetailResponse,
  normalizeWeeklyPlanSummariesResponse,
  normalizeWhatsAppExportResponse,
} from './plans';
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
  if (init?.body && !(init.body instanceof FormData) && !merged.has('Content-Type')) {
    merged.set('Content-Type', 'application/json');
  }
  return Object.fromEntries(merged.entries());
}

async function performFetch(path: string, init?: RequestInit): Promise<Response> {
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

  return response;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await performFetch(path, init);

  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError({
      message: `Resposta JSON inválida recebida de ${path}.`,
      kind: 'http',
      status: 502,
    });
  }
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

async function executeAuthorized<T>(
  operation: (accessToken: string) => Promise<T>
): Promise<T> {
  const session = loadAuthSession();
  if (!session) {
    throw new ApiError({
      message: 'Entre na sua conta para acessar este recurso.',
      kind: 'auth',
      status: 401,
    });
  }

  try {
    return await operation(session.accessToken);
  } catch (error) {
    if (!isApiError(error) || error.status !== 401) {
      throw error;
    }
    const refreshed = await refreshSessionSingleFlight();
    try {
      return await operation(refreshed.accessToken);
    } catch (retryError) {
      if (isApiError(retryError) && retryError.status === 401) {
        saveAuthSession(null, { expired: true });
      }
      throw retryError;
    }
  }
}

async function requestAuthorizedJson<T>(path: string, init?: RequestInit): Promise<T> {
  return executeAuthorized((accessToken) =>
    requestJson<T>(path, withBearer(init, accessToken))
  );
}

async function requestAuthorizedPdfBlob(path: string): Promise<Blob> {
  const response = await executeAuthorized((accessToken) =>
    performFetch(
      path,
      withBearer(
        {
          method: 'GET',
          headers: { Accept: 'application/pdf' },
        },
        accessToken
      )
    )
  );

  const blob = await response.blob();
  const contentType = (
    blob.type ||
    response.headers.get('content-type') ||
    ''
  ).toLowerCase();
  const headerPrefix = blob.size >= 5 ? await blob.slice(0, 5).text() : '';
  if (blob.size === 0 || !contentType.includes('pdf') || headerPrefix !== '%PDF-') {
    throw new ApiError({
      message: 'Resposta inválida da API ao baixar o PDF do Plano Semanal.',
      kind: 'http',
      status: 502,
    });
  }
  return blob;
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

  async listMyFoodPrices(): Promise<UserFoodPriceResponse[]> {
    const raw = await requestAuthorizedJson<unknown>('/api/v1/users/me/food-prices');
    const normalized = normalizeUserFoodPricesResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao listar seus Preços de Prateleira.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async upsertMyFoodPrices(
    payload: UpsertUserFoodPricesRequest
  ): Promise<UserFoodPriceResponse[]> {
    const raw = await requestAuthorizedJson<unknown>('/api/v1/users/me/food-prices', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const normalized = normalizeUserFoodPricesResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao salvar seus Preços de Prateleira.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  deleteMyFoodPrice(foodId: number): Promise<void> {
    return requestAuthorizedJson<void>(`/api/v1/users/me/food-prices/${foodId}`, {
      method: 'DELETE',
    });
  },

  resetMyFoodPrices(): Promise<void> {
    return requestAuthorizedJson<void>('/api/v1/users/me/food-prices', {
      method: 'DELETE',
    });
  },

  async createPlan(
    payload: CreateWeeklyPlanRequest
  ): Promise<WeeklyPlanDetailResponse> {
    const raw = await requestAuthorizedJson<unknown>('/api/v1/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const normalized = normalizeWeeklyPlanDetailResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao salvar seu Plano Semanal.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async listPlans(): Promise<WeeklyPlanSummaryResponse[]> {
    const raw = await requestAuthorizedJson<unknown>('/api/v1/plans');
    const normalized = normalizeWeeklyPlanSummariesResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao listar seu histórico de semanas.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async getPlan(planId: number): Promise<WeeklyPlanDetailResponse> {
    const raw = await requestAuthorizedJson<unknown>(`/api/v1/plans/${planId}`);
    const normalized = normalizeWeeklyPlanDetailResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao consultar o Plano Semanal.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async updatePlanMarketItem(
    planId: number,
    itemId: number,
    payload: UpdatePlanItemMarketRequest
  ): Promise<WeeklyPlanDetailResponse> {
    const raw = await requestAuthorizedJson<unknown>(
      `/api/v1/plans/${planId}/items/${itemId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const normalized = normalizeWeeklyPlanDetailResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao atualizar item do Plano Semanal.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async updatePlanStatus(
    planId: number,
    payload: UpdateWeeklyPlanStatusRequest
  ): Promise<WeeklyPlanDetailResponse> {
    const raw = await requestAuthorizedJson<unknown>(
      `/api/v1/plans/${planId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const normalized = normalizeWeeklyPlanDetailResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao atualizar o status do Plano Semanal.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async duplicatePlan(
    planId: number,
    payload?: DuplicateWeeklyPlanRequest
  ): Promise<WeeklyPlanDetailResponse> {
    const raw = await requestAuthorizedJson<unknown>(
      `/api/v1/plans/${planId}/duplicate`,
      {
        method: 'POST',
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      }
    );
    const normalized = normalizeWeeklyPlanDetailResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao duplicar o Plano Semanal.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  deletePlan(planId: number): Promise<void> {
    return requestAuthorizedJson<void>(`/api/v1/plans/${planId}`, {
      method: 'DELETE',
    });
  },

  async createPlanShare(planId: number): Promise<ShareLinkResponse> {
    const raw = await requestAuthorizedJson<unknown>(`/api/v1/plans/${planId}/share`, {
      method: 'POST',
    });
    const normalized = normalizeShareLinkResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao gerar o link compartilhável.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  revokePlanShare(planId: number): Promise<void> {
    return requestAuthorizedJson<void>(`/api/v1/plans/${planId}/share`, {
      method: 'DELETE',
    });
  },

  async exportPlanWhatsApp(planId: number): Promise<WhatsAppExportResponse> {
    const raw = await requestAuthorizedJson<unknown>(
      `/api/v1/plans/${planId}/export/whatsapp`
    );
    const normalized = normalizeWhatsAppExportResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao exportar a lista para WhatsApp.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  exportPlanPdf(planId: number): Promise<Blob> {
    return requestAuthorizedPdfBlob(`/api/v1/plans/${planId}/export/pdf`);
  },

  async getSharedPlan(shareToken: string): Promise<SharedPlanResponse> {
    const cleanToken = shareToken.trim();
    const raw = await requestJson<unknown>(
      `/api/v1/shared/${encodeURIComponent(cleanToken)}`
    );
    const normalized = normalizeSharedPlanResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao consultar o Resumo Compartilhado.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
  },

  async extractFlyerOffers(file: File): Promise<FlyerExtractionResponse> {
    const normalizedFile =
      (file.type ?? '').split(';')[0]?.trim().toLowerCase() === 'image/jpg'
        ? normalizeFlyerFileMime(file, 'image/jpeg')
        : file;
    const formData = new FormData();
    formData.append('file', normalizedFile);
    const raw = await requestAuthorizedJson<unknown>('/api/v1/flyer/extract', {
      method: 'POST',
      body: formData,
    });
    const normalized = normalizeFlyerExtractionResponse(raw);
    if (!normalized) {
      throw new ApiError({
        message: 'Resposta inválida da API ao ler as ofertas do encarte.',
        kind: 'http',
        status: 502,
      });
    }
    return normalized;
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
