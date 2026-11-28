import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthTokenResponse, UserProfileResponse } from '../types/api';
import { ApiError, getApiBaseUrl, rendePratoApi } from './api-client';
import {
  loadAuthSession,
  saveAuthSession,
  subscribeAuthSession,
  toAuthSession,
} from './auth-session';

const MOCK_USER: UserProfileResponse = {
  id: 1,
  name: 'Ana Souza',
  email: 'ana@rendeprato.com.br',
  role: 'USER',
  defaultWeeklyBudgetBrl: null,
  defaultGoal: null,
  defaultDailyProteinTargetGrams: null,
  defaultExcludedTags: [],
  createdAt: '2026-11-27T12:00:00Z',
};

const INITIAL_AUTH: AuthTokenResponse = {
  tokenType: 'Bearer',
  accessToken: 'expired-access-token',
  refreshToken: 'valid-refresh-1',
  expiresInSeconds: 900,
  user: MOCK_USER,
};

const ROTATED_AUTH: AuthTokenResponse = {
  tokenType: 'Bearer',
  accessToken: 'fresh-access-token',
  refreshToken: 'valid-refresh-2',
  expiresInSeconds: 900,
  user: MOCK_USER,
};

describe('api-client', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('uses default localhost:8080 when VITE_API_BASE_URL is not configured', () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    expect(getApiBaseUrl()).toBe('http://localhost:8080');
  });

  it('strips trailing slash from configured VITE_API_BASE_URL', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.rendeprato.com.br/');
    expect(getApiBaseUrl()).toBe('https://api.rendeprato.com.br');
  });

  it('parses RFC 7807 400 validation errors from GlobalExceptionHandler', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          title: 'Erro de validacao',
          status: 400,
          detail: 'Dados invalidos na requisicao.',
          errors: ['weeklyBudgetBrl: O orcamento semanal minimo para simulacao e R$ 30,00'],
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        }
      )
    );

    await expect(
      rendePratoApi.simulatePlan({ weeklyBudgetBrl: 10, goal: 'HIPERTROFIA' })
    ).rejects.toMatchObject({
      name: 'ApiError',
      kind: 'validation',
      status: 400,
      detail: 'Dados invalidos na requisicao.',
      errors: ['weeklyBudgetBrl: O orcamento semanal minimo para simulacao e R$ 30,00'],
    });
  });

  it('parses RFC 7807 422 business rule errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          title: 'Regra de negocio nao atendida',
          status: 422,
          detail: 'Nenhum alimento ativo atende aos filtros informados.',
        }),
        {
          status: 422,
          headers: { 'Content-Type': 'application/problem+json' },
        }
      )
    );

    await expect(
      rendePratoApi.simulatePlan({
        weeklyBudgetBrl: 130,
        goal: 'HIPERTROFIA',
        excludedTags: ['carne'],
      })
    ).rejects.toMatchObject({
      kind: 'business',
      status: 422,
      detail: 'Nenhum alimento ativo atende aos filtros informados.',
    });
  });

  it('wraps network failures as ApiError kind=network', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    try {
      await rendePratoApi.listFoods();
      expect.unreachable('Expected ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).kind).toBe('network');
    }
  });

  it('serializes category and excludedTags query parameters in listFoods', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () =>
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    await rendePratoApi.listFoods('PROTEINA', ['alto_sodio', 'lactose']);
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8080/api/v1/foods?category=PROTEINA&excludedTags=alto_sodio%2Clactose',
      expect.any(Object)
    );

    await rendePratoApi.listFoods(undefined, []);
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8080/api/v1/foods',
      expect.any(Object)
    );
  });

  it('supports register, login, logout (204), and RFC 7807 401/409 errors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(ROTATED_AUTH), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 204,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: 'E-mail ja cadastrado',
            status: 409,
            detail: 'Ja existe uma conta para este e-mail.',
          }),
          {
            status: 409,
            headers: { 'Content-Type': 'application/problem+json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: 'Credenciais invalidas',
            status: 401,
            detail: 'E-mail ou senha incorretos.',
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          }
        )
      );

    const registered = await rendePratoApi.register({
      name: 'Ana Souza',
      email: 'ana@rendeprato.com.br',
      password: 'Password123',
    });
    expect(registered.accessToken).toBe('fresh-access-token');

    await expect(
      rendePratoApi.logout({ refreshToken: 'valid-refresh-2' })
    ).resolves.toBeUndefined();

    await expect(
      rendePratoApi.register({
        name: 'Ana',
        email: 'ana@rendeprato.com.br',
        password: 'Password123',
      })
    ).rejects.toMatchObject({ kind: 'conflict', status: 409 });

    await expect(
      rendePratoApi.login({
        email: 'ana@rendeprato.com.br',
        password: 'wrong-password',
      })
    ).rejects.toMatchObject({ kind: 'auth', status: 401 });

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('performs single-flight refresh when concurrent authorized calls return 401 and retries once', async () => {
    saveAuthSession(toAuthSession(INITIAL_AUTH));

    let refreshCount = 0;
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        const authHeader = headers.get('Authorization');

        if (url.endsWith('/api/v1/auth/refresh')) {
          refreshCount += 1;
          expect(JSON.parse(String(init?.body))).toEqual({
            refreshToken: 'valid-refresh-1',
          });
          return new Response(JSON.stringify(ROTATED_AUTH), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (url.endsWith('/api/v1/users/me')) {
          if (authHeader === 'Bearer expired-access-token') {
            return new Response(
              JSON.stringify({ title: 'Nao autorizado', status: 401 }),
              { status: 401, headers: { 'Content-Type': 'application/problem+json' } }
            );
          }
          if (authHeader === 'Bearer fresh-access-token') {
            return new Response(
              JSON.stringify({
                ...MOCK_USER,
                name: init?.method === 'PUT' ? 'Ana Atualizada' : MOCK_USER.name,
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
        }

        throw new Error(`Unexpected call to ${url} with auth ${authHeader}`);
      });

    const [me, updated] = await Promise.all([
      rendePratoApi.getMe(),
      rendePratoApi.updateMe({ name: 'Ana Atualizada' }),
    ]);

    expect(refreshCount).toBe(1);
    expect(me.email).toBe('ana@rendeprato.com.br');
    expect(updated.name).toBe('Ana Atualizada');
    expect(loadAuthSession()?.refreshToken).toBe('valid-refresh-2');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('clears local Sessão Autenticada when refresh is rejected with 401, but preserves it on network errors', async () => {
    saveAuthSession(toAuthSession(INITIAL_AUTH));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/users/me')) {
        return new Response(JSON.stringify({ title: 'Nao autorizado', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        throw new TypeError('Failed to fetch');
      }
      throw new Error(`Unexpected call: ${url}`);
    });

    await expect(rendePratoApi.getMe()).rejects.toMatchObject({ kind: 'network' });
    expect(loadAuthSession()).not.toBeNull();

    const expiredEvents: boolean[] = [];
    const unsubscribe = subscribeAuthSession((event) => {
      expiredEvents.push(event.expired);
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/users/me')) {
        return new Response(JSON.stringify({ title: 'Nao autorizado', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(
          JSON.stringify({ title: 'Erro interno', status: 500 }),
          { status: 500, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }
      throw new Error(`Unexpected call: ${url}`);
    });

    await expect(rendePratoApi.getMe()).rejects.toMatchObject({
      kind: 'http',
      status: 500,
    });
    expect(loadAuthSession()).not.toBeNull();
    expect(expiredEvents).toEqual([]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/users/me')) {
        return new Response(JSON.stringify({ title: 'Nao autorizado', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(
          JSON.stringify({ title: 'Sessao expirada', status: 401 }),
          { status: 401, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }
      throw new Error(`Unexpected call: ${url}`);
    });

    await expect(rendePratoApi.getMe()).rejects.toMatchObject({
      kind: 'auth',
      status: 401,
    });
    expect(loadAuthSession()).toBeNull();
    expect(expiredEvents).toEqual([true]);
    unsubscribe();
  });
});
