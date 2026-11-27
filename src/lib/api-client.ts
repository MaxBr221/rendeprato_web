import type {
  FoodCategory,
  FoodResponse,
  PlanSimulationRequest,
  PlanSimulationResponse,
  ProblemDetail,
} from '../types/api';
import { normalizeExclusionTags } from './format';

const DEFAULT_API_BASE_URL = 'http://localhost:8080';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  const baseUrl =
    typeof configured === 'string' && configured.trim().length > 0
      ? configured.trim()
      : DEFAULT_API_BASE_URL;
  return baseUrl.replace(/\/+$/, '');
}

export type ApiErrorKind = 'network' | 'validation' | 'business' | 'http';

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

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError({
      message: `Não foi possível conectar ao servidor da API (${getApiBaseUrl()}).`,
      kind: 'network',
    });
  }

  if (!response.ok) {
    const problem = await parseProblemDetail(response);
    const kind: ApiErrorKind =
      response.status === 400
        ? 'validation'
        : response.status === 422
          ? 'business'
          : 'http';

    throw new ApiError({
      message:
        problem?.detail ??
        problem?.title ??
        `Erro HTTP ${response.status} ao consultar ${path}.`,
      kind,
      status: response.status,
      problem,
    });
  }

  return (await response.json()) as T;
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
};
