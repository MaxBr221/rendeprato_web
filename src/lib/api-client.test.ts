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

  it('calls BACK-006 endpoint directly when available (200 OK)', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sourceFoodId: 1,
          options: [
            {
              foodId: 8,
              name: 'Proteína de soja texturizada',
              category: 'PROTEINA',
              marketSection: 'Mercearia',
              suggestedQuantity: 3,
              unitLabel: 'pacote 400g',
              unitPriceBrl: 7.9,
              totalPriceBrl: 23.7,
              totalProteinGrams: 600,
              totalCalories: 4032,
              savingsBrl: 20.1,
              savingsPct: 45.9,
              proteinDeltaGrams: -40,
              caloriesDelta: 852,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const response = await rendePratoApi.findCheaperSubstitutions({
      sourceFoodId: 1,
      sourceQuantity: 2,
      sourceCategory: 'PROTEINA',
      sourceTotalPriceBrl: 43.8,
      sourceTotalProteinGrams: 640,
      sourceTotalCalories: 3180,
      goal: 'HIPERTROFIA',
      excludedTags: ['lactose'],
    });

    expect(response.sourceFoodId).toBe(1);
    expect(response.options).toHaveLength(1);
    expect(response.options[0].foodId).toBe(8);
    expect(response.options[0].savingsBrl).toBe(20.1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:8080/api/v1/planner/substitutions'
    );
  });

  it('falls back to GET /api/v1/foods on 404/501, filters restrictions defensively, applies Preços de Prateleira, and ranks top 3 savings', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: 'Peito de frango sem pele',
              category: 'PROTEINA',
              marketSection: 'ACOUGUE_OVOS',
              unitLabel: '1 kg',
              unitGrams: 1000,
              defaultPriceBrl: 21.9,
              kcalPer100g: 159,
              proteinPer100g: 32,
              carbsPer100g: 0,
              fatPer100g: 2.5,
              fiberPer100g: 0,
              proteinPerReal: 14.61,
              restrictionTags: ['carne'],
            },
            {
              id: 8,
              name: 'Proteína de soja texturizada',
              category: 'PROTEINA',
              marketSection: 'MERCEARIA',
              unitLabel: 'pacote 400g',
              unitGrams: 400,
              defaultPriceBrl: 7.9,
              kcalPer100g: 336,
              proteinPer100g: 50,
              carbsPer100g: 30,
              fatPer100g: 1.5,
              fiberPer100g: 16,
              proteinPerReal: 25.32,
              restrictionTags: [],
            },
            {
              id: 9,
              name: 'Queijo minas frescal',
              category: 'PROTEINA',
              marketSection: 'LATICINIOS',
              unitLabel: '400g',
              unitGrams: 400,
              defaultPriceBrl: 9.0,
              kcalPer100g: 260,
              proteinPer100g: 18,
              carbsPer100g: 3,
              fatPer100g: 20,
              fiberPer100g: 0,
              proteinPerReal: 8.0,
              restrictionTags: ['lactose'],
            },
            {
              id: 3,
              name: 'Sardinha em lata natural',
              category: 'PROTEINA',
              marketSection: 'MERCEARIA',
              unitLabel: 'lata 250g',
              unitGrams: 250,
              defaultPriceBrl: 4.0,
              kcalPer100g: 190,
              proteinPer100g: 25,
              carbsPer100g: 0,
              fatPer100g: 10,
              fiberPer100g: 0,
              proteinPerReal: 15.63,
              restrictionTags: ['peixe'],
            },
            {
              id: 2,
              name: 'Ovo de galinha',
              category: 'PROTEINA',
              marketSection: 'ACOUGUE_OVOS',
              unitLabel: 'cartela 600g',
              unitGrams: 600,
              defaultPriceBrl: 12.0,
              kcalPer100g: 143,
              proteinPer100g: 13,
              carbsPer100g: 1,
              fatPer100g: 10,
              fiberPer100g: 0,
              proteinPerReal: 6.5,
              restrictionTags: ['ovo'],
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await rendePratoApi.findCheaperSubstitutions({
      sourceFoodId: 1,
      sourceQuantity: 2,
      sourceCategory: 'PROTEINA',
      sourceTotalPriceBrl: 43.8,
      sourceTotalProteinGrams: 640,
      sourceTotalCalories: 3180,
      goal: 'HIPERTROFIA',
      excludedTags: ['lactose'],
      customPricesBrl: { 8: 6.5 },
    });

    // Verifica que chamou /foods com category e excludedTags
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      '/api/v1/foods?category=PROTEINA&excludedTags=lactose'
    );

    // Somente opções não-restritas e estritamente mais baratas retornam, ordenadas por maior economia
    // Soja (id 8): 3 un x R$ 6,50 = R$ 19,50 -> economia R$ 24,30 (55.5%)
    // Sardinha (id 3): 10 un x R$ 4,00 = R$ 40,00 -> economia R$ 3,80 (8.7%)
    // Ovo (id 2): 8 un x R$ 12,00 = R$ 96,00 -> mais caro que R$ 43,80 (excluído)
    // Queijo (id 9): lactose (filtrado defensivamente)
    expect(result.options.map((o) => o.foodId)).toEqual([8, 3]);
    expect(result.options[0]).toMatchObject({
      foodId: 8,
      suggestedQuantity: 3,
      unitPriceBrl: 6.5,
      totalPriceBrl: 19.5,
      totalProteinGrams: 600,
      totalCalories: 4032,
      savingsBrl: 24.3,
      savingsPct: 55.5,
      proteinDeltaGrams: -40,
      caloriesDelta: 852,
    });
    expect(result.options[1]).toMatchObject({
      foodId: 3,
      suggestedQuantity: 10,
      totalPriceBrl: 40,
      savingsBrl: 3.8,
    });
  });

  it('propagates network errors when querying substitutions instead of returning empty options silently', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(
      rendePratoApi.findCheaperSubstitutions({
        sourceFoodId: 1,
        sourceQuantity: 2,
        sourceCategory: 'PROTEINA',
        sourceTotalPriceBrl: 43.8,
        sourceTotalProteinGrams: 640,
        sourceTotalCalories: 3180,
        goal: 'HIPERTROFIA',
      })
    ).rejects.toMatchObject({ kind: 'network' });
  });

  it('resolves category from catalog when sourceCategory is omitted and applies customPricesBrl on source item', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(JSON.stringify({ title: 'Not Implemented', status: 501 }), {
          status: 501,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: 'Peito de frango sem pele',
              category: 'PROTEINA',
              marketSection: 'ACOUGUE_OVOS',
              unitLabel: '1 kg',
              unitGrams: 1000,
              defaultPriceBrl: 21.9,
              kcalPer100g: 159,
              proteinPer100g: 32,
              carbsPer100g: 0,
              fatPer100g: 2.5,
              fiberPer100g: 0,
              proteinPerReal: 14.61,
              restrictionTags: ['carne'],
            },
            {
              id: 8,
              name: 'Proteína de soja texturizada',
              category: 'PROTEINA',
              marketSection: 'MERCEARIA',
              unitLabel: 'pacote 400g',
              unitGrams: 400,
              defaultPriceBrl: 7.9,
              kcalPer100g: 336,
              proteinPer100g: 50,
              carbsPer100g: 30,
              fatPer100g: 1.5,
              fiberPer100g: 16,
              proteinPerReal: 25.32,
              restrictionTags: [],
            },
            {
              id: 11,
              name: 'Arroz branco tipo 1 cru',
              category: 'CARBOIDRATO',
              marketSection: 'MERCEARIA',
              unitLabel: 'pacote 1 kg',
              unitGrams: 1000,
              defaultPriceBrl: 6.49,
              kcalPer100g: 358,
              proteinPer100g: 7.2,
              carbsPer100g: 78.8,
              fatPer100g: 0.3,
              fiberPer100g: 1.6,
              proteinPerReal: 11.09,
              restrictionTags: [],
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await rendePratoApi.findCheaperSubstitutions({
      sourceFoodId: 1,
      sourceQuantity: 2,
      sourceTotalPriceBrl: 43.8,
      sourceTotalProteinGrams: 640,
      sourceTotalCalories: 3180,
      goal: 'HIPERTROFIA',
      customPricesBrl: { 1: 30, 8: 6.5 },
    });

    // Arroz (CARBOIDRATO) é ignorado ao resolver categoria PROTEINA pelo catálogo;
    // Fonte usa Preço de Prateleira 2 x R$ 30,00 = R$ 60,00 -> economia com Soja (R$ 19,50) = R$ 40,50
    expect(result.options.map((o) => o.foodId)).toEqual([8]);
    expect(result.options[0]).toMatchObject({
      foodId: 8,
      totalPriceBrl: 19.5,
      savingsBrl: 40.5,
      savingsPct: 67.5,
    });
  });

  it('serializes pantryItems (including []) in simulatePlan and returns pantryItemsUsed', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          goal: 'ECONOMIA_SAUDAVEL',
          weeklyBudgetBrl: 100,
          estimatedTotalBrl: 72.5,
          remainingBudgetBrl: 27.5,
          targetDailyProteinGrams: 80,
          estimatedDailyProteinGrams: 92.4,
          estimatedDailyCalories: 1850,
          shoppingList: [],
          pantryItemsUsed: [
            {
              foodId: 11,
              name: 'Arroz branco tipo 1 cru',
              category: 'CARBOIDRATO',
              availableGrams: 1000,
              totalProteinGrams: 72,
              totalCalories: 3580,
            },
          ],
          notes: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const response = await rendePratoApi.simulatePlan({
      weeklyBudgetBrl: 100,
      goal: 'ECONOMIA_SAUDAVEL',
      pantryItems: [{ foodId: 11, availableGrams: 1000 }],
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      weeklyBudgetBrl: 100,
      goal: 'ECONOMIA_SAUDAVEL',
      pantryItems: [{ foodId: 11, availableGrams: 1000 }],
    });
    expect(response.pantryItemsUsed).toHaveLength(1);
    expect(response.pantryItemsUsed?.[0]).toMatchObject({
      foodId: 11,
      availableGrams: 1000,
      totalProteinGrams: 72,
      totalCalories: 3580,
    });
  });

  it('supports listMyPantry, upsertMyPantry, deleteMyPantryItem (204), and resetMyPantry (204) with Bearer refresh', async () => {
    saveAuthSession(toAuthSession(INITIAL_AUTH));
    let expiredOnce = false;

    const pantryPayload = [
      {
        foodId: 11,
        foodName: 'Arroz branco tipo 1 cru',
        category: 'CARBOIDRATO',
        unitLabel: 'pacote 1 kg',
        unitGrams: 1000,
        availableGrams: 1500,
        updatedAt: '2026-11-29T12:00:00Z',
      },
    ];

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(JSON.stringify(ROTATED_AUTH), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/users/me/pantry') && (!init?.method || init.method === 'GET')) {
        if (!expiredOnce && authHeader === 'Bearer expired-access-token') {
          expiredOnce = true;
          return new Response(JSON.stringify({ title: 'Token expirado', status: 401 }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          });
        }
        expect(authHeader).toBe('Bearer fresh-access-token');
        return new Response(JSON.stringify(pantryPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/users/me/pantry') && init?.method === 'PUT') {
        expect(authHeader).toBe('Bearer fresh-access-token');
        expect(JSON.parse(String(init.body))).toEqual({
          items: [{ foodId: 11, availableGrams: 2000 }],
        });
        return new Response(
          JSON.stringify([{ ...pantryPayload[0], availableGrams: 2000 }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/users/me/pantry/11') && init?.method === 'DELETE') {
        expect(authHeader).toBe('Bearer fresh-access-token');
        return new Response(null, { status: 204 });
      }

      if (url.endsWith('/api/v1/users/me/pantry') && init?.method === 'DELETE') {
        expect(authHeader).toBe('Bearer fresh-access-token');
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected call: ${init?.method ?? 'GET'} ${url}`);
    });

    const listed = await rendePratoApi.listMyPantry();
    expect(listed).toEqual(pantryPayload);

    const upserted = await rendePratoApi.upsertMyPantry({
      items: [{ foodId: 11, availableGrams: 2000 }],
    });
    expect(upserted[0].availableGrams).toBe(2000);

    await expect(rendePratoApi.deleteMyPantryItem(11)).resolves.toBeUndefined();
    await expect(rendePratoApi.resetMyPantry()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('calls BACK-008 POST /api/v1/planner/meal-plan directly when available (200 OK)', async () => {
    const apiPlan = {
      goal: 'HIPERTROFIA',
      source: 'API',
      educationalNote: 'Sugestão educativa de planejamento.',
      days: [
        {
          dayKey: 'SEG',
          dayLabel: 'Segunda-feira',
          meals: [
            {
              id: 'seg-almoco',
              periodLabel: 'Almoço',
              title: 'Frango grelhado com arroz',
              prepSummary: 'Grelhe o frango e sirva com o arroz já cozido.',
              ingredients: [
                {
                  foodId: 1,
                  name: 'Peito de frango sem pele',
                  category: 'PROTEINA',
                  source: 'CESTA',
                  portionLabel: '2x 1 kg',
                },
              ],
            },
          ],
        },
      ],
      prepBatches: [
        {
          id: 'lote-proteina',
          title: 'Marmitas de Frango Desfiado',
          yieldLabel: '6 marmitas',
          estimatedMinutes: 35,
          storageTip: 'Conserva por 3 dias na geladeira ou 30 dias no freezer.',
          steps: ['Tempere e cozinhe na pressão por 15 min.', 'Porcione em 6 potes.'],
          ingredients: [
            {
              foodId: 1,
              name: 'Peito de frango sem pele',
              category: 'PROTEINA',
              source: 'CESTA',
              portionLabel: '2x 1 kg',
            },
          ],
        },
      ],
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(apiPlan), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const response = await rendePratoApi.generateWeeklyMealPlan({
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      targetDailyProteinGrams: 130,
      excludedTags: ['lactose'],
      shoppingList: [
        {
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA',
          marketSection: 'Açougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 21.9,
          totalPriceBrl: 43.8,
          totalProteinGrams: 640,
          totalCalories: 3180,
        },
      ],
      pantryItemsUsed: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:8080/api/v1/planner/meal-plan'
    );
    const requestInit = fetchMock.mock.calls[0][1];
    expect(requestInit?.method).toBe('POST');
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      goal: 'HIPERTROFIA',
      excludedTags: ['lactose'],
      shoppingList: [expect.objectContaining({ foodId: 1, quantity: 2 })],
    });
    expect(response.source).toBe('API');
    expect(response.days[0].meals[0].title).toBe('Frango grelhado com arroz');
    expect(response.prepBatches[0].title).toBe('Marmitas de Frango Desfiado');
  });

  it('builds deterministic 7-day Cardápio Semanal and prep batches on 404/405/501 using only Cesta Semanal + Despensa items and honoring restrictions', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
        status: 404,
        headers: { 'Content-Type': 'application/problem+json' },
      })
    );

    const plan = await rendePratoApi.generateWeeklyMealPlan({
      goal: 'ECONOMIA_SAUDAVEL',
      weeklyBudgetBrl: 110,
      targetDailyProteinGrams: 95,
      excludedTags: ['lactose', 'gluten', 'alto_sodio', 'acucar_adicionado'],
      shoppingList: [
        {
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA',
          marketSection: 'Açougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 21.9,
          totalPriceBrl: 43.8,
          totalProteinGrams: 640,
          totalCalories: 3180,
        },
        {
          foodId: 5,
          name: 'Feijão carioca',
          category: 'LEGUMINOSA',
          marketSection: 'Mercearia',
          quantity: 1,
          unitLabel: '1 kg',
          unitPriceBrl: 8.5,
          totalPriceBrl: 8.5,
          totalProteinGrams: 200,
          totalCalories: 3290,
        },
      ],
      pantryItemsUsed: [
        {
          foodId: 11,
          name: 'Arroz branco tipo 1 cru',
          category: 'CARBOIDRATO',
          availableGrams: 1000,
          totalProteinGrams: 72,
          totalCalories: 3580,
        },
      ],
    });

    expect(plan.source).toBe('FALLBACK_LOCAL');
    expect(plan.days).toHaveLength(7);
    expect(plan.days[0].dayLabel).toBe('Segunda-feira');
    expect(plan.prepBatches.length).toBeGreaterThanOrEqual(2);

    const allIngredients = [
      ...plan.days.flatMap((d) => d.meals.flatMap((m) => m.ingredients)),
      ...plan.prepBatches.flatMap((b) => b.ingredients),
    ];
    expect(allIngredients.length).toBeGreaterThan(0);

    const allowedIds = new Set([1, 5, 11]);
    for (const ing of allIngredients) {
      expect(allowedIds.has(ing.foodId)).toBe(true);
    }
    expect(
      allIngredients.some((ing) => ing.foodId === 11 && ing.source === 'DESPENSA')
    ).toBe(true);
    expect(
      allIngredients.some((ing) => ing.foodId === 1 && ing.source === 'CESTA')
    ).toBe(true);

    // Nenhuma sugestão viola lactose, glúten, alto sódio ou açúcar adicionado
    const allText = JSON.stringify(plan).toLowerCase();
    expect(allText).not.toMatch(
      /\b(queijo|manteiga|requeijão|shoyu|farinha de trigo|mel)\b/
    );
    expect(allText).toMatch(/sem adição extra de sal/i);
    expect(allText).toMatch(/sem açúcar adicionado/i);
    expect(plan.educationalNote).toMatch(/educativ|nutricionista/i);

    // Também aciona fallback em HTTP 405 e 501 (e adapta nome do Lote 2 sem mencionar arroz quando ausente)
    for (const status of [405, 501]) {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ title: 'Not Implemented', status }), {
          status,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      );
      const fallbackPlan = await rendePratoApi.generateWeeklyMealPlan({
        goal: 'ECONOMIA_SAUDAVEL',
        weeklyBudgetBrl: 90,
        targetDailyProteinGrams: 80,
        shoppingList: [
          {
            foodId: 5,
            name: 'Feijão carioca',
            category: 'LEGUMINOSA',
            marketSection: 'Mercearia',
            quantity: 1,
            unitLabel: '1 kg',
            unitPriceBrl: 8.5,
            totalPriceBrl: 8.5,
            totalProteinGrams: 200,
            totalCalories: 3290,
          },
        ],
      });
      expect(fallbackPlan.source).toBe('FALLBACK_LOCAL');
      expect(fallbackPlan.prepBatches[0].title).toBe(
        'Lote 2 — Carboidratos, grãos e leguminosas'
      );
    }
  });

  it('propagates network, malformed response (502), or 5xx failures when generating WeeklyMealPlan', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(
      rendePratoApi.generateWeeklyMealPlan({
        goal: 'HIPERTROFIA',
        weeklyBudgetBrl: 130,
        targetDailyProteinGrams: 130,
        shoppingList: [],
      })
    ).rejects.toMatchObject({ kind: 'network' });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ title: 'Internal Error', status: 500 }), {
        status: 500,
        headers: { 'Content-Type': 'application/problem+json' },
      })
    );

    await expect(
      rendePratoApi.generateWeeklyMealPlan({
        goal: 'HIPERTROFIA',
        weeklyBudgetBrl: 130,
        targetDailyProteinGrams: 130,
        shoppingList: [],
      })
    ).rejects.toMatchObject({ kind: 'http', status: 500 });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ invalid: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(
      rendePratoApi.generateWeeklyMealPlan({
        goal: 'HIPERTROFIA',
        weeklyBudgetBrl: 130,
        targetDailyProteinGrams: 130,
        shoppingList: [],
      })
    ).rejects.toMatchObject({ kind: 'http', status: 502 });
  });

  it('supports listMyFoodPrices, upsertMyFoodPrices, deleteMyFoodPrice (204), and resetMyFoodPrices (204) with Bearer refresh and ProblemDetail propagation', async () => {
    saveAuthSession(toAuthSession(INITIAL_AUTH));
    let refreshed = false;

    const remotePrices = [
      {
        foodId: 1,
        foodName: 'Peito de frango sem pele',
        unitLabel: '1 kg',
        defaultPriceBrl: 21.9,
        customPriceBrl: 18.9,
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ];

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(JSON.stringify(ROTATED_AUTH), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/users/me/food-prices') && (!init?.method || init.method === 'GET')) {
        if (!refreshed && authHeader === 'Bearer expired-access-token') {
          refreshed = true;
          return new Response(JSON.stringify({ title: 'Token expirado', status: 401 }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          });
        }
        expect(authHeader).toBe('Bearer fresh-access-token');
        return new Response(JSON.stringify(remotePrices), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/users/me/food-prices') && init?.method === 'PUT') {
        expect(authHeader).toBe('Bearer fresh-access-token');
        expect(JSON.parse(String(init.body))).toEqual({
          items: [{ foodId: 1, priceBrl: 17.5 }],
        });
        return new Response(
          JSON.stringify([{ ...remotePrices[0], customPriceBrl: 17.5 }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/users/me/food-prices/1') && init?.method === 'DELETE') {
        expect(authHeader).toBe('Bearer fresh-access-token');
        return new Response(null, { status: 204 });
      }

      if (url.endsWith('/api/v1/users/me/food-prices') && init?.method === 'DELETE') {
        expect(authHeader).toBe('Bearer fresh-access-token');
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected call: ${init?.method ?? 'GET'} ${url}`);
    });

    const listed = await rendePratoApi.listMyFoodPrices();
    expect(listed).toEqual(remotePrices);

    const upserted = await rendePratoApi.upsertMyFoodPrices({
      items: [{ foodId: 1, priceBrl: 17.5 }],
    });
    expect(upserted[0].customPriceBrl).toBe(17.5);

    await expect(rendePratoApi.deleteMyFoodPrice(1)).resolves.toBeUndefined();
    await expect(rendePratoApi.resetMyFoodPrices()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('supports full BACK-007 WeeklyPlan lifecycle endpoints and propagates ProblemDetail/network errors', async () => {
    saveAuthSession(
      toAuthSession({
        ...INITIAL_AUTH,
        accessToken: 'jwt-plans',
      })
    );

    const baseDetail = {
      id: 42,
      title: 'Cesta Hipertrofia — 01/12',
      status: 'ACTIVE',
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 56.78,
      checkedItemsTotalBrl: 0,
      remainingBudgetBrl: 73.22,
      overBudget: false,
      totalItemsCount: 1,
      checkedItemsCount: 0,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 120,
      estimatedDailyCalories: 1850,
      excludedTags: [],
      items: [
        {
          id: 501,
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA',
          marketSection: 'Acougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 21.9,
          totalPriceBrl: 43.8,
          totalProteinGrams: 640,
          totalCalories: 3180,
          checked: false,
        },
      ],
      pantryItemsUsed: [],
      notes: [],
      createdAt: '2026-12-01T11:00:00Z',
      updatedAt: '2026-12-01T11:00:00Z',
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer jwt-plans');

      if (url.endsWith('/api/v1/plans') && method === 'POST') {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          title: 'Cesta Hipertrofia — 01/12',
          goal: 'HIPERTROFIA',
          items: [{ foodId: 1, quantity: 2, unitPriceBrl: 21.9 }],
        });
        return new Response(JSON.stringify(baseDetail), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 42,
              title: 'Cesta Hipertrofia — 01/12',
              status: 'ACTIVE',
              goal: 'HIPERTROFIA',
              weeklyBudgetBrl: 130,
              estimatedTotalBrl: 56.78,
              checkedItemsTotalBrl: 0,
              remainingBudgetBrl: 73.22,
              overBudget: false,
              totalItemsCount: 1,
              checkedItemsCount: 0,
              createdAt: '2026-12-01T11:00:00Z',
              updatedAt: '2026-12-01T11:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/plans/42') && method === 'GET') {
        return new Response(JSON.stringify(baseDetail), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/plans/42/items/501') && method === 'PATCH') {
        expect(JSON.parse(String(init?.body))).toEqual({ checked: true });
        return new Response(
          JSON.stringify({
            ...baseDetail,
            checkedItemsCount: 1,
            checkedItemsTotalBrl: 43.8,
            items: [{ ...baseDetail.items[0], checked: true }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/plans/42/status') && method === 'PATCH') {
        expect(JSON.parse(String(init?.body))).toEqual({ status: 'COMPLETED' });
        return new Response(
          JSON.stringify({ ...baseDetail, status: 'COMPLETED' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/plans/42/duplicate') && method === 'POST') {
        return new Response(
          JSON.stringify({
            ...baseDetail,
            id: 43,
            title: 'Cópia Semana',
            status: 'ACTIVE',
            checkedItemsCount: 0,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/plans/42') && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }

      if (url.endsWith('/api/v1/plans/43/items/501') && method === 'PATCH') {
        return new Response(
          JSON.stringify({
            title: 'Regra de negócio',
            status: 422,
            detail: 'Plano semanal concluido nao pode ser editado no Modo Mercado.',
          }),
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const created = await rendePratoApi.createPlan({
      title: 'Cesta Hipertrofia — 01/12',
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      targetDailyProteinGrams: 130,
      excludedTags: [],
      items: [{ foodId: 1, quantity: 2, unitPriceBrl: 21.9 }],
      pantryItems: [],
    });
    expect(created.id).toBe(42);

    const summaries = await rendePratoApi.listPlans();
    expect(summaries).toHaveLength(1);
    expect(summaries[0].title).toBe('Cesta Hipertrofia — 01/12');

    const detail = await rendePratoApi.getPlan(42);
    expect(detail.items[0].id).toBe(501);

    const checked = await rendePratoApi.updatePlanMarketItem(42, 501, { checked: true });
    expect(checked.checkedItemsCount).toBe(1);

    const completed = await rendePratoApi.updatePlanStatus(42, { status: 'COMPLETED' });
    expect(completed.status).toBe('COMPLETED');

    const duplicated = await rendePratoApi.duplicatePlan(42, { title: 'Cópia Semana' });
    expect(duplicated.id).toBe(43);
    expect(duplicated.checkedItemsCount).toBe(0);

    await expect(rendePratoApi.deletePlan(42)).resolves.toBeUndefined();

    await expect(
      rendePratoApi.updatePlanMarketItem(43, 501, { checked: true })
    ).rejects.toMatchObject({
      kind: 'business',
      status: 422,
      detail: 'Plano semanal concluido nao pode ser editado no Modo Mercado.',
    });

    expect(fetchMock).toHaveBeenCalledTimes(8);
  });

  it('rejects malformed 200 payloads with 502 ApiError and propagates 500/network failures on /plans and /food-prices', async () => {
    saveAuthSession(toAuthSession(ROTATED_AUTH));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([{ foodId: -1, priceBrl: 'invalido' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans')) {
        return new Response(JSON.stringify([{ id: 'bad' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/99')) {
        return new Response(JSON.stringify({ id: 99, title: 'Incompleto', items: 'invalid' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/99/status')) {
        return new Response(
          JSON.stringify({ title: 'Erro interno', status: 500, detail: 'Banco indisponível' }),
          { status: 500, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }
      throw new TypeError('Failed to fetch');
    });

    await expect(rendePratoApi.listMyFoodPrices()).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(
      rendePratoApi.upsertMyFoodPrices({ items: [{ foodId: 1, priceBrl: 18.9 }] })
    ).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(rendePratoApi.listPlans()).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(
      rendePratoApi.createPlan({
        title: 'Teste',
        goal: 'HIPERTROFIA',
        weeklyBudgetBrl: 130,
        targetDailyProteinGrams: 130,
        excludedTags: [],
        items: [{ foodId: 1, quantity: 1, unitPriceBrl: 20 }],
        pantryItems: [],
      })
    ).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(rendePratoApi.getPlan(99)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(
      rendePratoApi.updatePlanStatus(99, { status: 'COMPLETED' })
    ).rejects.toMatchObject({
      kind: 'http',
      status: 500,
    });
    await expect(
      rendePratoApi.updatePlanMarketItem(99, 501, { checked: true })
    ).rejects.toMatchObject({
      kind: 'network',
    });
  });

  it('uploads flyer image as multipart FormData without forcing JSON Content-Type, normalizes image/jpg, refreshes 401, maps 413/422/503 errors, and rejects malformed 200 with 502', async () => {
    saveAuthSession(toAuthSession(INITIAL_AUTH));
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'ofertas.jpg', {
      type: 'image/jpg',
    });

    let extractCalls = 0;
    let returnMalformed = false;
    let errorStatusToReturn: number | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(JSON.stringify(ROTATED_AUTH), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/flyer/extract')) {
        extractCalls += 1;
        expect(init?.body).toBeInstanceOf(FormData);
        const formData = init?.body as FormData;
        const sentFile = formData.get('file');
        expect(sentFile).toBeInstanceOf(File);
        expect((sentFile as File).type).toBe('image/jpeg');
        const headers = new Headers(init?.headers);
        expect(headers.get('Content-Type')).toBeNull();

        if (extractCalls === 1) {
          expect(headers.get('Authorization')).toBe('Bearer expired-access-token');
          return new Response(JSON.stringify({ title: 'Não autorizado', status: 401 }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          });
        }
        expect(headers.get('Authorization')).toBe('Bearer fresh-access-token');

        if (errorStatusToReturn !== null) {
          return new Response(
            JSON.stringify({
              title: errorStatusToReturn === 413 ? 'Arquivo grande' : 'Erro',
              status: errorStatusToReturn,
              detail: `Erro simulado ${errorStatusToReturn}`,
            }),
            {
              status: errorStatusToReturn,
              headers: { 'Content-Type': 'application/problem+json' },
            }
          );
        }

        if (returnMalformed) {
          return new Response(JSON.stringify({ items: [{ extractedPriceBrl: -5 }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(
          JSON.stringify({
            modelName: 'gemini-3.8-flash',
            items: [
              {
                extractedProduct: 'Peito de Frango 1kg',
                extractedPriceBrl: 17.9,
                extractedUnit: '1 kg',
                suggestedFoodId: 1,
                suggestedFoodName: 'Peito de frango sem pele',
                catalogUnitLabel: '1 kg',
                confidence: 'HIGH',
              },
            ],
            suggestedCustomPricesBrl: { '1': 17.9 },
            suggestedPromotionalFoodIds: [1],
            notes: ['Revise antes de simular.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected call: ${url}`);
    });

    const result = await rendePratoApi.extractFlyerOffers(file);
    expect(result.modelName).toBe('gemini-3.8-flash');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].confidence).toBe('HIGH');

    errorStatusToReturn = 413;
    await expect(rendePratoApi.extractFlyerOffers(file)).rejects.toMatchObject({
      kind: 'http',
      status: 413,
      detail: 'Erro simulado 413',
    });

    errorStatusToReturn = 422;
    await expect(rendePratoApi.extractFlyerOffers(file)).rejects.toMatchObject({
      kind: 'business',
      status: 422,
      detail: 'Erro simulado 422',
    });

    errorStatusToReturn = 503;
    await expect(rendePratoApi.extractFlyerOffers(file)).rejects.toMatchObject({
      kind: 'http',
      status: 503,
      detail: 'Erro simulado 503',
    });

    errorStatusToReturn = null;
    returnMalformed = true;
    await expect(rendePratoApi.extractFlyerOffers(file)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
  });

  it('supports createPlanShare, revokePlanShare, exportPlanWhatsApp, and exportPlanPdf with single-flight 401 refresh and 502 validation', async () => {
    saveAuthSession(toAuthSession(INITIAL_AUTH));
    let refreshCount = 0;
    let pdfCalls = 0;
    let returnMalformed = false;
    let returnEmptyPdf = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const headers = new Headers(init?.headers);

      if (url.endsWith('/api/v1/auth/refresh') && method === 'POST') {
        refreshCount += 1;
        return new Response(JSON.stringify(ROTATED_AUTH), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/plans/90/share') && method === 'POST') {
        if (!returnMalformed) {
          expect(headers.get('Authorization')).toBe('Bearer expired-access-token');
        } else {
          expect(headers.get('Authorization')).toBe('Bearer fresh-access-token');
        }
        if (returnMalformed) {
          return new Response(JSON.stringify({ headline: 'Sem token' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            shareToken: 'abc-share-123',
            headline: 'Minha semana com 130g proteina/dia gastando R$ 120.00',
            notes: ['Planejamento educativo.'],
            createdAt: '2026-12-03T10:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/plans/90/share') && method === 'DELETE') {
        expect(headers.get('Authorization')).toBe('Bearer fresh-access-token');
        return new Response(null, { status: 204 });
      }

      if (url.endsWith('/api/v1/plans/90/export/whatsapp') && method === 'GET') {
        expect(headers.get('Authorization')).toBe(
          returnMalformed ? 'Bearer fresh-access-token' : 'Bearer expired-access-token'
        );
        if (returnMalformed) {
          return new Response(JSON.stringify({ headline: 'Sem text' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            headline: 'Minha semana com 130g proteina/dia',
            text: '*RendePrato*\n[Acougue e Ovos]',
            notes: ['Aviso educativo.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/api/v1/plans/90/export/pdf') && method === 'GET') {
        pdfCalls += 1;
        expect(headers.get('Accept')).toBe('application/pdf');
        if (pdfCalls === 1) {
          expect(headers.get('Authorization')).toBe('Bearer expired-access-token');
          return new Response(JSON.stringify({ title: 'Nao autorizado', status: 401 }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          });
        }
        expect(headers.get('Authorization')).toBe('Bearer fresh-access-token');
        if (returnEmptyPdf) {
          return new Response(new Uint8Array(0), {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          });
        }
        if (returnMalformed) {
          return new Response('not-a-pdf-magic-header', {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          });
        }
        return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const share = await rendePratoApi.createPlanShare(90);
    expect(share.shareToken).toBe('abc-share-123');

    const whatsapp = await rendePratoApi.exportPlanWhatsApp(90);
    expect(whatsapp.text).toContain('[Acougue e Ovos]');

    const pdfBlob = await rendePratoApi.exportPlanPdf(90);
    expect(pdfBlob.size).toBe(8);
    expect(pdfBlob.type).toBe('application/pdf');
    expect(await pdfBlob.text()).toBe('%PDF-1.4');
    expect(refreshCount).toBe(1);

    await expect(rendePratoApi.revokePlanShare(90)).resolves.toBeUndefined();

    returnMalformed = true;
    await expect(rendePratoApi.createPlanShare(90)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(rendePratoApi.exportPlanWhatsApp(90)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    await expect(rendePratoApi.exportPlanPdf(90)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    returnEmptyPdf = true;
    await expect(rendePratoApi.exportPlanPdf(90)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
  });

  it('fetches public Resumo Compartilhado without authentication, maps 404 when revoked/missing, and rejects malformed JSON, recipe, items, or non-JSON 200 with 502', async () => {
    window.localStorage.clear();
    let mode:
      | 'ok'
      | 'not-found'
      | 'malformed'
      | 'bad-recipe'
      | 'bad-item-section'
      | 'non-json' = 'ok';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      expect(headers.get('Authorization')).toBeNull();

      if (url.endsWith('/api/v1/shared/tok_pub_1')) {
        if (mode === 'not-found') {
          return new Response(
            JSON.stringify({
              title: 'Não encontrado',
              status: 404,
              detail: 'Resumo compartilhado nao encontrado.',
            }),
            { status: 404, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (mode === 'non-json') {
          return new Response('<html>502</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          });
        }
        if (mode === 'malformed') {
          return new Response(JSON.stringify({ title: 'Sem items' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (mode === 'bad-recipe') {
          return new Response(
            JSON.stringify({
              title: 'Semana',
              goal: 'HIPERTROFIA',
              headline: 'H',
              estimatedTotalBrl: 100,
              estimatedDailyProteinGrams: 120,
              estimatedDailyCalories: 2000,
              items: [
                {
                  id: 10,
                  foodId: 1,
                  name: 'Peito de frango',
                  category: 'PROTEINA',
                  marketSection: 'Acougue e Ovos',
                  quantity: 1,
                  unitLabel: '1 kg',
                  unitPriceBrl: 20,
                  totalPriceBrl: 20,
                  totalProteinGrams: 300,
                  totalCalories: 1500,
                  checked: false,
                },
              ],
              pantryItemsUsed: [],
              recipe: { title: 'Quebrado', sections: [{}] },
              notes: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (mode === 'bad-item-section') {
          return new Response(
            JSON.stringify({
              title: 'Semana',
              goal: 'HIPERTROFIA',
              headline: 'H',
              estimatedTotalBrl: 100,
              estimatedDailyProteinGrams: 120,
              estimatedDailyCalories: 2000,
              items: [
                {
                  id: 10,
                  foodId: 1,
                  name: 'Peito de frango',
                  quantity: 1,
                  unitLabel: '1 kg',
                  unitPriceBrl: 20,
                  totalPriceBrl: 20,
                  checked: false,
                },
              ],
              pantryItemsUsed: [],
              recipe: null,
              notes: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            title: 'Semana Publica',
            goal: 'HIPERTROFIA',
            headline: 'Minha semana com 130g proteina/dia gastando R$ 110.00',
            estimatedTotalBrl: 110,
            estimatedDailyProteinGrams: 130,
            estimatedDailyCalories: 2100,
            items: [
              {
                id: 10,
                foodId: 1,
                name: 'Peito de frango sem pele',
                category: 'PROTEINA',
                marketSection: 'Acougue e Ovos',
                quantity: 2,
                unitLabel: '1 kg',
                unitPriceBrl: 21.9,
                totalPriceBrl: 43.8,
                totalProteinGrams: 640,
                totalCalories: 3180,
                checked: false,
              },
            ],
            pantryItemsUsed: [],
            recipe: null,
            notes: ['Planejamento educativo.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected call: ${url}`);
    });

    const shared = await rendePratoApi.getSharedPlan('tok_pub_1');
    expect(shared.title).toBe('Semana Publica');
    expect(shared.items).toHaveLength(1);

    mode = 'not-found';
    await expect(rendePratoApi.getSharedPlan('tok_pub_1')).rejects.toMatchObject({
      kind: 'http',
      status: 404,
    });

    for (const invalidMode of [
      'malformed',
      'bad-recipe',
      'bad-item-section',
      'non-json',
    ] as const) {
      mode = invalidMode;
      await expect(rendePratoApi.getSharedPlan('tok_pub_1')).rejects.toMatchObject({
        kind: 'http',
        status: 502,
      });
    }
  });
});
