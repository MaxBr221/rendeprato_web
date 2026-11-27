import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { FoodResponse, PlanSimulationResponse } from './types/api';

const MOCK_FOODS: FoodResponse[] = [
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
];

const MOCK_SIMULATION: PlanSimulationResponse = {
  goal: 'HIPERTROFIA',
  weeklyBudgetBrl: 130,
  estimatedTotalBrl: 124.5,
  remainingBudgetBrl: 5.5,
  targetDailyProteinGrams: 130,
  estimatedDailyProteinGrams: 134.2,
  estimatedDailyCalories: 2150,
  shoppingList: [
    {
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
    },
    {
      foodId: 11,
      name: 'Arroz branco tipo 1 cru',
      category: 'CARBOIDRATO',
      marketSection: 'Mercearia',
      quantity: 2,
      unitLabel: 'pacote 1 kg',
      unitPriceBrl: 6.49,
      totalPriceBrl: 12.98,
      totalProteinGrams: 144,
      totalCalories: 7160,
    },
  ],
  notes: [
    'Planejamento economico e educativo baseado em valores nutricionais de referencia (nao substitui acompanhamento de nutricionista).',
  ],
};

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  );
}

describe('RendePrato App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('simulates a weekly basket, persists checked market items, and recalculates with custom shelf prices', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const hasCustomPrice = body.customPricesBrl && body.customPricesBrl['1'] === 18.5;

      const responsePayload: PlanSimulationResponse = hasCustomPrice
        ? {
            ...MOCK_SIMULATION,
            estimatedTotalBrl: 117.7,
            remainingBudgetBrl: 12.3,
            shoppingList: [
              {
                ...MOCK_SIMULATION.shoppingList[0],
                unitPriceBrl: 18.5,
                totalPriceBrl: 37,
              },
              MOCK_SIMULATION.shoppingList[1],
            ],
          }
        : MOCK_SIMULATION;

      return new Response(JSON.stringify(responsePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderApp();

    // Seleciona restrição "Sem lactose" e dispara simulação
    await user.click(screen.getByRole('button', { name: 'Sem lactose' }));
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await waitFor(() => {
      expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();
    });

    // Verifica payload enviado à API
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstRequestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(firstRequestBody).toEqual({
      weeklyBudgetBrl: 130,
      goal: 'HIPERTROFIA',
      excludedTags: ['lactose'],
    });

    // Verifica resumo + nota educativa + seções do mercado
    expect(screen.getByText(/134,2g/)).toBeInTheDocument();
    expect(screen.getByText(/nao substitui acompanhamento de nutricionista/i)).toBeInTheDocument();
    expect(screen.getByText('Açougue e Ovos')).toBeInTheDocument();
    expect(screen.getByText('Mercearia')).toBeInTheDocument();

    // Marca item no carrinho e verifica persistência no localStorage
    const chickenCheckbox = screen.getByRole('checkbox', {
      name: /Marcar Peito de frango sem pele no carrinho/i,
    });
    await user.click(chickenCheckbox);
    expect(chickenCheckbox).toHaveAttribute('aria-checked', 'true');
    expect(window.localStorage.getItem('rendeprato:market-checked-items:v1')).toBe('[1]');

    // Edita preço de prateleira do frango e recalcula na API
    const marketSection = screen.getByRole('region', {
      name: /Modo Mercado - Lista de compras por setor/i,
    });
    const editButtons = within(marketSection).getAllByRole('button', {
      name: /Ajustar preço na prateleira/i,
    });
    await user.click(editButtons[0]);

    const priceInput = screen.getByLabelText(/Preço da unidade \(1 kg\)/i);
    await user.clear(priceInput);
    await user.type(priceInput, '18,50');
    await user.click(screen.getByRole('button', { name: 'Aplicar preço' }));

    await user.click(
      screen.getByRole('button', { name: /Recalcular cesta com novos preços/i })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    const secondRequestBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondRequestBody.customPricesBrl).toEqual({ '1': 18.5 });

    await waitFor(() => {
      expect(screen.getByText(/117,70/)).toBeInTheDocument();
    });
  });

  it('allows customizing a food price from the Catalog tab and simulating with it', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/foods/best-protein-value')) {
        return new Response(JSON.stringify([MOCK_FOODS[1], MOCK_FOODS[0]]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(MOCK_SIMULATION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Catálogo & Proteína\/R\$/i }));
    await waitFor(() => {
      expect(screen.getByText('Arroz branco tipo 1 cru')).toBeInTheDocument();
    });

    const customizeButtons = screen.getAllByRole('button', {
      name: /Personalizar preço/i,
    });
    await user.click(customizeButtons[0]);

    const catalogPriceInput = screen.getByLabelText(
      /Preço personalizado para Peito de frango sem pele/i
    );
    await user.clear(catalogPriceInput);
    await user.type(catalogPriceInput, '19,90');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await user.click(screen.getByRole('button', { name: /Simular com estes preços/i }));

    await waitFor(() => {
      expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();
    });

    const simulateCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith('/api/v1/planner/simulate')
    );
    expect(simulateCall).toBeDefined();
    expect(JSON.parse(String(simulateCall![1]?.body)).customPricesBrl).toEqual({
      '1': 19.9,
    });
  });

  it('displays ranking and category-filtered catalog in the Catalog tab', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/foods/best-protein-value')) {
        return new Response(JSON.stringify([MOCK_FOODS[1], MOCK_FOODS[0]]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('category=PROTEINA')) {
        return new Response(JSON.stringify([MOCK_FOODS[0], MOCK_FOODS[1]]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(MOCK_FOODS), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderApp();

    // Abre aba Catálogo & Proteína/R$ (desktop nav)
    await user.click(screen.getByRole('button', { name: /Catálogo & Proteína\/R\$/i }));

    await waitFor(() => {
      expect(screen.getByText('Ranking Proteína por Real')).toBeInTheDocument();
    });

    expect(screen.getByText(/25,3 g\/R\$/)).toBeInTheDocument();
    expect(screen.getByText('Arroz branco tipo 1 cru')).toBeInTheDocument();

    // Filtra por categoria PROTEINA
    const filterGroup = screen.getByRole('group', {
      name: /Filtrar alimentos por categoria/i,
    });
    await user.click(within(filterGroup).getByRole('button', { name: 'Proteína' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/foods?category=PROTEINA'),
        expect.any(Object)
      );
    });
    expect(screen.queryByText('Arroz branco tipo 1 cru')).not.toBeInTheDocument();
  });

  it('shows friendly offline guidance when API is unreachable and renders ProblemDetail 422', async () => {
    const user = userEvent.setup();

    // Primeiro testa API offline
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    renderApp();
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/API do RendePrato offline ou inacessível/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/mvn spring-boot:run/i)).toBeInTheDocument();

    // Agora testa 422 ProblemDetail
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          title: 'Regra de negocio nao atendida',
          status: 422,
          detail: 'Orcamento insuficiente para incluir ao menos um alimento essencial.',
        }),
        {
          status: 422,
          headers: { 'Content-Type': 'application/problem+json' },
        }
      )
    );

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await waitFor(() => {
      expect(screen.getByText('Regra de negocio nao atendida')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Orcamento insuficiente para incluir ao menos um alimento essencial/i)
    ).toBeInTheDocument();

    // Testa 400 ProblemDetail com errors[]
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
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

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await waitFor(() => {
      expect(screen.getByText('Erro de validacao')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/weeklyBudgetBrl: O orcamento semanal minimo para simulacao e R\$ 30,00/i)
    ).toBeInTheDocument();
  });
});
