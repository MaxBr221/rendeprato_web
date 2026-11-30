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
});
