import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, getApiBaseUrl, rendePratoApi } from './api-client';

describe('api-client', () => {
  afterEach(() => {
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
});
