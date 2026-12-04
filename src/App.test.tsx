import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { saveAuthSession, toAuthSession } from './lib/auth-session';
import { saveActiveBasketSession } from './lib/storage';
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

function dispatchBeforeInstallPrompt(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const promptMock = vi.fn(async () => undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: promptMock,
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return promptMock;
}

function mockStandaloneMatchMedia(standalone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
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
      pantryItems: [],
    });

    // Verifica resumo + nota educativa + seções do mercado
    expect(screen.getByText(/134,2g/)).toBeInTheDocument();
    expect(screen.getByText(/nao substitui acompanhamento de nutricionista/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Açougue e Ovos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mercearia' })).toBeInTheDocument();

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

  it('separates Simular, Mercado, and Catálogo tabs, restores saved basket directly in Mercado on reload, and resets checked items only on new simulation', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify(MOCK_SIMULATION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const firstSession = renderApp();
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });

    // Sem Cesta Semanal salva, inicia na aba Simular
    const simulateTabBtn = within(mobileNav).getByRole('button', { name: /^Simular$/i });
    const marketTabBtn = within(mobileNav).getByRole('button', { name: /^Mercado/i });
    expect(simulateTabBtn).toHaveAttribute('aria-current', 'page');

    // Tocar em Mercado sem cesta mostra estado vazio orientativo e volta para Simular em 1 toque
    await user.click(marketTabBtn);
    expect(marketTabBtn).toHaveAttribute('aria-current', 'page');
    await user.click(screen.getByRole('button', { name: /Montar minha cesta semanal/i }));
    expect(simulateTabBtn).toHaveAttribute('aria-current', 'page');

    // Simular leva automaticamente para a aba Mercado com 2 itens restantes no badge
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await waitFor(() => {
      expect(marketTabBtn).toHaveAttribute('aria-current', 'page');
    });
    expect(within(marketTabBtn).getByText('2')).toBeInTheDocument();

    // Marca 1 item no carrinho -> badge de restantes cai para 1
    await user.click(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    );
    expect(within(marketTabBtn).getByText('1')).toBeInTheDocument();

    // Fecha o app em casa e reabre no supermercado: deve abrir direto na aba Mercado com a cesta restaurada
    firstSession.unmount();
    renderApp();

    const reopenedMobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    const reopenedMarketTabBtn = within(reopenedMobileNav).getByRole('button', {
      name: /^Mercado/i,
    });
    expect(reopenedMarketTabBtn).toHaveAttribute('aria-current', 'page');
    expect(within(reopenedMarketTabBtn).getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();

    // Recalcular preço no Modo Mercado preserva o item já marcado (continua restando 1)
    const marketRegion = screen.getByRole('region', {
      name: /Modo Mercado - Lista de compras por setor/i,
    });
    await user.click(
      within(marketRegion).getAllByRole('button', { name: /Ajustar preço na prateleira/i })[0]
    );
    const priceInput = screen.getByLabelText(/Preço da unidade \(1 kg\)/i);
    await user.clear(priceInput);
    await user.type(priceInput, '19,50');
    await user.click(screen.getByRole('button', { name: 'Aplicar preço' }));
    await user.click(screen.getByRole('button', { name: /Recalcular cesta com novos preços/i }));

    await waitFor(() => {
      expect(within(reopenedMarketTabBtn).getByText('1')).toBeInTheDocument();
    });

    // Gerar uma NOVA simulação pela aba Simular limpa os marcados da compra anterior (volta a restar 2)
    await user.click(within(reopenedMobileNav).getByRole('button', { name: /^Simular$/i }));
    await user.click(
      screen.getByRole('button', { name: /Recalcular cesta da semana|Montar cesta da semana/i })
    );
    await user.click(screen.getByRole('button', { name: /Continuar testando sem conta/i }));

    await waitFor(() => {
      expect(reopenedMarketTabBtn).toHaveAttribute('aria-current', 'page');
      expect(within(reopenedMarketTabBtn).getByText('2')).toBeInTheDocument();
    });
  });

  it('supports one-handed row tap to toggle items without triggering price editor and quick-jumps by Setor do Mercado', async () => {
    const user = userEvent.setup();
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(MOCK_SIMULATION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp();
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('region', { name: /Modo Mercado - Lista de compras por setor/i })
      ).toBeInTheDocument();
    });

    // Barra de pílulas por Setor do Mercado mostra setores presentes e restantes por setor
    const sectorNav = screen.getByRole('navigation', {
      name: /Atalhos por setor do mercado/i,
    });
    const butcherPill = within(sectorNav).getByRole('button', { name: /Açougue e Ovos/i });
    const groceryPill = within(sectorNav).getByRole('button', { name: /Mercearia/i });
    expect(within(butcherPill).getByText('1')).toBeInTheDocument();
    expect(within(groceryPill).getByText('1')).toBeInTheDocument();

    // Tocar na pílula do setor rola até a seção correspondente
    await user.click(groceryPill);
    expect(scrollIntoViewMock).toHaveBeenCalled();

    // Tocar diretamente no nome/linha principal do alimento marca o item com uma mão só
    const chickenCheckbox = screen.getByRole('checkbox', {
      name: /Marcar Peito de frango sem pele no carrinho/i,
    });
    expect(chickenCheckbox).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByText('Peito de frango sem pele'));
    expect(chickenCheckbox).toHaveAttribute('aria-checked', 'true');
    expect(within(butcherPill).getByText('✓')).toBeInTheDocument();

    // Tocar em "Ajustar preço na prateleira" abre o editor sem desmarcar o item no carrinho
    const marketRegion = screen.getByRole('region', {
      name: /Modo Mercado - Lista de compras por setor/i,
    });
    await user.click(
      within(marketRegion).getAllByRole('button', { name: /Ajustar preço na prateleira/i })[0]
    );
    expect(screen.getByLabelText(/Preço da unidade \(1 kg\)/i)).toBeInTheDocument();
    expect(chickenCheckbox).toHaveAttribute('aria-checked', 'true');

    // Se "Ocultar marcados" estiver ativo, tocar na pílula de um setor já concluído reexibe o setor e rola até ele
    scrollIntoViewMock.mockClear();
    await user.click(screen.getByRole('button', { name: /Ocultar marcados/i }));
    expect(screen.queryByRole('heading', { name: 'Açougue e Ovos' })).not.toBeInTheDocument();

    await user.click(butcherPill);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Açougue e Ovos' })).toBeInTheDocument();
      expect(scrollIntoViewMock).toHaveBeenCalled();
    });
  });

  it('surfaces simulation error clearly instead of failing silently when triggered from Catalog', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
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
      return Promise.reject(new TypeError('Failed to fetch'));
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
      expect(
        screen.getByText(/API do RendePrato offline ou inacessível/i)
      ).toBeInTheDocument();
    });
  });

  it('triggers native install prompt in one tap on Simular, hides it on Mercado, and remembers dismissal', async () => {
    const user = userEvent.setup();
    const firstSession = renderApp();

    // Simula disparo de beforeinstallprompt pelo navegador Android/Chrome
    const promptMock = dispatchBeforeInstallPrompt('dismissed');

    const installBanner = await screen.findByRole('region', {
      name: /Instalar aplicativo RendePrato/i,
    });
    expect(installBanner).toBeInTheDocument();

    // Na aba Mercado o convite NÃO deve aparecer na área de compras
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    await user.click(within(mobileNav).getByRole('button', { name: /^Mercado/i }));
    expect(
      screen.queryByRole('region', { name: /Instalar aplicativo RendePrato/i })
    ).not.toBeInTheDocument();

    // Volta para Simular e aciona o prompt nativo em 1 toque
    await user.click(within(mobileNav).getByRole('button', { name: /^Simular$/i }));
    const activeBanner = screen.getByRole('region', {
      name: /Instalar aplicativo RendePrato/i,
    });
    await user.click(within(activeBanner).getByRole('button', { name: /Instalar app/i }));
    await waitFor(() => {
      expect(promptMock).toHaveBeenCalledTimes(1);
    });

    // Em uma nova abertura antes de instalar, dispensar o convite persiste no localStorage
    firstSession.unmount();
    const secondSession = renderApp();
    dispatchBeforeInstallPrompt('accepted');

    const dismissableBanner = await screen.findByRole('region', {
      name: /Instalar aplicativo RendePrato/i,
    });
    await user.click(
      within(dismissableBanner).getByRole('button', { name: /Dispensar convite de instalação/i })
    );
    expect(
      screen.queryByRole('region', { name: /Instalar aplicativo RendePrato/i })
    ).not.toBeInTheDocument();

    // Ao recarregar após dispensar, não volta a aparecer
    secondSession.unmount();
    renderApp();
    dispatchBeforeInstallPrompt('accepted');
    expect(
      screen.queryByRole('region', { name: /Instalar aplicativo RendePrato/i })
    ).not.toBeInTheDocument();
  });

  it('shows 2-step Safari instructions on iOS and hides all install prompts in standalone mode', () => {
    const originalUserAgent = navigator.userAgent;
    const originalMatchMedia = window.matchMedia;

    try {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
      });
      mockStandaloneMatchMedia(false);

      const iosSession = renderApp();
      const iosBanner = screen.getByRole('region', {
        name: /Instalar aplicativo RendePrato/i,
      });
      expect(within(iosBanner).getByText(/Compartilhar/i)).toBeInTheDocument();
      expect(within(iosBanner).getByText(/Adicionar à Tela de Início/i)).toBeInTheDocument();
      iosSession.unmount();

      // Em modo standalone (app já instalado), nenhum convite é exibido
      mockStandaloneMatchMedia(true);

      renderApp();
      dispatchBeforeInstallPrompt('accepted');
      expect(
        screen.queryByRole('region', { name: /Instalar aplicativo RendePrato/i })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Instalar app/i })
      ).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: originalUserAgent,
      });
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('combines classic and educational Restrição Alimentar filters, shows guidance, and sends all excludedTags', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(MOCK_SIMULATION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp();

    // Verifica grupo dedicado às preferências nutricionais educativas e nota educativa CFN
    const educationalGroup = screen.getByRole('group', {
      name: /Preferências nutricionais educativas/i,
    });
    expect(
      screen.getByText(/não substituem orientação de nutricionista/i)
    ).toBeInTheDocument();

    // Combina 1 restrição clássica + 3 filtros educativos (4 filtros -> dispara alerta preventivo)
    await user.click(screen.getByRole('button', { name: 'Sem lactose' }));
    await user.click(within(educationalGroup).getByRole('button', { name: /Baixo sódio/i }));
    await user.click(
      within(educationalGroup).getByRole('button', { name: /Sem açúcar adicionado/i })
    );
    await user.click(
      within(educationalGroup).getByRole('button', { name: /Controle glicêmico/i })
    );

    expect(
      screen.getByText(/combinação ampla de filtros/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody.excludedTags).toEqual([
      'lactose',
      'alto_sodio',
      'acucar_adicionado',
      'alto_indice_glicemico',
    ]);
  });

  it('filters Catálogo by combined Restrição Alimentar tags via ?excludedTags= with defensive fallback and readable labels', async () => {
    const user = userEvent.setup();
    const catalogFoods: FoodResponse[] = [
      ...MOCK_FOODS,
      {
        id: 21,
        name: 'Sardinha em lata drenada',
        category: 'PROTEINA',
        marketSection: 'MERCEARIA',
        unitLabel: 'lata 125g',
        unitGrams: 125,
        defaultPriceBrl: 6.9,
        kcalPer100g: 208,
        proteinPer100g: 24.6,
        carbsPer100g: 0,
        fatPer100g: 11.5,
        fiberPer100g: 0,
        proteinPerReal: 4.46,
        restrictionTags: ['peixe', 'alto_sodio'],
      },
      {
        id: 22,
        name: 'Iogurte adoçado integral',
        category: 'PROTEINA',
        marketSection: 'LATICINIOS',
        unitLabel: 'pote 170g',
        unitGrams: 170,
        defaultPriceBrl: 4.5,
        kcalPer100g: 95,
        proteinPer100g: 4.1,
        carbsPer100g: 13.2,
        fatPer100g: 2.8,
        fiberPer100g: 0,
        proteinPerReal: 1.55,
        restrictionTags: ['lactose', 'acucar_adicionado'],
      },
    ];

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/foods/best-protein-value')) {
        return new Response(JSON.stringify([MOCK_FOODS[1], MOCK_FOODS[0]]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      // Simula servidor ainda sem BACK-002 devolvendo todos os alimentos mesmo com ?excludedTags=
      return new Response(JSON.stringify(catalogFoods), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderApp();

    // Combina "Sem lactose" + "Baixo sódio" na aba Simular e navega para Catálogo
    await user.click(screen.getByRole('button', { name: 'Sem lactose' }));
    const educationalGroup = screen.getByRole('group', {
      name: /Preferências nutricionais educativas/i,
    });
    await user.click(within(educationalGroup).getByRole('button', { name: /Baixo sódio/i }));

    await user.click(screen.getByRole('button', { name: /Catálogo & Proteína\/R\$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('excludedTags=lactose%2Calto_sodio'),
        expect.any(Object)
      );
    });

    // Fallback defensivo oculta itens incompatíveis com qualquer uma das restrições combinadas
    expect(screen.queryByText('Sardinha em lata drenada')).not.toBeInTheDocument();
    expect(screen.queryByText('Iogurte adoçado integral')).not.toBeInTheDocument();
    expect(screen.getByText('Arroz branco tipo 1 cru')).toBeInTheDocument();

    // Desativar o toggle "Aplicar meus filtros" volta a exibir os itens com rótulos educativos legíveis
    const filterToggle = screen.getByRole('button', { name: /Aplicar meus filtros/i });
    expect(filterToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(filterToggle);

    await waitFor(() => {
      expect(screen.getByText('Sardinha em lata drenada')).toBeInTheDocument();
      expect(screen.getByText('Iogurte adoçado integral')).toBeInTheDocument();
    });
    expect(screen.getByText('Alto sódio')).toBeInTheDocument();
    expect(screen.getByText('Açúcar adicionado')).toBeInTheDocument();
  });

  it('saves, restores, and clears Perfil Padrão across sessions without overwriting active Cesta Semanal', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(MOCK_SIMULATION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const firstSession = renderApp();

    // Configura orçamento, objetivo, meta proteica e filtros combinados
    const budgetInput = screen.getByLabelText(/Orçamento semanal/i);
    await user.clear(budgetInput);
    await user.type(budgetInput, '180,00');
    await user.click(screen.getByRole('radio', { name: /Emagrecimento/i }));
    await user.type(screen.getByLabelText(/Meta diária de proteína/i), '115');
    await user.click(screen.getByRole('button', { name: 'Sem lactose' }));
    await user.click(screen.getByRole('button', { name: /Baixo sódio/i }));

    // Salva como Perfil Padrão e valida feedback claro de prontidão para login
    await user.click(screen.getByRole('button', { name: /Salvar como perfil padrão/i }));
    expect(
      screen.getByText(/Perfil padrão salvo no aparelho.*sincronizar/i)
    ).toBeInTheDocument();

    // Alterar qualquer campo limpa imediatamente o aviso de recém-salvo
    await user.click(screen.getByRole('radio', { name: /Hipertrofia/i }));
    expect(
      screen.queryByText(/Perfil padrão salvo no aparelho/i)
    ).not.toBeInTheDocument();

    // Reabre sem Cesta Semanal ativa -> formulário inicia pré-preenchido pelo Perfil Padrão salvo
    firstSession.unmount();
    const secondSession = renderApp();
    expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('180,00');
    expect(screen.getByRole('radio', { name: /Emagrecimento/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByLabelText(/Meta diária de proteína/i)).toHaveValue(115);
    expect(screen.getByRole('button', { name: 'Sem lactose' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: /Baixo sódio/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Gera uma Cesta Semanal com parâmetros distintos (130,00 / Hipertrofia) e marca item no carrinho
    const secondBudget = screen.getByLabelText(/Orçamento semanal/i);
    await user.clear(secondBudget);
    await user.type(secondBudget, '130,00');
    await user.click(screen.getByRole('radio', { name: /Hipertrofia/i }));
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await waitFor(() => {
      expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();
    });
    await user.click(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    );

    // Reabre havendo Cesta Semanal ativa (130,00 / Hipertrofia) e Perfil Padrão divergente (180,00 / Emagrecimento)
    secondSession.unmount();
    const thirdSession = renderApp();
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    expect(within(mobileNav).getByRole('button', { name: /^Mercado/i })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    ).toHaveAttribute('aria-checked', 'true');

    // Na aba Simular, a sessão da cesta ativa (130,00 / Hipertrofia) foi preservada até o usuário clicar em Restaurar perfil padrão
    await user.click(within(mobileNav).getByRole('button', { name: /^Simular$/i }));
    expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('130,00');
    expect(screen.getByRole('radio', { name: /Hipertrofia/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    await user.click(screen.getByRole('button', { name: /Restaurar perfil padrão/i }));
    expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('180,00');
    expect(screen.getByRole('radio', { name: /Emagrecimento/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    // Remove o Perfil Padrão salvo
    await user.click(screen.getByRole('button', { name: /Remover perfil padrão/i }));
    expect(
      screen.queryByRole('button', { name: /Remover perfil padrão/i })
    ).not.toBeInTheDocument();

    thirdSession.unmount();
  });

  it('supports Login, Cadastro, transparent password recovery notice, and Minha Conta edit/logout from the header', async () => {
    const user = userEvent.setup();
    const userAccount = {
      id: 9,
      name: 'Maria Silva',
      email: 'maria@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-11-27T12:00:00Z',
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/register')) {
        return new Response(
          JSON.stringify({
            title: 'E-mail ja cadastrado',
            status: 409,
            detail: 'Ja existe uma conta para este e-mail.',
          }),
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }
      if (url.endsWith('/api/v1/auth/login')) {
        const body = JSON.parse(String(init?.body));
        if (body.password !== 'SenhaForte123') {
          return new Response(
            JSON.stringify({
              title: 'Credenciais invalidas',
              status: 401,
              detail: 'E-mail ou senha incorretos.',
            }),
            { status: 401, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-access-9',
            refreshToken: 'refresh-9',
            expiresInSeconds: 900,
            user: userAccount,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify(userAccount), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ ...userAccount, name: body.name }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    // Preserva exatamente 3 abas no rodapé móvel e expõe botão "Entrar" no cabeçalho
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const dialog = screen.getByRole('dialog');

    // Testa aba Criar conta e erro 409 mantendo os dados digitados
    await user.click(within(dialog).getByRole('button', { name: /Criar conta/i }));
    await user.type(within(dialog).getByLabelText(/Nome completo/i), 'Maria Silva');
    await user.type(within(dialog).getByLabelText(/E-mail/i), 'maria@rendeprato.com.br');
    await user.type(within(dialog).getByLabelText(/Senha/i), 'SenhaForte123');
    await user.click(within(dialog).getByRole('button', { name: /Criar minha conta/i }));

    await waitFor(() => {
      expect(within(dialog).getByText(/Ja existe uma conta para este e-mail/i)).toBeInTheDocument();
    });
    expect(within(dialog).getByLabelText(/Nome completo/i)).toHaveValue('Maria Silva');

    // Testa "Esqueci minha senha" transparente e retorna ao Login
    await user.click(within(dialog).getByRole('button', { name: /^Entrar$/i }));
    await user.click(within(dialog).getByRole('button', { name: /Esqueci minha senha/i }));
    expect(
      within(dialog).getByText(/redefinição automática por e-mail ainda não está disponível/i)
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Voltar para entrar/i }));

    // Erro 401 com senha errada e depois sucesso com senha certa
    await user.clear(within(dialog).getByLabelText(/E-mail/i));
    await user.type(within(dialog).getByLabelText(/E-mail/i), 'maria@rendeprato.com.br');
    await user.clear(within(dialog).getByLabelText(/Senha/i));
    await user.type(within(dialog).getByLabelText(/Senha/i), 'errada123');
    await user.click(within(dialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(within(dialog).getByText(/E-mail ou senha incorretos/i)).toBeInTheDocument();
    });

    await user.clear(within(dialog).getByLabelText(/Senha/i));
    await user.type(within(dialog).getByLabelText(/Senha/i), 'SenhaForte123');
    await user.click(within(dialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Cabeçalho mostra o primeiro nome do Usuário; abre Minha Conta, edita nome e faz logout
    const accountTrigger = screen.getByRole('button', { name: /Minha conta: Maria/i });
    await user.click(accountTrigger);
    const accountDialog = screen.getByRole('dialog');
    expect(within(accountDialog).getByText('maria@rendeprato.com.br')).toBeInTheDocument();

    const nameInput = within(accountDialog).getByLabelText(/Nome de exibição/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Maria Oliveira');
    await user.click(within(accountDialog).getByRole('button', { name: /Salvar nome/i }));

    await waitFor(() => {
      expect(within(accountDialog).getByText(/Nome atualizado/i)).toBeInTheDocument();
    });

    await user.click(within(accountDialog).getByRole('button', { name: /Sair da conta/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Entrar$/i })).toBeInTheDocument();
    });
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/v1/auth/logout'))
    ).toBe(true);
  });

  it('implements Testar Antes de Logar flow: 1 free Cesta Semanal, save/2nd-sim invites, preserving basket on login', async () => {
    const user = userEvent.setup();
    const visitorUser = {
      id: 12,
      name: 'Carlos Mendes',
      email: 'carlos@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-11-27T12:00:00Z',
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/register')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-carlos',
            refreshToken: 'refresh-carlos',
            expiresInSeconds: 900,
            user: visitorUser,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me')) {
        return new Response(JSON.stringify(visitorUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    // 1) Visitante simula a 1ª Cesta Semanal livremente sem login
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await waitFor(() => {
      expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();
    });

    // 2) Ao tentar "Salvar semana na conta" no resumo, convida a entrar/criar conta
    await user.click(screen.getByRole('button', { name: /Salvar semana na conta/i }));
    const inviteDialog = screen.getByRole('dialog');
    expect(within(inviteDialog).getByText(/salvar sua Cesta Semanal/i)).toBeInTheDocument();
    await user.click(within(inviteDialog).getByRole('button', { name: /Fechar janela de conta/i }));

    // 3) Ao ajustar um Preço de Prateleira no Modo Mercado e clicar em "Salvar preços na conta", convida a entrar
    const marketRegion = screen.getByRole('region', {
      name: /Modo Mercado - Lista de compras por setor/i,
    });
    await user.click(
      within(marketRegion).getAllByRole('button', { name: /Ajustar preço na prateleira/i })[0]
    );
    const priceInput = screen.getByLabelText(/Preço da unidade \(1 kg\)/i);
    await user.clear(priceInput);
    await user.type(priceInput, '19,90');
    await user.click(screen.getByRole('button', { name: 'Aplicar preço' }));
    await user.click(screen.getByRole('button', { name: /Salvar preços na conta/i }));

    const priceDialog = screen.getByRole('dialog');
    expect(within(priceDialog).getByText(/Preços de Prateleira/i)).toBeInTheDocument();
    await user.click(within(priceDialog).getByRole('button', { name: /Fechar janela de conta/i }));

    // 4) Ao tentar uma 2ª simulação como Visitante na aba Simular, exibe convite não-bloqueante com opção de continuar sem conta
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    await user.click(within(mobileNav).getByRole('button', { name: /^Simular$/i }));
    await user.click(screen.getByRole('button', { name: /Recalcular cesta da semana/i }));

    const secondSimGate = screen.getByRole('region', {
      name: /Convite para entrar antes de nova simulação/i,
    });
    expect(secondSimGate).toBeInTheDocument();
    await user.click(
      within(secondSimGate).getByRole('button', { name: /Continuar testando sem conta/i })
    );

    await waitFor(() => {
      const simulateCalls = fetchMock.mock.calls.filter(([u]) =>
        String(u).endsWith('/api/v1/planner/simulate')
      );
      expect(simulateCalls).toHaveLength(2);
    });

    // 5) Criar conta a partir do convite "Salvar semana na conta" preserva integralmente a Cesta Semanal e os preços
    await user.click(screen.getByRole('button', { name: /Salvar semana na conta/i }));
    const registerDialog = screen.getByRole('dialog');
    await user.click(within(registerDialog).getByRole('button', { name: /Criar conta/i }));
    await user.type(within(registerDialog).getByLabelText(/Nome completo/i), 'Carlos Mendes');
    await user.type(within(registerDialog).getByLabelText(/E-mail/i), 'carlos@rendeprato.com.br');
    await user.type(within(registerDialog).getByLabelText(/Senha/i), 'SenhaSegura1');
    await user.click(within(registerDialog).getByRole('button', { name: /Criar minha conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Carlos/i })).toBeInTheDocument();
    });
    expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();
    expect(screen.getByText(/Preço informado: R\$\s*19,90/i)).toBeInTheDocument();
  });

  it('synchronizes Perfil Padrão with GET/PUT /api/v1/users/me on login and save without overwriting active Cesta Semanal', async () => {
    const user = userEvent.setup();
    let remoteProfile = {
      id: 15,
      name: 'Julia Costa',
      email: 'julia@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: 220,
      defaultGoal: 'ECONOMIA_SAUDAVEL' as const,
      defaultDailyProteinTargetGrams: 95,
      defaultExcludedTags: ['lactose', 'alto_sodio'],
      createdAt: '2026-11-27T12:00:00Z',
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/login')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-julia',
            refreshToken: 'refresh-julia',
            expiresInSeconds: 900,
            user: remoteProfile,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify(remoteProfile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        remoteProfile = {
          ...remoteProfile,
          name: body.name ?? remoteProfile.name,
          defaultWeeklyBudgetBrl: body.defaultWeeklyBudgetBrl ?? remoteProfile.defaultWeeklyBudgetBrl,
          defaultGoal: body.defaultGoal ?? remoteProfile.defaultGoal,
          defaultDailyProteinTargetGrams:
            body.defaultDailyProteinTargetGrams ?? remoteProfile.defaultDailyProteinTargetGrams,
          defaultExcludedTags: body.defaultExcludedTags ?? remoteProfile.defaultExcludedTags,
        };
        return new Response(JSON.stringify(remoteProfile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    // Faz login na conta que já tem Perfil Padrão no servidor -> hidrata o SimulatorForm sem Cesta Semanal ativa
    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/E-mail/i), 'julia@rendeprato.com.br');
    await user.type(within(dialog).getByLabelText(/Senha/i), 'SenhaJulia123');
    await user.click(within(dialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('220,00');
    });
    expect(screen.getByRole('radio', { name: /Economia Saudável/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByLabelText(/Meta diária de proteína/i)).toHaveValue(95);
    expect(screen.getByRole('button', { name: 'Sem lactose' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: /Baixo sódio/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Atualiza o orçamento e salva como Perfil Padrão -> sincroniza PUT /api/v1/users/me
    const budgetInput = screen.getByLabelText(/Orçamento semanal/i);
    await user.clear(budgetInput);
    await user.type(budgetInput, '260,00');
    await user.click(screen.getByRole('button', { name: /Salvar como perfil padrão/i }));

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/v1/users/me') && init?.method === 'PUT'
      );
      expect(putCall).toBeDefined();
      expect(JSON.parse(String(putCall![1]?.body))).toMatchObject({
        name: 'Julia Costa',
        defaultWeeklyBudgetBrl: 260,
        defaultGoal: 'ECONOMIA_SAUDAVEL',
      });
    });
  });

  it('shows expired session banner and opens login modal when refresh fails with 401', async () => {
    const user = userEvent.setup();
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'expired-jwt',
        refreshToken: 'expired-refresh',
        expiresInSeconds: 900,
        user: {
          id: 21,
          name: 'Marcos Silva',
          email: 'marcos@rendeprato.com.br',
          role: 'USER',
          defaultWeeklyBudgetBrl: null,
          defaultGoal: null,
          defaultDailyProteinTargetGrams: null,
          defaultExcludedTags: [],
          createdAt: '2026-11-27T12:00:00Z',
        },
      })
    );

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/users/me')) {
        return new Response(JSON.stringify({ title: 'Nao autorizado', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.endsWith('/api/v1/auth/refresh')) {
        return new Response(JSON.stringify({ title: 'Sessao expirada', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    const alertBanner = await screen.findByRole('alert');
    expect(alertBanner).toHaveTextContent(/Sua sessão expirou/i);

    await user.click(within(alertBanner).getByRole('button', { name: /Entrar novamente/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/Sua sessão expirou\. Entre novamente/i);
  });

  it('displays complete Perfil Padrão in Minha Conta and preserves default fields when updating name', async () => {
    const user = userEvent.setup();
    const remoteUser = {
      id: 30,
      name: 'Julia Costa',
      email: 'julia@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: 220,
      defaultGoal: 'ECONOMIA_SAUDAVEL' as const,
      defaultDailyProteinTargetGrams: 95,
      defaultExcludedTags: ['lactose', 'alto_sodio'],
      createdAt: '2026-11-27T12:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'valid-jwt-30',
        refreshToken: 'valid-refresh-30',
        expiresInSeconds: 900,
        user: remoteUser,
      })
    );

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/users/me') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify(remoteUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            ...remoteUser,
            name: body.name,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/pantry') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('220,00');
    });

    await user.click(screen.getByRole('button', { name: /Minha conta: Julia/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('R$ 220,00');
    expect(dialog).toHaveTextContent('Economia Saudável');
    expect(dialog).toHaveTextContent('95g proteína/dia');
    expect(dialog).toHaveTextContent('Restrições: Lactose, Alto sódio');

    const nameInput = within(dialog).getByLabelText(/Nome de exibição/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Julia Santos');
    await user.click(within(dialog).getByRole('button', { name: /Salvar nome/i }));

    await waitFor(() => {
      expect(within(dialog).getByText(/Nome atualizado com sucesso/i)).toBeInTheDocument();
    });

    const putCall = fetchMock.mock.calls.find(
      ([u, init]) => String(u).endsWith('/api/v1/users/me') && init?.method === 'PUT'
    );
    expect(putCall).toBeDefined();
    expect(JSON.parse(String(putCall![1]?.body))).toEqual({
      name: 'Julia Santos',
      defaultWeeklyBudgetBrl: 220,
      defaultGoal: 'ECONOMIA_SAUDAVEL',
      defaultDailyProteinTargetGrams: 95,
      defaultExcludedTags: ['lactose', 'alto_sodio'],
    });
  });

  it('keeps /users/me sync intact across re-renders and reports sync failure on Salvar como perfil padrão', async () => {
    const user = userEvent.setup();
    const remoteUser = {
      id: 42,
      name: 'Rafael Lima',
      email: 'rafael@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: 240,
      defaultGoal: 'HIPERTROFIA' as const,
      defaultDailyProteinTargetGrams: 140,
      defaultExcludedTags: ['gluten'],
      createdAt: '2026-11-27T12:00:00Z',
    };

    let resolveGetMe: ((res: Response) => void) | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/login')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-rafael',
            refreshToken: 'refresh-rafael',
            expiresInSeconds: 900,
            user: {
              ...remoteUser,
              defaultWeeklyBudgetBrl: null,
              defaultGoal: null,
              defaultDailyProteinTargetGrams: null,
              defaultExcludedTags: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && (!init?.method || init.method === 'GET')) {
        return new Promise<Response>((resolve) => {
          resolveGetMe = resolve;
        });
      }
      if (url.endsWith('/api/v1/users/me') && init?.method === 'PUT') {
        return new Response(JSON.stringify({ title: 'Erro no servidor', status: 500 }), {
          status: 500,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/E-mail/i), 'rafael@rendeprato.com.br');
    await user.type(within(dialog).getByLabelText(/Senha/i), 'SenhaRafael123');
    await user.click(within(dialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(resolveGetMe).not.toBeNull();
    });

    // Provoca re-renderização no session/App antes do GET /users/me responder
    await user.click(screen.getByRole('button', { name: 'Sem carne' }));

    resolveGetMe!(
      new Response(JSON.stringify(remoteUser), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('240,00');
    });
    expect(screen.getByRole('button', { name: 'Sem glúten' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Altera o orçamento e simula falha 500 ao salvar Perfil Padrão remoto
    const budgetInput = screen.getByLabelText(/Orçamento semanal/i);
    await user.clear(budgetInput);
    await user.type(budgetInput, '290,00');
    await user.click(screen.getByRole('button', { name: /Salvar como perfil padrão/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          /Perfil padrão salvo no aparelho, mas não foi possível sincronizar agora com sua conta\./i
        )
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/Perfil padrão salvo e sincronizado na sua conta\./i)
    ).not.toBeInTheDocument();
  });

  it('compares cheaper equivalent options honoring Preços de Prateleira and Restrição Alimentar, swaps in 1 click, and persists across reload', async () => {
    const user = userEvent.setup();
    const initialBasket: PlanSimulationResponse = {
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 56.78,
      remainingBudgetBrl: 73.22,
      targetDailyProteinGrams: 110,
      estimatedDailyProteinGrams: 112,
      estimatedDailyCalories: 1477,
      shoppingList: [
        MOCK_SIMULATION.shoppingList[0],
        MOCK_SIMULATION.shoppingList[1],
      ],
      notes: [],
    };

    const foodsWithLactoseOption = [
      ...MOCK_FOODS,
      {
        id: 9,
        name: 'Queijo minas frescal',
        category: 'PROTEINA' as const,
        marketSection: 'LATICINIOS' as const,
        unitLabel: '400g',
        unitGrams: 400,
        defaultPriceBrl: 8.5,
        kcalPer100g: 260,
        proteinPer100g: 18,
        carbsPer100g: 3,
        fatPer100g: 20,
        fiberPer100g: 0,
        proteinPerReal: 8.47,
        restrictionTags: ['lactose'],
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(initialBasket), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(foodsWithLactoseOption), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const firstRender = renderApp();

    // Seleciona restrição "Sem lactose" e ajusta Preço de Prateleira de Soja no Catálogo para R$ 6,50
    await user.click(screen.getByRole('button', { name: 'Sem lactose' }));
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));

    await screen.findByLabelText(/Resumo da cesta simulada/i);

    // Ajusta preço da Soja no Catálogo para R$ 6,50 e volta para o Modo Mercado
    await user.click(screen.getByRole('button', { name: /^Catálogo$/i }));
    const catalogSection = await screen.findByLabelText(/Catálogo de alimentos/i);
    await within(catalogSection).findByText('Proteína de soja texturizada');
    const soyCard = within(catalogSection)
      .getByText('Proteína de soja texturizada')
      .closest('article') as HTMLElement;
    await user.click(
      within(soyCard).getByRole('button', { name: /Personalizar preço/i })
    );
    const catalogPriceInput = screen.getByLabelText(
      /Preço personalizado para Proteína de soja texturizada/i
    );
    await user.clear(catalogPriceInput);
    await user.type(catalogPriceInput, '6,50');
    await user.click(within(soyCard).getByRole('button', { name: 'Salvar' }));

    await user.click(
      within(
        screen.getByRole('navigation', { name: /Navegação principal/i })
      ).getByRole('button', { name: /Mercado/i })
    );

    // Marca Peito de frango como pego para validar que após trocar o substituto inicia desmarcado
    await user.click(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    );

    const chickenRow = screen
      .getByText('Peito de frango sem pele')
      .closest('li') as HTMLElement;

    await user.click(
      within(chickenRow).getByRole('button', { name: /Trocar por opção mais barata/i })
    );

    const comparisonPanel = await screen.findByRole('region', {
      name: /Opções econômicas para Peito de frango sem pele/i,
    });

    // Opção com lactose não pode aparecer; Soja com Preço de Prateleira R$ 6,50 (3x = R$ 19,50) sim
    expect(within(comparisonPanel).queryByText(/Queijo minas/i)).not.toBeInTheDocument();
    expect(within(comparisonPanel).getByText('Proteína de soja texturizada')).toBeInTheDocument();
    expect(within(comparisonPanel).getByText(/3x pacote 400g/i)).toBeInTheDocument();
    expect(within(comparisonPanel).getByText(/Economia de R\$ 24,30/i)).toBeInTheDocument();
    expect(within(comparisonPanel).getByText(/55,5%/i)).toBeInTheDocument();
    expect(within(comparisonPanel).getByText(/-40,0 g prot/i)).toBeInTheDocument();
    expect(within(comparisonPanel).getByText(/\+852 kcal/i)).toBeInTheDocument();

    await user.click(
      within(comparisonPanel).getByRole('button', { name: /Trocar por esta/i })
    );

    // Resumo atualizado: R$ 19,50 + R$ 12,98 = R$ 32,48 | 106,3 g/dia | 1.599 kcal/dia
    const summary = screen.getByLabelText(/Resumo da cesta simulada/i);
    expect(summary).toHaveTextContent('R$ 32,48');
    expect(summary).toHaveTextContent('106,3g');
    expect(summary).toHaveTextContent('1.599 kcal');

    // Novo item aparece no Modo Mercado e inicia desmarcado no carrinho
    expect(screen.queryByText('Peito de frango sem pele')).not.toBeInTheDocument();
    const soyCheckbox = screen.getByRole('checkbox', {
      name: /Marcar Proteína de soja texturizada no carrinho/i,
    });
    expect(soyCheckbox).toHaveAttribute('aria-checked', 'false');

    // Persiste após recarregar a página
    firstRender.unmount();
    renderApp();
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toHaveTextContent('R$ 32,48');
    expect(screen.getByText('Proteína de soja texturizada')).toBeInTheDocument();
  });

  it('merges quantity and totals without duplicating items when substitute is already in Cesta Semanal', async () => {
    const user = userEvent.setup();
    const basketWithSoy: PlanSimulationResponse = {
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 51.7,
      remainingBudgetBrl: 78.3,
      targetDailyProteinGrams: 120,
      estimatedDailyProteinGrams: 120,
      estimatedDailyCalories: 646,
      shoppingList: [
        MOCK_SIMULATION.shoppingList[0],
        {
          foodId: 8,
          name: 'Proteína de soja texturizada',
          category: 'PROTEINA',
          marketSection: 'Mercearia',
          quantity: 1,
          unitLabel: 'pacote 400g',
          unitPriceBrl: 7.9,
          totalPriceBrl: 7.9,
          totalProteinGrams: 200,
          totalCalories: 1344,
        },
      ],
      notes: [],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(basketWithSoy), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(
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
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    const chickenRow = screen
      .getByText('Peito de frango sem pele')
      .closest('li') as HTMLElement;
    await user.click(
      within(chickenRow).getByRole('button', { name: /Trocar por opção mais barata/i })
    );

    const panel = await screen.findByRole('region', {
      name: /Opções econômicas para Peito de frango sem pele/i,
    });
    await user.click(within(panel).getByRole('button', { name: /Trocar por esta/i }));

    // Soja agora aparece uma única vez, mesclada para 4x pacote 400g e R$ 31,60
    const soyHeadings = screen.getAllByText('Proteína de soja texturizada');
    expect(soyHeadings).toHaveLength(1);
    const mergedRow = soyHeadings[0].closest('li') as HTMLElement;
    expect(mergedRow).toHaveTextContent('4x pacote 400g');
    expect(mergedRow).toHaveTextContent('R$ 31,60');
  });

  it('shows recoverable error state when querying substitutions fails offline and empty state when already cheapest', async () => {
    const user = userEvent.setup();
    let failSubs = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/substitutions')) {
        if (failSubs) {
          throw new TypeError('Failed to fetch');
        }
        return new Response(
          JSON.stringify({ sourceFoodId: 1, options: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    const chickenRow = screen
      .getByText('Peito de frango sem pele')
      .closest('li') as HTMLElement;
    await user.click(
      within(chickenRow).getByRole('button', { name: /Trocar por opção mais barata/i })
    );

    const panel = await screen.findByRole('region', {
      name: /Opções econômicas para Peito de frango sem pele/i,
    });
    await waitFor(() => {
      expect(
        within(panel).getByRole('button', { name: /Tentar conectar novamente/i })
      ).toBeInTheDocument();
    });

    failSubs = false;
    await user.click(
      within(panel).getByRole('button', { name: /Tentar conectar novamente/i })
    );

    await waitFor(() => {
      expect(
        within(panel).getByText(
          /Este item já é a opção mais econômica equivalente dentro das suas restrições/i
        )
      ).toBeInTheDocument();
    });
  });

  it('tracks accumulated savings in summary, supports Desfazer troca after reload, and clears swaps on server recalculation', async () => {
    const user = userEvent.setup();
    const soyInitialItem = {
      foodId: 8,
      name: 'Proteína de soja texturizada',
      category: 'PROTEINA' as const,
      marketSection: 'Mercearia',
      quantity: 1,
      unitLabel: 'pacote 400g',
      unitPriceBrl: 7.9,
      totalPriceBrl: 7.9,
      totalProteinGrams: 200,
      totalCalories: 1344,
    };

    const initialBasket: PlanSimulationResponse = {
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 64.68,
      remainingBudgetBrl: 65.32,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 140.6,
      estimatedDailyCalories: 1669,
      shoppingList: [
        MOCK_SIMULATION.shoppingList[0],
        soyInitialItem,
        MOCK_SIMULATION.shoppingList[1],
      ],
      notes: [],
    };

    let simulationCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        simulationCount += 1;
        if (simulationCount === 1) {
          return new Response(JSON.stringify(initialBasket), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            ...initialBasket,
            estimatedTotalBrl: 61.7,
            remainingBudgetBrl: 68.3,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(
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
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const firstRender = renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    const applyChickenSwap = async () => {
      const chickenRow = screen
        .getByText('Peito de frango sem pele')
        .closest('li') as HTMLElement;
      await user.click(
        within(chickenRow).getByRole('button', { name: /Trocar por opção mais barata/i })
      );
      const panel = await screen.findByRole('region', {
        name: /Opções econômicas para Peito de frango sem pele/i,
      });
      await user.click(within(panel).getByRole('button', { name: /Trocar por esta/i }));
    };

    await applyChickenSwap();

    // Economia acumulada aparece no resumo (R$ 20,10) e persiste após reload
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toHaveTextContent(
      /Economia acumulada com Trocas Econômicas:\s*R\$\s*20,10/i
    );

    firstRender.unmount();
    renderApp();

    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toHaveTextContent(
      /Economia acumulada com Trocas Econômicas:\s*R\$\s*20,10/i
    );
    const mergedRow = screen
      .getByText('Proteína de soja texturizada')
      .closest('li') as HTMLElement;
    expect(mergedRow).toHaveTextContent(/Mesclado via Troca Econômica/i);
    await user.click(within(mergedRow).getByRole('button', { name: /Desfazer troca/i }));

    // Restaura exatamente Peito de frango e Soja (1x) + total original R$ 64,68 e garante ambos desmarcados no carrinho
    expect(screen.getByText('Peito de frango sem pele')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: /Marcar Peito de frango sem pele no carrinho/i,
      })
    ).toHaveAttribute('aria-checked', 'false');
    expect(
      screen.getByText('Proteína de soja texturizada').closest('li')
    ).toHaveTextContent('1x pacote 400g');
    const summaryAfterUndo = screen.getByLabelText(/Resumo da cesta simulada/i);
    expect(summaryAfterUndo).toHaveTextContent('R$ 64,68');
    expect(summaryAfterUndo).not.toHaveTextContent(/Economia acumulada/i);

    // Reaplica a troca e depois recalcula no servidor -> histórico e banner são limpos
    await applyChickenSwap();
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toHaveTextContent(
      /Economia acumulada com Trocas Econômicas:\s*R\$\s*20,10/i
    );

    const riceRow = screen.getByText('Arroz branco tipo 1 cru').closest('li') as HTMLElement;
    await user.click(
      within(riceRow).getByRole('button', { name: /Ajustar preço na prateleira/i })
    );
    const riceInput = within(riceRow).getByRole('textbox');
    await user.clear(riceInput);
    await user.type(riceInput, '5,00');
    await user.click(within(riceRow).getByRole('button', { name: 'Aplicar preço' }));
    await user.click(
      screen.getByRole('button', { name: /Recalcular cesta com novos preços/i })
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toHaveTextContent(
        'R$ 61,70'
      );
    });
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).not.toHaveTextContent(
      /Economia acumulada/i
    );
    expect(screen.queryByRole('button', { name: /Desfazer troca/i })).not.toBeInTheDocument();
  });

  it('opens Pantry Drawer, filters by category/search, handles Restrição Alimentar conflicts and 1..50000g validation, sends pantryItems on simulate, shows R$ 0,00 usage in summary, persists and clears', async () => {
    const user = userEvent.setup();
    const simulationBodies: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        simulationBodies.push(body);
        const pantryItems = (body.pantryItems ?? []) as Array<{
          foodId: number;
          availableGrams: number;
        }>;
        const usedRice = pantryItems.find((item) => item.foodId === 11);

        return new Response(
          JSON.stringify({
            goal: 'HIPERTROFIA',
            weeklyBudgetBrl: 130,
            estimatedTotalBrl: usedRice ? 43.8 : 56.78,
            remainingBudgetBrl: usedRice ? 86.2 : 73.22,
            targetDailyProteinGrams: 130,
            estimatedDailyProteinGrams: 120.0,
            estimatedDailyCalories: 1900,
            shoppingList: usedRice
              ? [MOCK_SIMULATION.shoppingList[0]]
              : MOCK_SIMULATION.shoppingList,
            pantryItemsUsed: usedRice
              ? [
                  {
                    foodId: 11,
                    name: 'Arroz branco tipo 1 cru',
                    category: 'CARBOIDRATO',
                    availableGrams: usedRice.availableGrams,
                    totalProteinGrams: 108,
                    totalCalories: 5370,
                  },
                ]
              : [],
            notes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const firstRender = renderApp();

    // Abre Drawer "O que já tenho em casa" pela aba Simular
    await user.click(
      screen.getByRole('button', { name: /O que já tenho em casa/i })
    );

    const drawer = await screen.findByRole('dialog', {
      name: /O que já tenho em casa/i,
    });

    // Marca Peito de frango inicialmente e depois filtra por Carboidrato + busca "Arroz"
    await within(drawer).findByText('Peito de frango sem pele');
    await user.click(
      within(drawer).getByRole('button', { name: /Adicionar Peito de frango sem pele/i })
    );

    await user.click(within(drawer).getByRole('button', { name: 'Carboidrato' }));
    const searchInput = within(drawer).getByLabelText(/Buscar alimento para a despensa/i);
    await user.type(searchInput, 'Arroz');

    await user.click(
      within(drawer).getByRole('button', { name: /Adicionar Arroz branco tipo 1 cru/i })
    );

    // Incrementa Arroz com "+" (1000g -> 2000g), testa validação inválida 60000 e corrige para 1500g
    await user.click(
      within(drawer).getByRole('button', { name: /Aumentar Arroz branco tipo 1 cru/i })
    );
    const riceGramsInput = within(drawer).getByLabelText(
      /Quantidade em gramas de Arroz branco tipo 1 cru/i
    );
    expect(riceGramsInput).toHaveValue(2000);

    await user.clear(riceGramsInput);
    await user.type(riceGramsInput, '60000');
    expect(within(drawer).getByText(/Informe entre 1g e 50\.000g/i)).toBeInTheDocument();

    await user.clear(riceGramsInput);
    await user.type(riceGramsInput, '1500');

    // Fecha Drawer, ativa "Sem carne" e reabre para validar aviso de conflito sem perder item salvo
    await user.click(within(drawer).getByRole('button', { name: /Fechar despensa/i }));
    await user.click(screen.getByRole('button', { name: 'Sem carne' }));

    await user.click(screen.getByRole('button', { name: /O que já tenho em casa/i }));
    const reopenedDrawer = await screen.findByRole('dialog', {
      name: /O que já tenho em casa/i,
    });
    expect(reopenedDrawer).toHaveTextContent(
      /Pausado nesta simulação por Restrição Alimentar ativa/i
    );
    expect(
      within(reopenedDrawer).queryByRole('button', {
        name: /Adicionar Peito de frango sem pele/i,
      })
    ).not.toBeInTheDocument();

    // Remove o Peito de frango e simula diretamente pelo botão CTA do Drawer
    await user.click(
      within(reopenedDrawer).getByRole('button', {
        name: /Remover Peito de frango sem pele da despensa/i,
      })
    );
    await user.click(
      within(reopenedDrawer).getByRole('button', { name: /Simular com esta despensa/i })
    );

    await waitFor(() => {
      expect(simulationBodies).toHaveLength(1);
    });
    expect(simulationBodies[0].pantryItems).toEqual([
      { foodId: 11, availableGrams: 1500 },
    ]);

    // Resumo mostra aproveitamento a R$ 0,00; Modo Mercado não repete Arroz na lista de compras
    const pantryUsedSection = await screen.findByLabelText(/Aproveitado da sua Despensa/i);
    expect(pantryUsedSection).toHaveTextContent(/Aproveitado da sua Despensa \(R\$ 0,00\)/i);
    expect(pantryUsedSection).toHaveTextContent('Arroz branco tipo 1 cru');
    expect(pantryUsedSection).toHaveTextContent(/1\.500g|1500g/i);
    expect(pantryUsedSection).toHaveTextContent('108,0g prot');
    expect(pantryUsedSection).toHaveTextContent('5.370 kcal');

    const marketSection = screen.getByLabelText(
      /Modo Mercado - Lista de compras por setor/i
    );
    expect(within(marketSection).queryByText('Arroz branco tipo 1 cru')).not.toBeInTheDocument();

    // Persiste após reload e permite limpar pelo atalho do resumo
    firstRender.unmount();
    renderApp();
    expect(screen.getByLabelText(/Aproveitado da sua Despensa/i)).toBeInTheDocument();

    await user.click(
      within(screen.getByLabelText(/Resumo da cesta simulada/i)).getByRole('button', {
        name: /Despensa \(1\)/i,
      })
    );
    const marketDrawer = await screen.findByRole('dialog', {
      name: /O que já tenho em casa/i,
    });
    await user.click(
      within(marketDrawer).getByRole('button', { name: /Limpar despensa/i })
    );
    await user.click(
      within(marketDrawer).getByRole('button', { name: /Simular com esta despensa/i })
    );

    await waitFor(() => {
      expect(simulationBodies).toHaveLength(2);
    });
    expect(simulationBodies[1].pantryItems).toEqual([]);
    expect(
      screen.queryByLabelText(/Aproveitado da sua Despensa/i)
    ).not.toBeInTheDocument();
  });

  it('shows recoverable offline alert in Pantry Drawer when loading foods fails', async () => {
    const user = userEvent.setup();
    let failFoods = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/foods')) {
        if (failFoods) {
          throw new TypeError('Failed to fetch');
        }
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(
      screen.getByRole('button', { name: /O que já tenho em casa/i })
    );

    const drawer = await screen.findByRole('dialog', {
      name: /O que já tenho em casa/i,
    });
    await waitFor(() => {
      expect(
        within(drawer).getByRole('button', { name: /Tentar conectar novamente/i })
      ).toBeInTheDocument();
    });

    failFoods = false;
    await user.click(
      within(drawer).getByRole('button', { name: /Tentar conectar novamente/i })
    );

    await within(drawer).findByText('Peito de frango sem pele');
  });

  it('hydrates Despensa from GET /api/v1/users/me/pantry on login without overwriting active Cesta Semanal, syncs PUT/DELETE/reset, and warns on sync failure', async () => {
    const user = userEvent.setup();
    const userAccount = {
      id: 55,
      name: 'Camila Alves',
      email: 'camila@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-11-29T12:00:00Z',
    };

    const serverPantry = [
      {
        foodId: 11,
        foodName: 'Arroz branco tipo 1 cru',
        category: 'CARBOIDRATO' as const,
        unitLabel: 'pacote 1 kg',
        unitGrams: 1000,
        availableGrams: 2000,
        updatedAt: '2026-11-29T12:00:00Z',
      },
    ];

    const putPayloads: unknown[] = [];
    const deletedFoodIds: string[] = [];
    let failReset = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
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
      if (url.endsWith('/api/v1/auth/login')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-camila',
            refreshToken: 'refresh-camila',
            expiresInSeconds: 900,
            user: userAccount,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(userAccount), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify(serverPantry), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'PUT') {
        const body = JSON.parse(String(init?.body));
        putPayloads.push(body);
        return new Response(JSON.stringify(serverPantry), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.match(/\/api\/v1\/users\/me\/pantry\/\d+$/) && method === 'DELETE') {
        deletedFoodIds.push(url.split('/').pop()!);
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'DELETE') {
        if (failReset) {
          return new Response(JSON.stringify({ title: 'Indisponivel', status: 503 }), {
            status: 503,
            headers: { 'Content-Type': 'application/problem+json' },
          });
        }
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    // 1) Visitante simula Cesta Semanal primeiro
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    // 2) Faz login -> hidrata Despensa do servidor sem perder a Cesta Semanal no Modo Mercado
    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const authDialog = screen.getByRole('dialog');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'camila@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaCamila123');
    await user.click(within(authDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Despensa \(1\)/i })).toBeInTheDocument();
    });
    expect(screen.getByText('Peito de frango sem pele')).toBeInTheDocument();

    // 3) Abre Drawer, ajusta Arroz (PUT), adiciona e remove Peito de frango (PUT + DELETE /{foodId})
    await user.click(screen.getByRole('button', { name: /Despensa \(1\)/i }));
    const drawer = await screen.findByRole('dialog', { name: /O que já tenho em casa/i });
    expect(drawer).toHaveTextContent(/sincronizada automaticamente com sua conta/i);

    await user.click(
      within(drawer).getByRole('button', { name: /Aumentar Arroz branco tipo 1 cru/i })
    );
    await waitFor(() => {
      expect(putPayloads).toContainEqual({
        items: [{ foodId: 11, availableGrams: 3000 }],
      });
    });

    await within(drawer).findByText('Peito de frango sem pele');
    await user.click(
      within(drawer).getByRole('button', { name: /Adicionar Peito de frango sem pele/i })
    );
    await waitFor(() => {
      expect(putPayloads).toContainEqual({
        items: [{ foodId: 1, availableGrams: 1000 }],
      });
    });

    await user.click(
      within(drawer).getByRole('button', {
        name: /Remover Peito de frango sem pele da despensa/i,
      })
    );
    await waitFor(() => {
      expect(deletedFoodIds).toEqual(['1']);
    });

    // 4) Falha ao limpar despensa -> mantém estado local limpo e exibe alerta honesto de sync
    await user.click(within(drawer).getByRole('button', { name: /Limpar despensa/i }));
    await waitFor(() => {
      expect(
        within(drawer).getByText(
          /Sua Despensa foi salva neste aparelho, mas não foi possível sincronizar agora/i
        )
      ).toBeInTheDocument();
    });
    expect(drawer).toHaveTextContent(/Marque o que você já tem na despensa/i);
  });

  it('invites Visitante in Pantry Drawer to sign in and uploads local Despensa via PUT when remote pantry is empty', async () => {
    const user = userEvent.setup();
    const userAccount = {
      id: 77,
      name: 'Diego Nunes',
      email: 'diego@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-11-29T12:00:00Z',
    };

    const uploadedBatches: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/register')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-diego',
            refreshToken: 'refresh-diego',
            expiresInSeconds: 900,
            user: userAccount,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(userAccount), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'PUT') {
        const body = JSON.parse(String(init?.body));
        uploadedBatches.push(body);
        return new Response(
          JSON.stringify([
            {
              foodId: 11,
              foodName: 'Arroz branco tipo 1 cru',
              category: 'CARBOIDRATO',
              unitLabel: 'pacote 1 kg',
              unitGrams: 1000,
              availableGrams: 1000,
              updatedAt: '2026-11-29T12:05:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /O que já tenho em casa/i }));
    const drawer = await screen.findByRole('dialog', { name: /O que já tenho em casa/i });
    await within(drawer).findByText('Arroz branco tipo 1 cru');
    await user.click(
      within(drawer).getByRole('button', { name: /Adicionar Arroz branco tipo 1 cru/i })
    );

    // Visitante vê convite no Drawer e cria conta -> upload em lote dos itens locais
    await user.click(within(drawer).getByRole('button', { name: /Entrar para sincronizar/i }));
    const authDialog = await screen.findByRole('dialog');
    await user.type(within(authDialog).getByLabelText(/Nome/i), 'Diego Nunes');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'diego@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/^Senha/i), 'SenhaDiego123');
    await user.click(within(authDialog).getByRole('button', { name: /Criar minha conta/i }));

    await waitFor(() => {
      expect(uploadedBatches).toEqual([
        { items: [{ foodId: 11, availableGrams: 1000 }] },
      ]);
    });
  });

  it('detects restriction conflict on server-hydrated pantry items, clears validation error on item removal, surfaces simulate errors in Drawer, and clears pantry on logout', async () => {
    const user = userEvent.setup();
    const userAccount = {
      id: 88,
      name: 'Marina Silva',
      email: 'marina@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: 180,
      defaultGoal: 'HIPERTROFIA' as const,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: ['carne'],
      createdAt: '2026-11-29T12:00:00Z',
    };

    const serverPantryWithMeat = [
      {
        foodId: 1,
        foodName: 'Peito de frango sem pele',
        category: 'PROTEINA' as const,
        unitLabel: '1 kg',
        unitGrams: 1000,
        availableGrams: 1000,
        updatedAt: '2026-11-29T12:00:00Z',
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/login')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-marina',
            refreshToken: 'refresh-marina',
            expiresInSeconds: 900,
            user: userAccount,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(userAccount), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify(serverPantryWithMeat), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry/1') && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/planner/simulate')) {
        throw new TypeError('Failed to fetch');
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    // Faz login -> server hidrata Peito de frango (sem restrictionTags no DTO) + perfil com Sem carne
    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const authDialog = screen.getByRole('dialog');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'marina@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaMarina123');
    await user.click(within(authDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Marina/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /O que já tenho em casa/i }));
    const drawer = await screen.findByRole('dialog', { name: /O que já tenho em casa/i });

    // Enriquecimento com catálogo não filtrado detecta tag "carne" -> mostra aviso de conflito
    await waitFor(() => {
      expect(drawer).toHaveTextContent(
        /Pausado nesta simulação por Restrição Alimentar ativa/i
      );
    });

    // Digita valor inválido (0), depois remove o item -> botão "Simular com esta despensa" reabilita!
    const gramsInput = within(drawer).getByLabelText(
      /Quantidade em gramas de Peito de frango sem pele/i
    );
    await user.clear(gramsInput);
    await user.type(gramsInput, '0');
    const simButton = within(drawer).getByRole('button', {
      name: /Simular com esta despensa/i,
    });
    expect(simButton).toBeDisabled();

    await user.click(
      within(drawer).getByRole('button', {
        name: /Remover Peito de frango sem pele da despensa/i,
      })
    );
    expect(simButton).toBeEnabled();

    // Falha de simulação acionada pelo Drawer é exibida dentro do próprio Drawer
    await user.click(simButton);
    await waitFor(() => {
      expect(
        within(drawer).getByRole('button', { name: /Tentar conectar novamente/i })
      ).toBeInTheDocument();
    });

    // Sair da conta limpa a Despensa local para não vazar entre sessões
    await user.click(within(drawer).getByRole('button', { name: /Fechar despensa/i }));
    await user.click(screen.getByRole('button', { name: /Minha conta: Marina/i }));
    const accountDialog = await screen.findByRole('dialog');
    await user.click(within(accountDialog).getByRole('button', { name: /Sair da conta/i }));

    await waitFor(() => {
      expect(screen.getByText(/Despensa \(nenhum item marcado\)/i)).toBeInTheDocument();
    });
  });

  it('switches to Cardápio & Marmitas keeping 3 mobile tabs, toggles Dia a dia and Roteiro de Marmitas linked to Cesta + Despensa, and returns to Lista de Compras', async () => {
    const user = userEvent.setup();
    const basketWithPantry: PlanSimulationResponse = {
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 43.8,
      remainingBudgetBrl: 86.2,
      targetDailyProteinGrams: 120,
      estimatedDailyProteinGrams: 118,
      estimatedDailyCalories: 1850,
      shoppingList: [MOCK_SIMULATION.shoppingList[0]],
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
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(basketWithPantry), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/meal-plan')) {
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    // Mantém estritamente 3 abas no rodapé móvel
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(3);

    // Alterna para Cardápio & Marmitas pelo botão destacado no resumo ou alternador da Cesta
    await user.click(
      screen.getByRole('button', { name: /Ver Cardápio & Marmitas/i })
    );

    const mealSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });

    expect(within(mealSection).getByText('Segunda-feira')).toBeInTheDocument();
    expect(within(mealSection).getByText('Domingo')).toBeInTheDocument();
    expect(within(mealSection).getAllByText(/Peito de frango sem pele/i).length).toBeGreaterThan(0);
    expect(within(mealSection).getAllByText(/Despensa • R\$ 0,00/i).length).toBeGreaterThan(0);
    expect(within(mealSection).getByText(/não substitui acompanhamento de nutricionista/i)).toBeInTheDocument();

    // Filtra um dia específico pelas pílulas e restaura "Todos os 7 dias"
    await user.click(within(mealSection).getByRole('button', { name: 'Segunda-feira' }));
    expect(within(mealSection).getByText('Segunda-feira')).toBeInTheDocument();
    expect(within(mealSection).queryByText('Domingo')).not.toBeInTheDocument();
    await user.click(within(mealSection).getByRole('button', { name: /Todos os 7 dias/i }));
    expect(within(mealSection).getByText('Domingo')).toBeInTheDocument();

    // Alterna para Roteiro de Marmitas (preparo em lote)
    await user.click(
      within(mealSection).getByRole('button', { name: /Roteiro de Marmitas/i })
    );
    expect(
      within(mealSection).getByText(/Lote 1 — Proteínas base da semana/i)
    ).toBeInTheDocument();
    expect(
      within(mealSection).getByText(/Lote 2 — Arroz, grãos e leguminosas/i)
    ).toBeInTheDocument();
    expect(within(mealSection).getByText(/7 a 10 porções individuais/i)).toBeInTheDocument();

    // Volta para Lista de Compras (Modo Mercado)
    await user.click(screen.getByRole('button', { name: /Lista de Compras/i }));
    expect(
      screen.getByRole('heading', { name: /Modo Mercado/i })
    ).toBeInTheDocument();
  });

  it('shows recoverable offline and 5xx alerts in Cardápio & Marmitas without discarding active Cesta Semanal', async () => {
    const user = userEvent.setup();
    let mealPlanFailureMode: 'offline' | '500' | null = 'offline';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/meal-plan')) {
        if (mealPlanFailureMode === 'offline') {
          throw new TypeError('Failed to fetch');
        }
        if (mealPlanFailureMode === '500') {
          return new Response(
            JSON.stringify({ title: 'Erro interno', status: 500, detail: 'Falha temporária' }),
            { status: 500, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));

    const mealSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    await waitFor(() => {
      expect(
        within(mealSection).getByRole('button', { name: /Tentar conectar novamente/i })
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toBeInTheDocument();

    // Também exibe recuperação em erro HTTP 500 sem descartar a Cesta Semanal
    mealPlanFailureMode = '500';
    await user.click(
      within(mealSection).getByRole('button', { name: /Tentar conectar novamente/i })
    );
    await waitFor(() => {
      expect(within(mealSection).getByText('HTTP 500')).toBeInTheDocument();
    });
    expect(
      within(mealSection).getByRole('button', { name: /Tentar conectar novamente/i })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toBeInTheDocument();

    mealPlanFailureMode = null;
    await user.click(
      within(mealSection).getByRole('button', { name: /Tentar conectar novamente/i })
    );

    await within(mealSection).findByText('Segunda-feira');
  });

  it('caches Cardápio & Marmitas in localStorage by basket signature, avoids refetch after reload offline, and supports legacy sessions', async () => {
    const user = userEvent.setup();
    let mealPlanCalls = 0;
    let offlineMealPlan = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/meal-plan')) {
        mealPlanCalls += 1;
        if (offlineMealPlan) {
          throw new TypeError('Failed to fetch');
        }
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const firstRender = renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const firstMealSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    await within(firstMealSection).findByText('Segunda-feira');
    expect(mealPlanCalls).toBe(1);

    // Recarrega offline: deve restaurar Cardápio Semanal salvo sem chamar a API
    firstRender.unmount();
    offlineMealPlan = true;

    const secondRender = renderApp();
    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const cachedMealSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    expect(within(cachedMealSection).getByText('Segunda-feira')).toBeInTheDocument();
    expect(
      within(cachedMealSection).getAllByText(/Peito de frango sem pele/i).length
    ).toBeGreaterThan(0);
    expect(mealPlanCalls).toBe(1);
    secondRender.unmount();

    // Sessão legada no localStorage sem campo cachedMealPlan ou com cache corrompido carrega sem quebrar
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      const raw = window.localStorage.getItem(key);
      if (raw && raw.includes('"shoppingList"')) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        parsed.cachedMealPlan = {
          signature: 'corrupted',
          plan: {
            goal: 'HIPERTROFIA',
            source: 'FALLBACK_LOCAL',
            educationalNote: 'ok',
            days: [{ dayKey: 'SEG', dayLabel: 'Segunda-feira', meals: [null] }],
            prepBatches: [],
          },
        };
        window.localStorage.setItem(key, JSON.stringify(parsed));
      }
    }

    offlineMealPlan = false;
    renderApp();
    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const regeneratedMealSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    await within(regeneratedMealSection).findByText('Segunda-feira');
    expect(mealPlanCalls).toBe(2);
  });

  it('invalidates Cardápio & Marmitas cache and regenerates ingredients automatically after Troca Econômica and Desfazer troca', async () => {
    const user = userEvent.setup();
    let mealPlanCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/meal-plan')) {
        mealPlanCalls += 1;
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const initialSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    expect(
      within(initialSection).getAllByText(/Peito de frango sem pele/i).length
    ).toBeGreaterThan(0);
    expect(
      within(initialSection).queryByText(/Proteína de soja texturizada/i)
    ).not.toBeInTheDocument();
    expect(mealPlanCalls).toBe(1);

    // Volta para Lista de Compras e aplica Troca Econômica (Frango -> Proteína de soja)
    await user.click(screen.getByRole('button', { name: /Lista de Compras/i }));
    const chickenRow = screen
      .getByText('Peito de frango sem pele')
      .closest('li') as HTMLElement;
    await user.click(
      within(chickenRow).getByRole('button', { name: /Trocar por opção mais barata/i })
    );
    const comparisonPanel = await screen.findByRole('region', {
      name: /Opções econômicas para Peito de frango sem pele/i,
    });
    await user.click(
      within(comparisonPanel).getByRole('button', { name: /Trocar por esta/i })
    );

    // Cardápio & Marmitas regenera automaticamente com o substituto aplicado
    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const swappedSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    await waitFor(() => {
      expect(
        within(swappedSection).getAllByText(/Proteína de soja texturizada/i).length
      ).toBeGreaterThan(0);
    });
    expect(
      within(swappedSection).queryByText(/Peito de frango sem pele/i)
    ).not.toBeInTheDocument();
    expect(mealPlanCalls).toBe(2);

    // Desfaz a troca na Lista de Compras -> Cardápio & Marmitas volta ao Frango
    await user.click(screen.getByRole('button', { name: /Lista de Compras/i }));
    const soyRow = screen
      .getByText('Proteína de soja texturizada')
      .closest('li') as HTMLElement;
    await user.click(within(soyRow).getByRole('button', { name: /Desfazer troca/i }));

    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const restoredSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    await waitFor(() => {
      expect(
        within(restoredSection).getAllByText(/Peito de frango sem pele/i).length
      ).toBeGreaterThan(0);
    });
    expect(
      within(restoredSection).queryByText(/Proteína de soja texturizada/i)
    ).not.toBeInTheDocument();
    expect(mealPlanCalls).toBe(2);
  });

  it('honors active Restrição Alimentar filters and regenerates Cardápio & Marmitas when simulating with Despensa', async () => {
    const user = userEvent.setup();
    const initialPlantBasket: PlanSimulationResponse = {
      goal: 'ECONOMIA_SAUDAVEL',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 20.88,
      remainingBudgetBrl: 109.12,
      targetDailyProteinGrams: 110,
      estimatedDailyProteinGrams: 95,
      estimatedDailyCalories: 1650,
      shoppingList: [
        {
          foodId: 8,
          name: 'Proteína de soja texturizada',
          category: 'PROTEINA',
          marketSection: 'Mercearia',
          quantity: 1,
          unitLabel: 'pacote 400g',
          unitPriceBrl: 7.9,
          totalPriceBrl: 7.9,
          totalProteinGrams: 200,
          totalCalories: 1344,
        },
      ],
      notes: [],
    };
    const pantryUpdatedBasket: PlanSimulationResponse = {
      ...initialPlantBasket,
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
    };

    let mealPlanCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/planner/simulate')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          pantryItems?: Array<{ foodId: number; availableGrams: number }>;
        };
        const hasPantry = (body.pantryItems?.length ?? 0) > 0;
        return new Response(
          JSON.stringify(hasPantry ? pantryUpdatedBasket : initialPlantBasket),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/meal-plan')) {
        mealPlanCalls += 1;
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderApp();

    // Seleciona restrições antes de simular
    await user.click(screen.getByRole('button', { name: 'Sem lactose' }));
    await user.click(screen.getByRole('button', { name: 'Baixo sódio' }));
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    await user.click(screen.getByRole('button', { name: /^Cardápio & Marmitas$/i }));
    const restrictedSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    expect(
      within(restrictedSection).getAllByText(/sem adição extra de sal/i).length
    ).toBeGreaterThan(0);
    expect(within(restrictedSection).queryByText(/queijo|manteiga/i)).not.toBeInTheDocument();
    expect(mealPlanCalls).toBe(1);

    // Adiciona item à Despensa e recalcula: Cardápio & Marmitas deve invalidar cache e exibir Despensa • R$ 0,00
    await user.click(screen.getByRole('button', { name: /Despensa \(0\)/i }));
    const drawer = await screen.findByRole('dialog', { name: /O que já tenho em casa/i });
    await within(drawer).findByText('Arroz branco tipo 1 cru');
    await user.click(
      within(drawer).getByRole('button', { name: /Adicionar Arroz branco tipo 1 cru/i })
    );
    await user.click(
      within(drawer).getByRole('button', { name: /Simular com esta despensa/i })
    );

    const updatedSection = await screen.findByRole('region', {
      name: /Cardápio Semanal e Roteiro de Marmitas/i,
    });
    await waitFor(() => {
      expect(
        within(updatedSection).getAllByText(/Arroz branco tipo 1 cru/i).length
      ).toBeGreaterThan(0);
    });
    expect(
      within(updatedSection).getAllByText(/Despensa • R\$ 0,00/i).length
    ).toBeGreaterThan(0);
    expect(mealPlanCalls).toBe(2);
  });

  it('hydrates Preços de Prateleira from cloud on login (cloud priority), uploads Visitante prices when cloud is empty, syncs updates/removals, and clears on logout', async () => {
    const user = userEvent.setup();
    const emptyCloudUser = {
      id: 91,
      name: 'Lucas Ferreira',
      email: 'lucas@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    const syncedUser = {
      id: 92,
      name: 'Renata Lima',
      email: 'renata@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    const uploadedBatches: unknown[] = [];
    const deletedFoodIds: number[] = [];
    let currentAccount: 'empty-cloud' | 'synced' = 'empty-cloud';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/register')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-lucas',
            refreshToken: 'refresh-lucas',
            expiresInSeconds: 900,
            user: emptyCloudUser,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/auth/login')) {
        currentAccount = 'synced';
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-renata',
            refreshToken: 'refresh-renata',
            expiresInSeconds: 900,
            user: syncedUser,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(
          JSON.stringify(currentAccount === 'empty-cloud' ? emptyCloudUser : syncedUser),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        if (currentAccount === 'empty-cloud') {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify([
            {
              foodId: 11,
              foodName: 'Arroz branco tipo 1 cru',
              unitLabel: 'pacote 1 kg',
              defaultPriceBrl: 6.49,
              customPriceBrl: 5.75,
              updatedAt: '2026-12-01T10:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        uploadedBatches.push(body);
        return new Response(
          JSON.stringify([
            {
              foodId: 1,
              foodName: 'Peito de frango sem pele',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: body.items[0].priceBrl,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/food-prices/1') && method === 'DELETE') {
        deletedFoodIds.push(1);
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    // 1) Visitante define Preço de Prateleira no Catálogo e cria conta -> sobe em lote via PUT
    await user.click(screen.getByRole('button', { name: /^Catálogo$/i }));
    const catalog = await screen.findByLabelText(/Catálogo de alimentos/i);
    await within(catalog).findByText('Peito de frango sem pele');
    const chickenCard = within(catalog)
      .getByText('Peito de frango sem pele')
      .closest('article') as HTMLElement;
    await user.click(within(chickenCard).getByRole('button', { name: /Personalizar preço/i }));
    const priceInput = screen.getByLabelText(/Preço personalizado para Peito de frango sem pele/i);
    await user.clear(priceInput);
    await user.type(priceInput, '19,90');
    await user.click(within(chickenCard).getByRole('button', { name: 'Salvar' }));

    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const authDialog = screen.getByRole('dialog');
    await user.click(within(authDialog).getByRole('button', { name: /Criar conta/i }));
    await user.type(within(authDialog).getByLabelText(/Nome completo/i), 'Lucas Ferreira');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'lucas@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaLucas123');
    await user.click(within(authDialog).getByRole('button', { name: /Criar minha conta/i }));

    await waitFor(() => {
      expect(uploadedBatches).toContainEqual({
        items: [{ foodId: 1, priceBrl: 19.9 }],
      });
    });

    // 2) Edita preço autenticado -> PUT; restaura padrão -> DELETE /{foodId}
    await user.click(within(chickenCard).getByRole('button', { name: /Alterar preço salvo/i }));
    const updatedInput = screen.getByLabelText(/Preço personalizado para Peito de frango sem pele/i);
    await user.clear(updatedInput);
    await user.type(updatedInput, '18,50');
    await user.click(within(chickenCard).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(uploadedBatches).toContainEqual({
        items: [{ foodId: 1, priceBrl: 18.5 }],
      });
    });

    await user.click(within(chickenCard).getByRole('button', { name: /Restaurar padrão/i }));
    await waitFor(() => {
      expect(deletedFoodIds).toEqual([1]);
    });

    // 3) Sai da conta e entra como Renata com preço conflituoso local (7,10) vs nuvem (5,75): nuvem vence
    await user.click(screen.getByRole('button', { name: /Minha conta: Lucas/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Sair da conta/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Entrar$/i })).toBeInTheDocument();
    });

    const riceCard = within(catalog)
      .getByText('Arroz branco tipo 1 cru')
      .closest('article') as HTMLElement;
    await user.click(within(riceCard).getByRole('button', { name: /Personalizar preço/i }));
    const riceInput = screen.getByLabelText(/Preço personalizado para Arroz branco tipo 1 cru/i);
    await user.clear(riceInput);
    await user.type(riceInput, '7,10');
    await user.click(within(riceCard).getByRole('button', { name: 'Salvar' }));
    expect(within(riceCard).getByText('R$ 7,10')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Entrar$/i }));
    const loginDialog = screen.getByRole('dialog');
    await user.type(within(loginDialog).getByLabelText(/E-mail/i), 'renata@rendeprato.com.br');
    await user.type(within(loginDialog).getByLabelText(/Senha/i), 'SenhaRenata123');
    await user.click(within(loginDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(within(riceCard).getByText('R$ 5,75')).toBeInTheDocument();
    });
  });

  it('syncs prices on clicking Salvar preços na conta and shows recoverable sync error offline without discarding local prices', async () => {
    const user = userEvent.setup();
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-sync-err',
        refreshToken: 'refresh-sync-err',
        expiresInSeconds: 900,
        user: {
          id: 93,
          name: 'Ana Paulo',
          email: 'ana@rendeprato.com.br',
          role: 'USER',
          defaultWeeklyBudgetBrl: null,
          defaultGoal: null,
          defaultDailyProteinTargetGrams: null,
          defaultExcludedTags: [],
          createdAt: '2026-12-01T12:00:00Z',
        },
      })
    );

    let failPut = true;
    let putCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(
          JSON.stringify({
            id: 93,
            name: 'Ana Paulo',
            email: 'ana@rendeprato.com.br',
            role: 'USER',
            defaultWeeklyBudgetBrl: null,
            defaultGoal: null,
            defaultDailyProteinTargetGrams: null,
            defaultExcludedTags: [],
            createdAt: '2026-12-01T12:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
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
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'PUT') {
        putCalls += 1;
        if (failPut) {
          throw new TypeError('Failed to fetch');
        }
        return new Response(
          JSON.stringify([
            {
              foodId: 1,
              foodName: 'Peito de frango sem pele',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: 18.9,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /^Catálogo$/i }));
    const catalog = await screen.findByLabelText(/Catálogo de alimentos/i);
    await within(catalog).findByText('Peito de frango sem pele');
    const chickenCard = within(catalog)
      .getByText('Peito de frango sem pele')
      .closest('article') as HTMLElement;

    await user.click(within(chickenCard).getByRole('button', { name: /Personalizar preço/i }));
    const priceInput = screen.getByLabelText(/Preço personalizado para Peito de frango sem pele/i);
    await user.clear(priceInput);
    await user.type(priceInput, '18,90');
    await user.click(within(chickenCard).getByRole('button', { name: 'Salvar' }));

    // Falha de rede preserva preço local (R$ 18,90) e mostra aviso recuperável
    await waitFor(() => {
      expect(screen.getByText(/API do RendePrato offline/i)).toBeInTheDocument();
    });
    expect(within(chickenCard).getByText('R$ 18,90')).toBeInTheDocument();

    failPut = false;
    await user.click(screen.getByRole('button', { name: /Salvar preços na conta/i }));
    await waitFor(() => {
      expect(putCalls).toBe(2);
      expect(
        screen.getByText(/Preços do bairro salvos e sincronizados na conta/i)
      ).toBeInTheDocument();
    });
  });

  it('saves active Cesta Semanal via POST /api/v1/plans, syncs item checks, toggles Concluir/Reabrir status, and unlinks on Troca Econômica', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 94,
      name: 'Bruno Dias',
      email: 'bruno@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-bruno',
        refreshToken: 'refresh-bruno',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    const createdPayloads: Array<Record<string, unknown>> = [];
    const itemPatches: Array<{ itemId: string; body: Record<string, unknown> }> = [];
    const statusPatches: Array<{ status: string }> = [];
    let serverStatus: 'ACTIVE' | 'COMPLETED' = 'ACTIVE';

    const buildServerDetail = (checkedChicken: boolean) => ({
      id: 77,
      title: 'Cesta Hipertrofia',
      status: serverStatus,
      goal: 'HIPERTROFIA',
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 56.78,
      checkedItemsTotalBrl: checkedChicken ? 43.8 : 0,
      remainingBudgetBrl: 73.22,
      overBudget: false,
      totalItemsCount: 2,
      checkedItemsCount: checkedChicken ? 1 : 0,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 112,
      estimatedDailyCalories: 1477,
      excludedTags: [],
      items: [
        {
          id: 701,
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
          checked: checkedChicken,
        },
        {
          id: 702,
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
          checked: false,
        },
      ],
      pantryItemsUsed: [],
      notes: [],
      createdAt: '2026-12-01T12:00:00Z',
      updatedAt: '2026-12-01T12:00:00Z',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        createdPayloads.push(body);
        return new Response(JSON.stringify(buildServerDetail(false)), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.match(/\/api\/v1\/plans\/77\/items\/\d+$/) && method === 'PATCH') {
        const itemId = url.split('/').pop() ?? '';
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        itemPatches.push({ itemId, body });
        return new Response(JSON.stringify(buildServerDetail(Boolean(body.checked))), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/77/status') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { status: 'ACTIVE' | 'COMPLETED' };
        statusPatches.push(body);
        serverStatus = body.status;
        return new Response(JSON.stringify(buildServerDetail(true)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/substitutions')) {
        return new Response(JSON.stringify({ title: 'Not Found', status: 404 }), {
          status: 404,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const firstRender = renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    // 1) Salvar semana na conta grava Plano Semanal e exibe selo "Salva no histórico"
    await user.click(screen.getByRole('button', { name: /Salvar semana na conta/i }));
    await screen.findByText(/Salva no histórico/i);
    expect(createdPayloads).toHaveLength(1);
    expect(createdPayloads[0]).toMatchObject({
      goal: 'HIPERTROFIA',
      items: [
        { foodId: 1, quantity: 2, unitPriceBrl: 21.9 },
        { foodId: 11, quantity: 2, unitPriceBrl: 6.49 },
      ],
    });
    expect(String(createdPayloads[0].title ?? '')).toMatch(/Hipertrofia/i);

    // 2) Recarrega página: mantém vínculo do Plano Semanal e sincroniza checklist via PATCH
    firstRender.unmount();
    renderApp();
    expect(screen.getByText(/Salva no histórico/i)).toBeInTheDocument();

    const chickenCheckbox = screen.getByRole('checkbox', {
      name: /Marcar Peito de frango sem pele no carrinho/i,
    });
    await user.click(chickenCheckbox);
    await waitFor(() => {
      expect(itemPatches).toContainEqual({ itemId: '701', body: { checked: true } });
    });

    // 3) Concluir compra -> status COMPLETED bloqueia edição até clicar em Reabrir semana
    await user.click(screen.getByRole('button', { name: /Concluir compra/i }));
    await waitFor(() => {
      expect(statusPatches).toContainEqual({ status: 'COMPLETED' });
    });
    expect(screen.getByText(/Plano Semanal concluído/i)).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    ).toBeDisabled();

    await user.click(screen.getAllByRole('button', { name: /Reabrir semana/i })[0]);
    await waitFor(() => {
      expect(statusPatches).toContainEqual({ status: 'ACTIVE' });
    });
    expect(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    ).not.toBeDisabled();

    // 4) Aplicar Troca Econômica desvincula plano ativo e reabilita "Salvar semana na conta"
    const chickenRow = screen
      .getByText('Peito de frango sem pele')
      .closest('li') as HTMLElement;
    await user.click(
      within(chickenRow).getByRole('button', { name: /Trocar por opção mais barata/i })
    );
    const comparisonPanel = await screen.findByRole('region', {
      name: /Opções econômicas para Peito de frango sem pele/i,
    });
    await user.click(within(comparisonPanel).getByRole('button', { name: /Trocar por esta/i }));

    expect(screen.queryByText(/Salva no histórico/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Salvar semana na conta/i })).toBeInTheDocument();
  });

  it('shows recoverable error when saving active Cesta Semanal fails offline and succeeds on retry', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 95,
      name: 'Clara Souza',
      email: 'clara@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-clara',
        refreshToken: 'refresh-clara',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    let failCreate = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'POST') {
        if (failCreate) {
          throw new TypeError('Failed to fetch');
        }
        return new Response(
          JSON.stringify({
            id: 88,
            title: 'Cesta Hipertrofia',
            status: 'ACTIVE',
            goal: 'HIPERTROFIA',
            weeklyBudgetBrl: 130,
            estimatedTotalBrl: 56.78,
            checkedItemsTotalBrl: 0,
            remainingBudgetBrl: 73.22,
            overBudget: false,
            totalItemsCount: 2,
            checkedItemsCount: 0,
            targetDailyProteinGrams: 130,
            estimatedDailyProteinGrams: 134.2,
            estimatedDailyCalories: 2150,
            excludedTags: [],
            items: [
              {
                id: 801,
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
            createdAt: '2026-12-01T12:00:00Z',
            updatedAt: '2026-12-01T12:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    await user.click(screen.getByRole('button', { name: /Salvar semana na conta/i }));
    await waitFor(() => {
      expect(screen.getByText(/API do RendePrato offline/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Resumo da cesta simulada/i)).toBeInTheDocument();

    failCreate = false;
    await user.click(screen.getByRole('button', { name: /Tentar conectar novamente/i }));
    await screen.findByText(/Salva no histórico/i);
  });

  it('lists saved weeks in Histórico & Meus Preços, previews details, duplicates week with confirmation over unsaved local basket, recovers offline, and deletes plan keeping 3 mobile tabs', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 96,
      name: 'Rafael Costa',
      email: 'rafael@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-rafael',
        refreshToken: 'refresh-rafael',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    let failPlansOnce = true;
    let deletedIds: number[] = [];
    const oldPlanSummary = {
      id: 101,
      title: 'Semana Econômica Passada',
      status: 'COMPLETED' as const,
      goal: 'ECONOMIA_SAUDAVEL' as const,
      weeklyBudgetBrl: 110,
      estimatedTotalBrl: 92.4,
      checkedItemsTotalBrl: 92.4,
      remainingBudgetBrl: 17.6,
      overBudget: false,
      totalItemsCount: 1,
      checkedItemsCount: 1,
      createdAt: '2026-11-24T12:00:00Z',
      updatedAt: '2026-11-25T15:00:00Z',
    };
    const oldPlanDetail = {
      id: 101,
      title: 'Semana Econômica Passada',
      status: 'COMPLETED' as const,
      goal: 'ECONOMIA_SAUDAVEL' as const,
      weeklyBudgetBrl: 110,
      estimatedTotalBrl: 92.4,
      checkedItemsTotalBrl: 92.4,
      remainingBudgetBrl: 17.6,
      overBudget: false,
      totalItemsCount: 1,
      checkedItemsCount: 1,
      targetDailyProteinGrams: 105,
      estimatedDailyProteinGrams: 110,
      estimatedDailyCalories: 1790,
      excludedTags: [],
      items: [
        {
          id: 901,
          foodId: 8,
          name: 'Proteína de soja texturizada',
          category: 'PROTEINA' as const,
          marketSection: 'Mercearia',
          quantity: 3,
          unitLabel: 'pacote 400g',
          unitPriceBrl: 7.9,
          totalPriceBrl: 23.7,
          totalProteinGrams: 600,
          totalCalories: 4032,
          checked: true,
        },
      ],
      pantryItemsUsed: [],
      notes: [],
      createdAt: '2026-11-24T12:00:00Z',
      updatedAt: '2026-11-25T15:00:00Z',
    };
    const duplicatedPlanDetail = {
      ...oldPlanDetail,
      id: 202,
      title: 'Cópia Semana Econômica Passada',
      status: 'ACTIVE' as const,
      checkedItemsCount: 0,
      checkedItemsTotalBrl: 0,
      items: [{ ...oldPlanDetail.items[0], id: 902, checked: false }],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate')) {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        if (failPlansOnce) {
          failPlansOnce = false;
          throw new TypeError('Failed to fetch');
        }
        const activeList = deletedIds.includes(101)
          ? []
          : [oldPlanSummary];
        return new Response(JSON.stringify(activeList), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/101') && method === 'GET') {
        return new Response(JSON.stringify(oldPlanDetail), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/101/duplicate') && method === 'POST') {
        return new Response(JSON.stringify(duplicatedPlanDetail), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/101') && method === 'DELETE') {
        deletedIds.push(101);
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    // 1) Mantém 3 abas móveis mesmo com botão Histórico & Preços no topo
    const mobileNav = screen.getByRole('navigation', { name: /Navegação móvel/i });
    expect(within(mobileNav).getAllByRole('button')).toHaveLength(3);

    // 2) Simula cesta local não salva na conta para validar aviso ao duplicar
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await screen.findByLabelText(/Resumo da cesta simulada/i);

    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const drawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });

    // Falha inicial de rede é recuperável com "Tentar conectar novamente"
    await within(drawer).findByRole('button', { name: /Tentar conectar novamente/i });
    await user.click(
      within(drawer).getByRole('button', { name: /Tentar conectar novamente/i })
    );

    await within(drawer).findByText('Semana Econômica Passada');
    expect(within(drawer).getByText(/Concluída/i)).toBeInTheDocument();

    // Consulta detalhes de uma semana
    await user.click(within(drawer).getByRole('button', { name: /Ver detalhes/i }));
    await within(drawer).findByText(/Proteína de soja texturizada/i);
    expect(within(drawer).getByText(/105g/i)).toBeInTheDocument();

    // Duplica semana -> solicita confirmação antes de substituir cesta local não salva
    await user.click(within(drawer).getByRole('button', { name: /Duplicar compra da semana/i }));
    expect(within(drawer).getByText(/não salva na conta/i)).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: /Confirmar e duplicar/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Histórico & Meus Preços/i })).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Salva no histórico \(Ativa\)/i)).toBeInTheDocument();
    expect(screen.getByText('Proteína de soja texturizada')).toBeInTheDocument();
    const duplicatedCheckbox = screen.getByRole('checkbox', {
      name: /Marcar Proteína de soja texturizada no carrinho/i,
    });
    expect(duplicatedCheckbox).toHaveAttribute('aria-checked', 'false');

    // Reabre painel e exclui semana 101
    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const reopened = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await within(reopened).findByText('Semana Econômica Passada');
    await user.click(within(reopened).getByRole('button', { name: /Excluir semana/i }));
    await user.click(within(reopened).getByRole('button', { name: /Confirmar exclusão/i }));

    await waitFor(() => {
      expect(deletedIds).toEqual([101]);
      expect(within(reopened).queryByText('Semana Econômica Passada')).not.toBeInTheDocument();
    });
  });

  it('manages Meus Preços do Bairro inside Histórico & Meus Preços Drawer for Visitante and Usuário (edit, delete item, clear all)', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 97,
      name: 'Paula Beatriz',
      email: 'paula@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    const upserts: unknown[] = [];
    const deletes: number[] = [];
    let resetCalled = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/login')) {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-paula',
            refreshToken: 'refresh-paula',
            expiresInSeconds: 900,
            user: authUser,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              foodId: 1,
              foodName: 'Peito de frango sem pele',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: 19.5,
              updatedAt: '2026-12-01T12:00:00Z',
            },
            {
              foodId: 11,
              foodName: 'Arroz branco tipo 1 cru',
              unitLabel: 'pacote 1 kg',
              defaultPriceBrl: 6.49,
              customPriceBrl: 5.8,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        upserts.push(body);
        return new Response(
          JSON.stringify([
            {
              foodId: 1,
              foodName: 'Peito de frango sem pele',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: 17.9,
              updatedAt: '2026-12-01T12:05:00Z',
            },
            {
              foodId: 11,
              foodName: 'Arroz branco tipo 1 cru',
              unitLabel: 'pacote 1 kg',
              defaultPriceBrl: 6.49,
              customPriceBrl: 5.8,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/food-prices/11') && method === 'DELETE') {
        deletes.push(11);
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'DELETE') {
        resetCalled = true;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderApp();

    // 1) Visitante define preço no Catálogo e abre Meus Preços do Bairro no painel
    await user.click(screen.getByRole('button', { name: /^Catálogo$/i }));
    const catalog = await screen.findByLabelText(/Catálogo de alimentos/i);
    await within(catalog).findByText('Peito de frango sem pele');
    const chickenCard = within(catalog)
      .getByText('Peito de frango sem pele')
      .closest('article') as HTMLElement;
    await user.click(within(chickenCard).getByRole('button', { name: /Personalizar preço/i }));
    const catInput = screen.getByLabelText(/Preço personalizado para Peito de frango sem pele/i);
    await user.clear(catInput);
    await user.type(catInput, '20,00');
    await user.click(within(chickenCard).getByRole('button', { name: 'Salvar' }));

    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const drawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await user.click(within(drawer).getByRole('button', { name: /Meus Preços do Bairro/i }));
    expect(within(drawer).getByText('Peito de frango sem pele')).toBeInTheDocument();
    expect(within(drawer).getByText(/R\$\s*20,00/)).toBeInTheDocument();

    // Visitante clica para entrar e sincronizar
    await user.click(within(drawer).getByRole('button', { name: /Entrar para sincronizar/i }));
    const loginDialog = await screen.findByRole('dialog');
    await user.type(within(loginDialog).getByLabelText(/E-mail/i), 'paula@rendeprato.com.br');
    await user.type(within(loginDialog).getByLabelText(/Senha/i), 'SenhaPaula123');
    await user.click(within(loginDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Paula/i })).toBeInTheDocument();
    });

    // Abre novamente Meus Preços do Bairro -> hidratado com Peito de frango (19,50) e Arroz (5,80)
    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const authDrawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await user.click(within(authDrawer).getByRole('button', { name: /Meus Preços do Bairro/i }));

    await within(authDrawer).findByText('Arroz branco tipo 1 cru');
    expect(within(authDrawer).getByText(/R\$\s*19,50/)).toBeInTheDocument();
    expect(within(authDrawer).getByText(/R\$\s*5,80/)).toBeInTheDocument();

    // Edita Peito de frango para R$ 17,90 -> PUT
    await user.click(
      within(authDrawer).getByRole('button', { name: /Editar preço de Peito de frango sem pele/i })
    );
    const drawerInput = within(authDrawer).getByLabelText(
      /Novo preço do bairro para Peito de frango sem pele/i
    );
    await user.clear(drawerInput);
    await user.type(drawerInput, '17,90');
    await user.click(within(authDrawer).getByRole('button', { name: /Salvar preço/i }));

    await waitFor(() => {
      expect(upserts).toContainEqual({ items: [{ foodId: 1, priceBrl: 17.9 }] });
    });

    // Remove Arroz individualmente -> DELETE /11
    await user.click(
      within(authDrawer).getByRole('button', { name: /Remover preço de Arroz branco tipo 1 cru/i })
    );
    await waitFor(() => {
      expect(deletes).toEqual([11]);
      expect(within(authDrawer).queryByText('Arroz branco tipo 1 cru')).not.toBeInTheDocument();
    });

    // Limpa todos os preços -> DELETE /api/v1/users/me/food-prices
    await user.click(within(authDrawer).getByRole('button', { name: /Limpar todos os preços/i }));
    await user.click(within(authDrawer).getByRole('button', { name: /Confirmar limpeza/i }));

    await waitFor(() => {
      expect(resetCalled).toBe(true);
      expect(within(authDrawer).queryByText('Peito de frango sem pele')).not.toBeInTheDocument();
    });
  });

  it('opens a COMPLETED week in Market Mode with confirmation, locks edits until Reabrir semana, supports shortcuts, and unlinks when deleting the active plan', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 95,
      name: 'Camila Rocha',
      email: 'camila@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-camila',
        refreshToken: 'refresh-camila',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    let planStatus: 'ACTIVE' | 'COMPLETED' = 'COMPLETED';
    let planExists = true;

    const buildPlanDetail = () => ({
      id: 77,
      title: 'Semana Antiga',
      goal: 'HIPERTROFIA' as const,
      status: planStatus,
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 51.78,
      remainingBudgetBrl: 78.22,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 134.2,
      estimatedDailyCalories: 2150,
      excludedTags: [],
      checkedItemsCount: 1,
      totalItemsCount: 2,
      createdAt: '2026-11-24T12:00:00Z',
      updatedAt: '2026-11-24T12:00:00Z',
      items: [
        {
          id: 801,
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA' as const,
          marketSection: 'Acougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 19.5,
          totalPriceBrl: 39.0,
          totalProteinGrams: 640,
          totalCalories: 3180,
          checked: true,
        },
        {
          id: 802,
          foodId: 11,
          name: 'Arroz branco tipo 1 cru',
          category: 'CARBOIDRATO' as const,
          marketSection: 'Mercearia',
          quantity: 2,
          unitLabel: 'pacote 1 kg',
          unitPriceBrl: 6.39,
          totalPriceBrl: 12.78,
          totalProteinGrams: 144,
          totalCalories: 7160,
          checked: false,
        },
      ],
      pantryItems: [],
      notes: ['Semana salva de referência.'],
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              foodId: 1,
              foodName: 'Peito de frango sem pele',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: 19.5,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        const list = planExists
          ? [
              {
                id: 77,
                title: 'Semana Antiga',
                goal: 'HIPERTROFIA',
                status: planStatus,
                weeklyBudgetBrl: 130,
                estimatedTotalBrl: 51.78,
                targetDailyProteinGrams: 130,
                estimatedDailyProteinGrams: 134.2,
                checkedItemsCount: 1,
                totalItemsCount: 2,
                createdAt: '2026-11-24T12:00:00Z',
                updatedAt: '2026-11-24T12:00:00Z',
              },
            ]
          : [];
        return new Response(JSON.stringify(list), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/77') && method === 'GET') {
        return new Response(JSON.stringify(buildPlanDetail()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/77/status') && method === 'PATCH') {
        planStatus = 'ACTIVE';
        return new Response(JSON.stringify(buildPlanDetail()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/77') && method === 'DELETE') {
        planExists = false;
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Camila/i })).toBeInTheDocument();
    });

    // Cria cesta local não salva para disparar confirmação de sobrescrita ao abrir semana
    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Salvar semana na conta/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const drawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await within(drawer).findByText('Semana Antiga');

    await user.click(
      within(drawer).getByRole('button', { name: /Abrir no Modo Mercado \(Semana Antiga\)/i })
    );
    expect(
      within(drawer).getByText(/Você tem uma Cesta Semanal local ainda não salva na conta/i)
    ).toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: /Confirmar e abrir/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Histórico & Meus Preços/i })).not.toBeInTheDocument();
      expect(screen.getByText(/Salva no histórico \(Concluída\)/i)).toBeInTheDocument();
    });

    // Estado COMPLETED bloqueia checklist, ajustes de preço, trocas, recálculo e limpar carrinho
    expect(screen.getByText(/Plano Semanal concluído/i)).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    ).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /Ajustar preço na prateleira/i })[0]).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Restaurar preço padrão de Peito de frango sem pele/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Recalcular cesta com novos preços/i })
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: /Limpar carrinho/i })).toBeDisabled();

    // Atalho "Gerenciar meus preços" no Modo Mercado abre aba Meus Preços do Bairro no drawer
    await user.click(screen.getByRole('button', { name: /Gerenciar meus preços/i }));
    const pricesDrawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    expect(within(pricesDrawer).getByText('Peito de frango sem pele')).toBeInTheDocument();
    await user.click(within(pricesDrawer).getByRole('button', { name: /Fechar histórico e preços/i }));

    // Reabrir semana pelo banner do Modo Mercado desbloqueia edição
    const statusBanner = screen.getByText(/Plano Semanal concluído/i).closest('[role="status"]');
    expect(statusBanner).not.toBeNull();
    await user.click(
      within(statusBanner as HTMLElement).getByRole('button', { name: /Reabrir semana/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Salva no histórico \(Ativa\)/i)).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
      ).toBeEnabled();
      expect(screen.getByRole('button', { name: /Limpar carrinho/i })).toBeEnabled();
    });

    // Atalho "Ver histórico" -> excluir plano atualmente ativo desvincula do Resumo
    await user.click(screen.getByRole('button', { name: /Ver histórico/i }));
    const historyDialog = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await user.click(
      within(historyDialog).getByRole('button', { name: /Excluir semana \(Semana Antiga\)/i })
    );
    await user.click(within(historyDialog).getByRole('button', { name: /Confirmar exclusão/i }));

    await waitFor(() => {
      expect(within(historyDialog).getByText(/Nenhum Plano Semanal salvo ainda/i)).toBeInTheDocument();
    });

    await user.click(within(historyDialog).getByRole('button', { name: /Fechar histórico e preços/i }));
    expect(screen.queryByText(/Salva no histórico/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Salvar semana na conta/i })).toBeInTheDocument();
  });

  it('recovers failed startup food-prices GET without DELETE, resets prices via SimulatorForm, validates drawer prices, closes on Escape, and isolates account switch after expired session', async () => {
    const user = userEvent.setup();
    const userA = {
      id: 95,
      name: 'Camila Rocha',
      email: 'camila@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    const userB = {
      id: 96,
      name: 'Diego Martins',
      email: 'diego@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    saveActiveBasketSession({
      result: MOCK_SIMULATION,
      weeklyBudgetInput: '130',
      goal: 'HIPERTROFIA',
      proteinTargetInput: '130',
      excludedTags: [],
      customPricesBrl: { 1: 20.5 },
      lastSimulatedCustomPrices: {},
      appliedSubstitutions: [],
      cachedMealPlan: null,
      activePlan: {
        planId: 88,
        title: 'Semana Antiga A',
        status: 'ACTIVE',
        itemIdsByFoodId: { 1: 501, 11: 502 },
      },
    });

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-camila',
        refreshToken: 'refresh-camila',
        expiresInSeconds: 900,
        user: userA,
      })
    );

    let failFoodsCatalog = true;
    let failInitialPricesGet = true;
    let simulateExpiredRefresh = false;
    let activeUser: 'A' | 'B' = 'A';
    let deletedAllPrices = false;
    const putFoodPriceBodiesForB: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        if (failFoodsCatalog) {
          throw new TypeError('Offline');
        }
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(activeUser === 'A' ? userA : userB), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        if (activeUser === 'A' && failInitialPricesGet) {
          return new Response(
            JSON.stringify({ title: 'Erro', status: 500, detail: 'Falha temporária' }),
            { status: 500, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (activeUser === 'B') {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify([
            {
              foodId: 11,
              foodName: 'Arroz branco tipo 1 cru',
              unitLabel: 'pacote 1 kg',
              defaultPriceBrl: 6.49,
              customPriceBrl: 5.9,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'PUT') {
        if (activeUser === 'B') {
          putFoodPriceBodiesForB.push(JSON.parse(String(init?.body ?? '{}')));
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'DELETE') {
        deletedAllPrices = true;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        if (simulateExpiredRefresh) {
          return new Response(JSON.stringify({ title: 'Unauthorized', status: 401 }), {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          });
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/refresh') && method === 'POST') {
        return new Response(JSON.stringify({ title: 'Expired', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (url.endsWith('/api/v1/auth/login') && method === 'POST') {
        activeUser = 'B';
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-diego',
            refreshToken: 'refresh-diego',
            expiresInSeconds: 900,
            user: userB,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Camila/i })).toBeInTheDocument();
    });

    // Startup GET /food-prices falhou -> NÃO enviou DELETE e manteve preço local para retentativa
    expect(deletedAllPrices).toBe(false);

    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const drawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await user.click(within(drawer).getByRole('button', { name: /Meus Preços do Bairro/i }));

    // Recupera catálogo offline + valida limite superior > 5000,00
    expect(await within(drawer).findByText(/carregar os nomes de referência do catálogo/i)).toBeInTheDocument();
    expect(within(drawer).getByText('Alimento #1')).toBeInTheDocument();

    failFoodsCatalog = false;
    await user.click(
      within(drawer).getByRole('button', { name: /Editar preço de Alimento #1/i })
    );
    const input = within(drawer).getByLabelText(/Novo preço do bairro para Alimento #1/i);
    await user.clear(input);
    await user.type(input, '5000,01');
    await user.click(within(drawer).getByRole('button', { name: /Salvar preço/i }));
    expect(
      within(drawer).getByText(/Informe um preço entre R\$ 0,01 e R\$ 5\.000,00\./i)
    ).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: /Cancelar/i }));

    // Retenta GET inicial de /food-prices e depois recarrega catálogo
    failInitialPricesGet = false;
    const retryButtons = within(drawer).getAllByRole('button', {
      name: /Tentar conectar novamente/i,
    });
    await user.click(retryButtons[0]);

    await waitFor(() => {
      expect(within(drawer).getByText('Arroz branco tipo 1 cru')).toBeInTheDocument();
      expect(deletedAllPrices).toBe(false);
    });

    // Recupera catálogo offline via botão de tentar novamente dos alimentos
    await user.click(
      within(drawer).getByRole('button', { name: /Tentar conectar novamente/i })
    );
    await waitFor(() => {
      expect(within(drawer).queryByText(/carregar os nomes de referência do catálogo/i)).not.toBeInTheDocument();
    });

    // Fecha drawer com Escape
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Histórico & Meus Preços/i })).not.toBeInTheDocument();
    });

    // SimulatorForm -> "Restaurar preços padrão" chama DELETE /api/v1/users/me/food-prices
    await user.click(screen.getAllByRole('button', { name: /Simular/i })[0]);
    await user.click(await screen.findByRole('button', { name: /Restaurar preços padrão/i }));
    await waitFor(() => {
      expect(deletedAllPrices).toBe(true);
    });

    // Sessão expira sem logout explícito e User B faz login -> dados/plano de User A são limpos
    simulateExpiredRefresh = true;
    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const expiredDrawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    const signInFromDrawer = await within(expiredDrawer).findByRole('button', {
      name: /Entrar para ver histórico/i,
    });
    await user.click(signInFromDrawer);
    const authDialog = await screen.findByRole('dialog');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'diego@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaDiego123');
    await user.click(within(authDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Diego/i })).toBeInTheDocument();
    });
    expect(putFoodPriceBodiesForB).toEqual([]);
    await user.click(screen.getAllByRole('button', { name: /Mercado/i })[0]);
    expect(screen.queryByText(/Salva no histórico/i)).not.toBeInTheDocument();
  });

  it('reverts Limpar carrinho failure, auto-locks plan to COMPLETED on 422 item update, and unlinks activePlan on recalculation and new simulation', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 97,
      name: 'Elena Nogueira',
      email: 'elena@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-elena',
        refreshToken: 'refresh-elena',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    let failClearItem = true;
    let return422OnItemCheck = false;
    const itemPatchCalls: Array<{ itemId: string; checked: boolean }> = [];

    const buildPlan = (checkedIds: number[], status: 'ACTIVE' | 'COMPLETED' = 'ACTIVE') => ({
      id: 90,
      title: 'Semana Elena',
      goal: 'HIPERTROFIA' as const,
      status,
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 56.78,
      remainingBudgetBrl: 73.22,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 134.2,
      estimatedDailyCalories: 2150,
      excludedTags: [],
      checkedItemsCount: checkedIds.length,
      totalItemsCount: 2,
      createdAt: '2026-12-01T12:00:00Z',
      updatedAt: '2026-12-01T12:00:00Z',
      items: [
        {
          id: 701,
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA' as const,
          marketSection: 'Acougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 21.9,
          totalPriceBrl: 43.8,
          totalProteinGrams: 640,
          totalCalories: 3180,
          checked: checkedIds.includes(1),
        },
        {
          id: 702,
          foodId: 11,
          name: 'Arroz branco tipo 1 cru',
          category: 'CARBOIDRATO' as const,
          marketSection: 'Mercearia',
          quantity: 2,
          unitLabel: 'pacote 1 kg',
          unitPriceBrl: 6.49,
          totalPriceBrl: 12.98,
          totalProteinGrams: 144,
          totalCalories: 7160,
          checked: checkedIds.includes(11),
        },
      ],
      pantryItems: [],
      notes: [],
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'PUT') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'POST') {
        return new Response(JSON.stringify(buildPlan([])), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/plans/90/items/') && method === 'PATCH') {
        const itemId = url.split('/').pop() ?? '';
        const body = JSON.parse(String(init?.body ?? '{}')) as { checked: boolean };
        itemPatchCalls.push({ itemId, checked: body.checked });

        if (return422OnItemCheck) {
          return new Response(
            JSON.stringify({
              title: 'Regra de negócio',
              status: 422,
              detail: 'Plano semanal concluído não pode ter itens alterados.',
            }),
            { status: 422, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (!body.checked && failClearItem && itemId === '701') {
          return new Response(
            JSON.stringify({ title: 'Erro interno', status: 500, detail: 'Falha ao limpar item' }),
            { status: 500, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (body.checked && itemId === '701') {
          return new Response(JSON.stringify(buildPlan([1])), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify(buildPlan([])), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/90/status') && method === 'PATCH') {
        return new Response(JSON.stringify(buildPlan([], 'ACTIVE')), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Elena/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await user.click(await screen.findByRole('button', { name: /Salvar semana na conta/i }));
    await waitFor(() => {
      expect(screen.getByText(/Salva no histórico \(Ativa\)/i)).toBeInTheDocument();
    });

    // Marca Peito de frango -> depois Limpar carrinho falha com 500 e reverte para marcado
    await user.click(
      screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/No carrinho: 1 de 2 itens/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Limpar carrinho/i }));
    await waitFor(() => {
      expect(screen.getByText(/Falha ao limpar item/i)).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
      ).toHaveAttribute('aria-checked', 'true');
    });

    // Segunda tentativa de Limpar carrinho funciona com sucesso
    failClearItem = false;
    await user.click(screen.getByRole('button', { name: /Limpar carrinho/i }));
    await waitFor(() => {
      expect(screen.getByText(/No carrinho: 0 de 2 itens/i)).toBeInTheDocument();
    });

    // PATCH retornando 422 bloqueia o plano automaticamente em COMPLETED
    return422OnItemCheck = true;
    await user.click(
      screen.getByRole('checkbox', { name: /Marcar Arroz branco tipo 1 cru no carrinho/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Salva no histórico \(Concluída\)/i)).toBeInTheDocument();
      expect(screen.getByText(/reabra a semana para marcar itens/i)).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: /Marcar Arroz branco tipo 1 cru no carrinho/i })
      ).toHaveAttribute('aria-checked', 'false');
    });

    // Reabre para liberar edição e testa desvinculação em recálculo e em nova simulação
    return422OnItemCheck = false;
    await user.click(screen.getAllByRole('button', { name: /Reabrir semana/i })[0]);
    await waitFor(() => {
      expect(screen.getByText(/Salva no histórico \(Ativa\)/i)).toBeInTheDocument();
    });

    // Ajustar preço + recalcular desvincula activePlan
    await user.click(screen.getAllByRole('button', { name: /Ajustar preço na prateleira/i })[0]);
    const shelfInput = screen.getByLabelText(/Preço da unidade/i);
    await user.clear(shelfInput);
    await user.type(shelfInput, '18,90');
    await user.click(screen.getByRole('button', { name: /Aplicar preço/i }));
    await user.click(screen.getByRole('button', { name: /Recalcular cesta com novos preços/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Salva no histórico/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Salvar semana na conta/i })).toBeInTheDocument();
    });

    // Salva novamente e faz nova simulação na aba Simular -> desvincula
    await user.click(screen.getByRole('button', { name: /Salvar semana na conta/i }));
    await waitFor(() => {
      expect(screen.getByText(/Salva no histórico \(Ativa\)/i)).toBeInTheDocument();
    });
    await user.click(screen.getAllByRole('button', { name: /Simular/i })[0]);
    await user.click(await screen.findByRole('button', { name: /Recalcular cesta da semana/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Salva no histórico/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Salvar semana na conta/i })).toBeInTheDocument();
    });

    expect(itemPatchCalls.length).toBeGreaterThanOrEqual(4);
  });

  it('opens Leitor de Encarte from simulator keeping 3 tabs, invites Visitante to sign in and resumes, validates file before upload, and handles 503 retry + empty extraction', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const authUser = {
      id: 98,
      name: 'Rafael Moura',
      email: 'rafael@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    let extractAttempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/login') && method === 'POST') {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-rafael',
            refreshToken: 'refresh-rafael',
            expiresInSeconds: 900,
            user: authUser,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/flyer/extract') && method === 'POST') {
        extractAttempt += 1;
        if (extractAttempt === 1) {
          return new Response(
            JSON.stringify({
              title: 'Serviço temporariamente indisponível',
              status: 503,
              detail: 'Gemini temporariamente indisponível para leitura do encarte.',
            }),
            { status: 503, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (extractAttempt === 2) {
          return new Response(
            JSON.stringify({
              modelName: 'gemini-3.8-flash',
              items: [],
              suggestedCustomPricesBrl: {},
              suggestedPromotionalFoodIds: [],
              notes: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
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

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();

    // Mantém estritamente 3 abas na navegação principal
    const desktopNav = screen.getByRole('navigation', { name: /Navegação principal/i });
    expect(within(desktopNav).getAllByRole('button')).toHaveLength(3);

    // Visitante altera orçamento para validar preservação após login
    const budgetInput = screen.getByLabelText(/Orçamento semanal/i);
    await user.clear(budgetInput);
    await user.type(budgetInput, '185');

    await user.click(screen.getByRole('button', { name: /Ler encarte de ofertas/i }));
    const visitorDrawer = await screen.findByRole('dialog', { name: /Leitor de Encarte/i });
    expect(
      within(visitorDrawer).getByRole('button', { name: /Entrar ou criar conta para ler encarte/i })
    ).toBeInTheDocument();

    // Visitante autentica e o Drawer Leitor de Encarte reabre automaticamente mantendo o orçamento
    await user.click(
      within(visitorDrawer).getByRole('button', { name: /Entrar ou criar conta para ler encarte/i })
    );
    const authDialog = await screen.findByRole('dialog');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'rafael@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaRafael123');
    await user.click(within(authDialog).getByRole('button', { name: /Entrar na conta/i }));

    const drawer = await screen.findByRole('dialog', { name: /Leitor de Encarte/i });
    expect(screen.getByLabelText(/Orçamento semanal/i)).toHaveValue('185');

    // Pré-validação client-side: rejeita PDF e imagem > 5 MB sem chamar a API
    const cameraInput = within(drawer).getByLabelText(/Tirar foto do encarte/i) as HTMLInputElement;
    const galleryInput = within(drawer).getByLabelText(
      /Escolher imagem da galeria/i
    ) as HTMLInputElement;
    expect(cameraInput.getAttribute('capture')).toBe('environment');

    const badPdf = new File([new Uint8Array(1024)], 'encarte.pdf', { type: 'application/pdf' });
    await user.upload(galleryInput, badPdf);
    expect(within(drawer).getByRole('alert')).toHaveTextContent(/JPEG, PNG ou WebP/i);
    expect(extractAttempt).toBe(0);

    const oversizedPhoto = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(cameraInput, oversizedPhoto);
    expect(within(drawer).getByRole('alert')).toHaveTextContent(/limite de 5\s*MB/i);
    expect(extractAttempt).toBe(0);

    // Envia foto válida -> 503 -> retenta -> resposta vazia -> envia outra -> 1 item
    const validPhoto1 = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'encarte-1.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(cameraInput, validPhoto1);

    await waitFor(() => {
      expect(
        within(drawer).getByText(/Gemini temporariamente indisponível para leitura do encarte/i)
      ).toBeInTheDocument();
    });

    await user.click(within(drawer).getByRole('button', { name: /Tentar conectar novamente/i }));

    await waitFor(() => {
      expect(
        within(drawer).getByText(/Nenhuma oferta legível encontrada neste encarte/i)
      ).toBeInTheDocument();
    });

    const validPhoto2 = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'encarte-2.png', {
      type: 'image/png',
    });
    await user.upload(galleryInput, validPhoto2);

    await waitFor(() => {
      expect(within(drawer).getByText('Peito de Frango 1kg')).toBeInTheDocument();
    });
  });

  it('reviews Ofertas de Encarte in an editable table: confidence labels, manual link for NONE rows, price validation, and lowest-price consolidation', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const authUser = {
      id: 99,
      name: 'Bruna Alves',
      email: 'bruna@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-bruna',
        refreshToken: 'refresh-bruna',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    let failFoodsCatalog = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.includes('/api/v1/foods')) {
        if (failFoodsCatalog) {
          throw new TypeError('Offline');
        }
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (
        (url.endsWith('/api/v1/users/me/pantry') || url.endsWith('/api/v1/users/me/food-prices')) &&
        method === 'GET'
      ) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/flyer/extract') && method === 'POST') {
        return new Response(
          JSON.stringify({
            modelName: 'gemini-3.8-flash',
            items: [
              {
                extractedProduct: 'Peito de Frango Sadia 1kg',
                extractedPriceBrl: 18.9,
                extractedUnit: '1 kg',
                suggestedFoodId: 1,
                suggestedFoodName: 'Peito de frango sem pele',
                catalogUnitLabel: '1 kg',
                confidence: 'HIGH',
              },
              {
                extractedProduct: 'Filé de Peito Seara 1kg',
                extractedPriceBrl: 16.49,
                extractedUnit: '1 kg',
                suggestedFoodId: 1,
                suggestedFoodName: 'Peito de frango sem pele',
                catalogUnitLabel: '1 kg',
                confidence: 'MEDIUM',
              },
              {
                extractedProduct: 'Arroz Camil 1kg',
                extractedPriceBrl: 4.99,
                extractedUnit: '1 kg',
                suggestedFoodId: null,
                suggestedFoodName: null,
                catalogUnitLabel: null,
                confidence: 'NONE',
              },
            ],
            suggestedCustomPricesBrl: { '1': 16.49 },
            suggestedPromotionalFoodIds: [1],
            notes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Bruna/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Ler encarte de ofertas/i }));
    const drawer = await screen.findByRole('dialog', { name: /Leitor de Encarte/i });
    await user.upload(
      within(drawer).getByLabelText(/Escolher imagem da galeria/i),
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'encarte.jpg', { type: 'image/jpeg' })
    );

    const review = await within(drawer).findByRole('region', { name: /Revisar Ofertas de Encarte/i });
    expect(within(review).getByText('Alta')).toBeInTheDocument();
    expect(within(review).getByText('Média')).toBeInTheDocument();
    expect(within(review).getByText('Sem vínculo')).toBeInTheDocument();

    const sadiaCheckbox = within(review).getByRole('checkbox', {
      name: /Incluir Peito de Frango Sadia 1kg/i,
    });
    const arrozCheckbox = within(review).getByRole('checkbox', { name: /Incluir Arroz Camil 1kg/i });
    expect(sadiaCheckbox).toBeChecked();
    expect(arrozCheckbox).not.toBeChecked();

    // Duas linhas do mesmo alimento consolidam pelo menor preço
    expect(within(review).getByText(/1 alimento em promoção/i)).toBeInTheDocument();
    expect(within(review).getByText(/menor preço: R\$\s*16,49/i)).toBeInTheDocument();

    // Vincula manualmente a linha NONE após recuperar catálogo offline -> marca automaticamente
    expect(
      await within(review).findByText(/carregar os alimentos do catálogo/i)
    ).toBeInTheDocument();
    failFoodsCatalog = false;
    await user.click(
      within(review).getByRole('button', { name: /Tentar conectar novamente/i })
    );
    await waitFor(() => {
      expect(
        within(review).queryByText(/carregar os alimentos do catálogo/i)
      ).not.toBeInTheDocument();
    });

    await user.selectOptions(
      within(review).getByLabelText(/Alimento do catálogo para Arroz Camil 1kg/i),
      '11'
    );
    expect(arrozCheckbox).toBeChecked();
    expect(within(review).getByText(/2 alimentos em promoção/i)).toBeInTheDocument();

    // Preço fora do limite bloqueia a aplicação
    const sadiaPrice = within(review).getByLabelText(/Preço da oferta de Peito de Frango Sadia 1kg/i);
    await user.clear(sadiaPrice);
    await user.type(sadiaPrice, '5000,01');
    expect(
      within(review).getByText(/Revise as linhas destacadas: vincule um alimento e informe um preço entre R\$ 0,01 e R\$ 5\.000,00/i)
    ).toBeInTheDocument();
    expect(within(review).getByRole('button', { name: /Simular com estas promoções/i })).toBeDisabled();

    await user.clear(sadiaPrice);
    await user.type(sadiaPrice, '15,90');
    expect(within(review).getByText(/menor preço: R\$\s*15,90/i)).toBeInTheDocument();
    expect(within(review).getByRole('button', { name: /Simular com estas promoções/i })).toBeEnabled();
  });

  it('simulates with promotionalFoodIds and isolated flyerOffers without polluting BACK-004, badges Market items, clears back to saved prices, and supports opt-in save + logout reset', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const authUser = {
      id: 100,
      name: 'Tatiana Dias',
      email: 'tatiana@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-tatiana',
        refreshToken: 'refresh-tatiana',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    const simulatePayloads: Array<Record<string, unknown>> = [];
    const foodPricePutPayloads: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              foodId: 1,
              foodName: 'Peito de frango sem pele',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: 20.5,
              updatedAt: '2026-12-01T12:00:00Z',
            },
            {
              foodId: 8,
              foodName: 'Proteína de soja texturizada',
              unitLabel: 'pacote 400g',
              defaultPriceBrl: 7.9,
              customPriceBrl: 7.1,
              updatedAt: '2026-12-01T12:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          items: Array<{ foodId: number; priceBrl: number }>;
        };
        foodPricePutPayloads.push(body);
        return new Response(
          JSON.stringify(
            body.items.map((item) => ({
              foodId: item.foodId,
              foodName: item.foodId === 1 ? 'Peito de frango sem pele' : 'Alimento',
              unitLabel: '1 kg',
              defaultPriceBrl: 21.9,
              customPriceBrl: item.priceBrl,
              updatedAt: '2026-12-01T12:05:00Z',
            }))
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/auth/logout') && method === 'POST') {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/flyer/extract') && method === 'POST') {
        return new Response(
          JSON.stringify({
            modelName: 'gemini-3.8-flash',
            items: [
              {
                extractedProduct: 'Peito de Frango 1kg',
                extractedPriceBrl: 15.9,
                extractedUnit: '1 kg',
                suggestedFoodId: 1,
                suggestedFoodName: 'Peito de frango sem pele',
                catalogUnitLabel: '1 kg',
                confidence: 'HIGH',
              },
              {
                extractedProduct: 'Arroz Camil 1kg',
                extractedPriceBrl: 4.99,
                extractedUnit: '1 kg',
                suggestedFoodId: null,
                suggestedFoodName: null,
                catalogUnitLabel: null,
                confidence: 'NONE',
              },
            ],
            suggestedCustomPricesBrl: { '1': 15.9 },
            suggestedPromotionalFoodIds: [1],
            notes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        simulatePayloads.push(body);
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Tatiana/i })).toBeInTheDocument();
    });

    // Aguarda hidratação de Meus Preços do Bairro (20,50 e 7,10)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Restaurar preços padrão/i })).toBeInTheDocument();
    });

    // Abre Leitor de Encarte, envia foto, vincula Arroz e simula SEM marcar "Salvar nos Meus Preços"
    await user.click(screen.getByRole('button', { name: /Ler encarte de ofertas/i }));
    const drawer = await screen.findByRole('dialog', { name: /Leitor de Encarte/i });
    await user.upload(
      within(drawer).getByLabelText(/Escolher imagem da galeria/i),
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'ofertas.jpg', { type: 'image/jpeg' })
    );

    const review = await within(drawer).findByRole('region', { name: /Revisar Ofertas de Encarte/i });
    await user.selectOptions(
      within(review).getByLabelText(/Alimento do catálogo para Arroz Camil 1kg/i),
      '11'
    );
    expect(
      within(review).getByRole('checkbox', { name: /Salvar também nos Meus Preços do Bairro/i })
    ).not.toBeChecked();

    await user.click(within(review).getByRole('button', { name: /Simular com estas promoções/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Leitor de Encarte/i })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Modo Mercado' })).toBeInTheDocument();
    });

    expect(simulatePayloads[0]).toMatchObject({
      promotionalFoodIds: [1, 11],
      customPricesBrl: { '1': 15.9, '8': 7.1, '11': 4.99 },
    });
    expect(foodPricePutPayloads).toHaveLength(0);

    // Itens contemplados recebem selo "Oferta de Encarte" e resumo no Modo Mercado
    expect(screen.getAllByText('Oferta de Encarte')).toHaveLength(2);
    expect(screen.getByText(/2 Ofertas de Encarte ativas/i)).toBeInTheDocument();

    // Meus Preços do Bairro da conta continuam intactos (20,50, não 15,90)
    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const pricesDrawer = await screen.findByRole('dialog', { name: /Histórico & Meus Preços/i });
    await user.click(within(pricesDrawer).getByRole('button', { name: /Meus Preços do Bairro/i }));
    expect(await within(pricesDrawer).findByText(/R\$\s*20,50/)).toBeInTheDocument();
    expect(within(pricesDrawer).queryByText('Arroz branco tipo 1 cru')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Limpa ofertas de encarte -> selos somem e recálculo volta aos preços salvos sem promotionalFoodIds
    await user.click(screen.getByRole('button', { name: /Limpar Ofertas de Encarte/i }));
    expect(screen.queryByText('Oferta de Encarte')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Recalcular cesta com novos preços/i }));
    await waitFor(() => {
      expect(simulatePayloads).toHaveLength(2);
    });
    expect(simulatePayloads[1].promotionalFoodIds).toBeUndefined();
    expect(simulatePayloads[1].customPricesBrl).toEqual({ '1': 20.5, '8': 7.1 });

    // Agora marca opt-in "Salvar também nos Meus Preços do Bairro" -> envia PUT BACK-004 + simula
    await user.click(screen.getAllByRole('button', { name: /Simular/i })[0]);
    await user.click(screen.getByRole('button', { name: /Ler encarte de ofertas/i }));
    const drawer2 = await screen.findByRole('dialog', { name: /Leitor de Encarte/i });
    await user.upload(
      within(drawer2).getByLabelText(/Escolher imagem da galeria/i),
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'ofertas-2.jpg', { type: 'image/jpeg' })
    );
    const review2 = await within(drawer2).findByRole('region', {
      name: /Revisar Ofertas de Encarte/i,
    });
    await user.click(
      within(review2).getByRole('checkbox', { name: /Salvar também nos Meus Preços do Bairro/i })
    );
    await user.click(within(review2).getByRole('button', { name: /Simular com estas promoções/i }));

    await waitFor(() => {
      expect(foodPricePutPayloads).toHaveLength(1);
      expect(simulatePayloads).toHaveLength(3);
    });
    expect(foodPricePutPayloads[0]).toEqual({
      items: [{ foodId: 1, priceBrl: 15.9 }],
    });
    expect(simulatePayloads[2]).toMatchObject({
      promotionalFoodIds: [1],
      customPricesBrl: { '1': 15.9, '8': 7.1 },
    });

    // Sair limpa ofertas de encarte e preços da sessão
    await user.click(screen.getByRole('button', { name: /Minha conta: Tatiana/i }));
    const accountDialog = await screen.findByRole('dialog');
    await user.click(within(accountDialog).getByRole('button', { name: /Sair/i }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Limpar Ofertas de Encarte/i })).not.toBeInTheDocument();
      expect(screen.queryByText('Oferta de Encarte')).not.toBeInTheDocument();
    });
  });

  it('keeps FlyerScannerDrawer open across 413, 422, and network errors with retry recovery, and resets state on 401 expiry', async () => {
    const user = userEvent.setup();
    const carlosUser = {
      id: 201,
      name: 'Carlos Silva',
      email: 'carlos@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };
    const beatrizUser = {
      ...carlosUser,
      id: 202,
      name: 'Beatriz Costa',
      email: 'beatriz@rendeprato.com.br',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-carlos',
        refreshToken: 'refresh-carlos',
        expiresInSeconds: 900,
        user: carlosUser,
      })
    );

    let extractCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const headers = new Headers(init?.headers);
      const authHeader = headers.get('Authorization');
      const currentUser = authHeader === 'Bearer jwt-beatriz' ? beatrizUser : carlosUser;

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(currentUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/refresh') && method === 'POST') {
        return new Response(
          JSON.stringify({ title: 'Sessão expirada', status: 401, detail: 'Faça login novamente.' }),
          { status: 401, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }
      if (url.endsWith('/api/v1/auth/login') && method === 'POST') {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-beatriz',
            refreshToken: 'refresh-beatriz',
            expiresInSeconds: 900,
            user: beatrizUser,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/flyer/extract') && method === 'POST') {
        extractCalls += 1;
        if (extractCalls === 1) {
          return new Response(
            JSON.stringify({
              title: 'Arquivo grande',
              status: 413,
              detail: 'Imagem acima do limite de 5 MB.',
            }),
            { status: 413, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (extractCalls === 2) {
          return new Response(
            JSON.stringify({
              title: 'Leitura indisponível',
              status: 422,
              detail: 'Nenhum preço legível encontrado no encarte.',
            }),
            { status: 422, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (extractCalls === 3) {
          throw new TypeError('Failed to fetch');
        }
        if (extractCalls === 4) {
          return new Response(
            JSON.stringify({
              modelName: 'gemini-3.8-flash',
              items: [
                {
                  extractedProduct: 'Peito de Frango Sadia 1kg',
                  extractedPriceBrl: 16.9,
                  extractedUnit: '1 kg',
                  suggestedFoodId: 1,
                  suggestedFoodName: 'Peito de frango sem pele',
                  catalogUnitLabel: '1 kg',
                  confidence: 'HIGH',
                },
              ],
              suggestedCustomPricesBrl: { 1: 16.9 },
              suggestedPromotionalFoodIds: [1],
              notes: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ title: 'Não autorizado', status: 401, detail: 'Token expirado.' }),
          { status: 401, headers: { 'Content-Type': 'application/problem+json' } }
        );
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Carlos/i })).toBeInTheDocument();
    });

    const openFlyerBtn = screen
      .getAllByRole('button')
      .find(
        (button) =>
          /encarte/i.test(button.textContent ?? '') && !/limpar/i.test(button.textContent ?? '')
      );
    expect(openFlyerBtn).toBeDefined();
    await user.click(openFlyerBtn!);

    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText(/Leitor de Encarte/i)).toBeInTheDocument();

    const getGalleryInput = (container: HTMLElement): HTMLInputElement => {
      const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'));
      const gallery = inputs.find((input) => !input.hasAttribute('capture')) ?? inputs[0];
      expect(gallery).toBeDefined();
      return gallery;
    };

    const retryOrUpload = async (fileName: string) => {
      const retryButton = within(drawer).queryByRole('button', { name: /Tentar novamente/i });
      if (retryButton) {
        await user.click(retryButton);
        return;
      }
      await user.upload(
        getGalleryInput(drawer),
        new File([new Uint8Array([0xff, 0xd8, 0xff])], fileName, { type: 'image/jpeg' })
      );
    };

    // Tentativa 1 -> 413 mantém drawer aberto
    await user.upload(
      getGalleryInput(drawer),
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'encarte-1.jpg', { type: 'image/jpeg' })
    );
    expect(await within(drawer).findByText(/Imagem acima do limite de 5 MB\./i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Tentativa 2 -> 422 mantém drawer aberto
    await retryOrUpload('encarte-2.jpg');
    expect(
      await within(drawer).findByText(/Nenhum preço legível encontrado no encarte\./i)
    ).toBeInTheDocument();

    // Tentativa 3 -> falha de rede mantém drawer aberto
    await retryOrUpload('encarte-3.jpg');
    await waitFor(() => {
      expect(extractCalls).toBe(3);
      expect(within(drawer).getByRole('alert')).toBeInTheDocument();
    });

    // Tentativa 4 -> recuperação com 200 e tabela de revisão
    await retryOrUpload('encarte-4.jpg');
    expect(await within(drawer).findByText(/Peito de Frango Sadia 1kg/i)).toBeInTheDocument();

    // Tentativa 5 -> 401 com falha de refresh expira sessão, limpa estado prévio e pede novo login
    await user.upload(
      getGalleryInput(drawer),
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'encarte-5.jpg', { type: 'image/jpeg' })
    );
    await waitFor(() => {
      expect(within(drawer).queryByText(/Peito de Frango Sadia 1kg/i)).not.toBeInTheDocument();
      expect(within(drawer).getByRole('button', { name: /Entrar/i })).toBeInTheDocument();
    });

    await user.click(within(drawer).getByRole('button', { name: /Entrar/i }));
    const dialogs = await screen.findAllByRole('dialog');
    const authDialog = dialogs[dialogs.length - 1];
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'beatriz@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaBeatriz123');
    await user.click(within(authDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Beatriz/i })).toBeInTheDocument();
    });
    const resumedDrawer = await screen.findByRole('dialog');
    expect(within(resumedDrawer).getByText(/Leitor de Encarte/i)).toBeInTheDocument();
    expect(within(resumedDrawer).queryByText(/Peito de Frango Sadia 1kg/i)).not.toBeInTheDocument();
    expect(within(resumedDrawer).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps customPricesBrl empty on flyer-only simulations in Market Mode without SavePricesButton and persists flyerOffers across reload', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 205,
      name: 'Marcos Prado',
      email: 'marcos@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-01T12:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-marcos',
        refreshToken: 'refresh-marcos',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    const simulationResponse: PlanSimulationResponse = {
      ...MOCK_SIMULATION,
      estimatedTotalBrl: 42.98,
      remainingBudgetBrl: 87.02,
      shoppingList: [
        {
          ...MOCK_SIMULATION.shoppingList[0],
          unitPriceBrl: 16.5,
          totalPriceBrl: 33,
        },
        {
          ...MOCK_SIMULATION.shoppingList[1],
          unitPriceBrl: 4.99,
          totalPriceBrl: 9.98,
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/flyer/extract') && method === 'POST') {
        return new Response(
          JSON.stringify({
            modelName: 'gemini-3.8-flash',
            items: [
              {
                extractedProduct: 'Peito de Frango 1kg',
                extractedPriceBrl: 16.5,
                extractedUnit: '1 kg',
                suggestedFoodId: 1,
                suggestedFoodName: 'Peito de frango sem pele',
                catalogUnitLabel: '1 kg',
                confidence: 'HIGH',
              },
              {
                extractedProduct: 'Arroz Branco 1kg',
                extractedPriceBrl: 4.99,
                extractedUnit: 'pacote 1 kg',
                suggestedFoodId: 11,
                suggestedFoodName: 'Arroz branco tipo 1 cru',
                catalogUnitLabel: 'pacote 1 kg',
                confidence: 'HIGH',
              },
            ],
            suggestedCustomPricesBrl: { 1: 16.5, 11: 4.99 },
            suggestedPromotionalFoodIds: [1, 11],
            notes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        expect(body.promotionalFoodIds).toEqual([1, 11]);
        expect(body.customPricesBrl).toEqual({ '1': 16.5, '11': 4.99 });
        return new Response(JSON.stringify(simulationResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const firstRender = renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Marcos/i })).toBeInTheDocument();
    });

    const openFlyerBtn = screen
      .getAllByRole('button')
      .find(
        (button) =>
          /encarte/i.test(button.textContent ?? '') && !/limpar/i.test(button.textContent ?? '')
      );
    expect(openFlyerBtn).toBeDefined();
    await user.click(openFlyerBtn!);

    const drawer = await screen.findByRole('dialog');
    const fileInput =
      Array.from(drawer.querySelectorAll<HTMLInputElement>('input[type="file"]')).find(
        (input) => !input.hasAttribute('capture')
      ) ?? drawer.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).toBeTruthy();

    await user.upload(
      fileInput!,
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'ofertas-marcos.jpg', { type: 'image/jpeg' })
    );

    expect(await within(drawer).findByText(/Peito de Frango 1kg/i)).toBeInTheDocument();
    const optInCheckbox = within(drawer).getByRole('checkbox', {
      name: /Salvar também nos Meus Preços do Bairro/i,
    });
    expect(optInCheckbox).not.toBeChecked();

    await user.click(within(drawer).getByRole('button', { name: /Simular/i }));
    await waitFor(() => {
      expect(screen.getByText('Resumo da sua semana')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /Mercado/i })[0]);
    expect(screen.getAllByText('Oferta de Encarte')).toHaveLength(2);
    expect(screen.getByText(/2 Ofertas de Encarte ativas/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 preços personalizados/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar preços na conta/i })).not.toBeInTheDocument();

    // Recarregamento da página preserva flyerOffers e selos sem perder estado da sessão
    firstRender.unmount();
    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Marcos/i })).toBeInTheDocument();
    });
    await user.click(screen.getAllByRole('button', { name: /Mercado/i })[0]);
    expect(await screen.findAllByText('Oferta de Encarte')).toHaveLength(2);
    expect(screen.getByText(/2 Ofertas de Encarte ativas/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 preços personalizados/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar preços na conta/i })).not.toBeInTheDocument();
  });

  function stubVisualCardCanvasAndBlob(objectUrl: string) {
    const mockCtx = {
      fillStyle: '',
      font: '',
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 14 }),
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
      cb(new Blob(['png-bytes'], { type: type ?? 'image/png' }));
    });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue(objectUrl);
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    return { anchorClickSpy, createObjectUrlSpy, revokeObjectUrlSpy };
  }

  it('opens Compartilhar & Exportar drawer for Visitante keeping 3 tabs, previews Card Visual 9:16, downloads PNG, copies local WhatsApp text with fallback, and manages focus/Escape', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const { anchorClickSpy, createObjectUrlSpy, revokeObjectUrlSpy } =
      stubVisualCardCanvasAndBlob('blob:story-card-1');
    const writeTextSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValueOnce(new Error('Clipboard denied'))
      .mockResolvedValueOnce(undefined);

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    expect(await screen.findByText('Resumo da sua semana')).toBeInTheDocument();

    // Mantém exatamente 3 abas principais na navegação
    const navButtons = within(
      screen.getByRole('navigation', { name: /Navegação principal/i })
    ).getAllByRole('button');
    expect(navButtons).toHaveLength(3);

    const shareTrigger = screen.getByRole('button', { name: /Compartilhar \/ Exportar/i });
    await user.click(shareTrigger);

    const drawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
    expect(drawer.contains(document.activeElement)).toBe(true);
    const preview = within(drawer).getByRole('region', { name: /Prévia do Card Visual/i });
    expect(preview).toHaveTextContent(/134,2g proteína\/dia gastando R\$\s*124,50/i);
    expect(preview).toHaveTextContent(/Meta:\s*130g\/dia/i);
    expect(preview).toHaveTextContent(/Hipertrofia/i);
    expect(preview).toHaveTextContent(/2\.150 kcal/i);
    expect(preview).toHaveTextContent(/nutricionista/i);

    await user.click(within(drawer).getByRole('button', { name: /Baixar Card Visual \(PNG\)/i }));
    await waitFor(() => {
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:story-card-1');
    });

    // Primeiro clique com clipboard bloqueado exibe textarea selecionável para cópia manual
    await user.click(within(drawer).getByRole('button', { name: /Copiar resumo para WhatsApp/i }));
    const fallbackTextarea = (await within(drawer).findByLabelText(
      /Texto formatado para copiar manualmente/i
    )) as HTMLTextAreaElement;
    expect(fallbackTextarea.value).toContain('[Açougue e Ovos]');
    expect(fallbackTextarea.value).toContain('[Mercearia]');

    // Segundo clique com clipboard liberado mostra feedback "Copiado!"
    await user.click(within(drawer).getByRole('button', { name: /Copiar resumo para WhatsApp/i }));
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledTimes(2);
      expect(within(drawer).getByText(/Copiado!/i)).toBeInTheDocument();
    });

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Compartilhar & Exportar/i })
      ).not.toBeInTheDocument();
      expect(document.activeElement).toBe(shareTrigger);
    });
  });

  it('invites Visitante to sign in and resumes share drawer, saves week in 1 click, generates/copies/revokes link on demand, exports official WhatsApp, and downloads PDF Blob with retry', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 301,
      name: 'Renata Moura',
      email: 'renata@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-03T10:00:00Z',
    };

    const savedPlan = {
      id: 90,
      title: 'Semana Hipertrofia',
      status: 'ACTIVE' as const,
      goal: 'HIPERTROFIA' as const,
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 124.5,
      checkedItemsTotalBrl: 0,
      remainingBudgetBrl: 5.5,
      overBudget: false,
      totalItemsCount: 2,
      checkedItemsCount: 0,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 134.2,
      estimatedDailyCalories: 2150,
      excludedTags: [],
      items: [
        {
          id: 901,
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA' as const,
          marketSection: 'Acougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 21.9,
          totalPriceBrl: 43.8,
          totalProteinGrams: 640,
          totalCalories: 3180,
          checked: false,
        },
        {
          id: 902,
          foodId: 11,
          name: 'Arroz branco tipo 1 cru',
          category: 'CARBOIDRATO' as const,
          marketSection: 'Mercearia',
          quantity: 2,
          unitLabel: 'pacote 1 kg',
          unitPriceBrl: 6.49,
          totalPriceBrl: 12.98,
          totalProteinGrams: 144,
          totalCalories: 7160,
          checked: false,
        },
      ],
      pantryItemsUsed: [],
      notes: [],
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    };

    let shareCreateCalls = 0;
    let shareRevokeCalls = 0;
    let pdfAttempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/auth/login') && method === 'POST') {
        return new Response(
          JSON.stringify({
            tokenType: 'Bearer',
            accessToken: 'jwt-renata',
            refreshToken: 'refresh-renata',
            expiresInSeconds: 900,
            user: authUser,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'POST') {
        return new Response(JSON.stringify(savedPlan), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/90/share') && method === 'POST') {
        shareCreateCalls += 1;
        return new Response(
          JSON.stringify({
            shareToken: 'tok_semana_90',
            headline: 'Minha semana com 134.2g proteina/dia gastando R$ 124.50',
            notes: ['Planejamento educativo.'],
            createdAt: '2026-12-03T10:05:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/plans/90/share') && method === 'DELETE') {
        shareRevokeCalls += 1;
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/v1/plans/90/export/whatsapp') && method === 'GET') {
        return new Response(
          JSON.stringify({
            headline: 'Minha semana com 134.2g proteina/dia gastando R$ 124.50',
            text: '*RendePrato — Semana Hipertrofia*\n[Acougue e Ovos]\n*Roteiro Culinario*',
            notes: ['Planejamento educativo.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/plans/90/export/pdf') && method === 'GET') {
        pdfAttempt += 1;
        if (pdfAttempt === 1) {
          return new Response(
            JSON.stringify({ title: 'Serviço indisponível', status: 503, detail: 'Falha temporária no PDF.' }),
            { status: 503, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:plan-90-pdf');
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    renderApp();

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    expect(await screen.findByText('Resumo da sua semana')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Compartilhar \/ Exportar/i }));
    let drawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });

    // Visitante vê convite para liberar link público e PDF oficial
    await user.click(
      within(drawer).getByRole('button', { name: /Entrar para gerar link público e PDF/i })
    );
    const authDialog = await screen.findByRole('dialog');
    await user.type(within(authDialog).getByLabelText(/E-mail/i), 'renata@rendeprato.com.br');
    await user.type(within(authDialog).getByLabelText(/Senha/i), 'SenhaRenata123');
    await user.click(within(authDialog).getByRole('button', { name: /Entrar na conta/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Renata/i })).toBeInTheDocument();
    });

    // Drawer retoma automaticamente mantendo cesta local ainda não salva
    drawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
    await user.click(
      within(drawer).getByRole('button', { name: /Salvar semana e liberar link\/PDF/i })
    );

    await waitFor(() => {
      expect(within(drawer).getByRole('button', { name: /Gerar link público/i })).toBeInTheDocument();
    });
    expect(shareCreateCalls).toBe(0);

    // Geração explícita sob clique
    await user.click(within(drawer).getByRole('button', { name: /Gerar link público/i }));
    const linkInput = (await within(drawer).findByLabelText(
      /Link público do resumo/i
    )) as HTMLInputElement;
    expect(linkInput.value).toContain('/?share=tok_semana_90');
    expect(shareCreateCalls).toBe(1);

    await user.click(within(drawer).getByRole('button', { name: /Copiar link/i }));
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(expect.stringContaining('/?share=tok_semana_90'));
    });

    // Fechar e reabrir reaproveita o token em sessão sem duplicar POST
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Compartilhar & Exportar/i })
      ).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Compartilhar \/ Exportar/i }));
    drawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
    expect(
      (within(drawer).getByLabelText(/Link público do resumo/i) as HTMLInputElement).value
    ).toContain('/?share=tok_semana_90');
    expect(shareCreateCalls).toBe(1);

    // Revogação com confirmação inline
    await user.click(within(drawer).getByRole('button', { name: /Revogar link público/i }));
    await user.click(within(drawer).getByRole('button', { name: /Confirmar revogação/i }));
    await waitFor(() => {
      expect(shareRevokeCalls).toBe(1);
      expect(within(drawer).queryByLabelText(/Link público do resumo/i)).not.toBeInTheDocument();
    });

    // Exportação oficial do WhatsApp + link wa.me
    await user.click(within(drawer).getByRole('button', { name: /Copiar WhatsApp completo/i }));
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(expect.stringContaining('*Roteiro Culinario*'));
      expect(within(drawer).getByRole('link', { name: /Abrir no WhatsApp/i })).toHaveAttribute(
        'href',
        expect.stringContaining('https://wa.me/?text=')
      );
    });

    // Download PDF falha com 503 recuperável e depois baixa na tentativa seguinte
    await user.click(within(drawer).getByRole('button', { name: /Baixar PDF da semana/i }));
    expect(await within(drawer).findByText(/Falha temporária no PDF\./i)).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: /Tentar conectar novamente/i }));

    await waitFor(() => {
      expect(createObjectUrlSpy).toHaveBeenCalled();
      expect(anchorClickSpy).toHaveBeenCalled();
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:plan-90-pdf');
    });
  });

  it('opens Compartilhar & Exportar from any saved week in HistoryPricesDrawer without overwriting active Market Mode basket', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 302,
      name: 'Bruno Dias',
      email: 'bruno@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-03T10:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-bruno',
        refreshToken: 'refresh-bruno',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    const pastPlanSummary = {
      id: 77,
      title: 'Semana Passada Economia',
      status: 'COMPLETED' as const,
      goal: 'ECONOMIA_SAUDAVEL' as const,
      weeklyBudgetBrl: 90,
      estimatedTotalBrl: 84.5,
      checkedItemsTotalBrl: 84.5,
      remainingBudgetBrl: 5.5,
      overBudget: false,
      totalItemsCount: 1,
      checkedItemsCount: 1,
      createdAt: '2026-11-28T10:00:00Z',
      updatedAt: '2026-11-29T10:00:00Z',
    };

    const pastPlanDetail = {
      ...pastPlanSummary,
      targetDailyProteinGrams: 80,
      estimatedDailyProteinGrams: 92.4,
      estimatedDailyCalories: 1850,
      excludedTags: [],
      items: [
        {
          id: 771,
          foodId: 8,
          name: 'Proteína de soja texturizada',
          category: 'PROTEINA' as const,
          marketSection: 'Mercearia',
          quantity: 3,
          unitLabel: 'pacote 400g',
          unitPriceBrl: 7.9,
          totalPriceBrl: 23.7,
          totalProteinGrams: 600,
          totalCalories: 4032,
          checked: true,
        },
      ],
      pantryItemsUsed: [],
      notes: [],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me') && method === 'GET') {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices') && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        return new Response(JSON.stringify([pastPlanSummary]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/77') && method === 'GET') {
        return new Response(JSON.stringify(pastPlanDetail), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/77/export/pdf') && method === 'GET') {
        return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:plan-77-pdf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    renderApp();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Minha conta: Bruno/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
    await user.click(
      await screen.findByRole('checkbox', { name: /Marcar Peito de frango sem pele no carrinho/i })
    );
    expect(screen.getByText(/No carrinho: 1 de 2 itens/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
    const historyDrawer = await screen.findByRole('dialog', {
      name: /Histórico & Meus Preços/i,
    });
    await user.click(
      await within(historyDrawer).findByRole('button', {
        name: /Compartilhar \/ Exportar \(Semana Passada Economia\)/i,
      })
    );

    const shareDrawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
    const preview = await within(shareDrawer).findByRole('region', {
      name: /Prévia do Card Visual/i,
    });
    expect(preview).toHaveTextContent(/Semana Passada Economia/i);
    expect(preview).toHaveTextContent(/92,4g proteína\/dia/i);

    await user.click(within(shareDrawer).getByRole('button', { name: /Baixar PDF da semana/i }));
    await waitFor(() => {
      expect(createObjectUrlSpy).toHaveBeenCalled();
    });

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Compartilhar & Exportar/i })
      ).not.toBeInTheDocument();
    });

    // A Cesta Semanal e o checklist ativos no Modo Mercado permaneceram intactos
    expect(screen.getByText(/No carrinho: 1 de 2 itens/i)).toBeInTheDocument();
    expect(screen.getByText(/Peito de frango sem pele/i)).toBeInTheDocument();
  });

  it('renders public Resumo Compartilhado on /?share=<token> without auth or PII, including Card Visual PNG, Setor do Mercado list, Despensa, and Cardápio Semanal', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?share=tok_publico_1');

    try {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        expect(headers.get('Authorization')).toBeNull();

        if (url.endsWith('/api/v1/shared/tok_publico_1')) {
          return new Response(
            JSON.stringify({
              title: 'Semana Hipertrofia Economica',
              goal: 'HIPERTROFIA',
              headline: 'Minha semana com 134.2g proteina/dia gastando R$ 118.90',
              estimatedTotalBrl: 118.9,
              estimatedDailyProteinGrams: 134.2,
              estimatedDailyCalories: 2150,
              items: [
                {
                  id: 1,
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
                {
                  id: 2,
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
                  checked: false,
                },
              ],
              pantryItemsUsed: [
                {
                  foodId: 8,
                  name: 'Proteína de soja texturizada',
                  category: 'PROTEINA',
                  availableGrams: 300,
                  totalProteinGrams: 150,
                  totalCalories: 1008,
                },
              ],
              recipe: {
                planId: 90,
                mode: 'BATCH_PREP',
                title: 'Roteiro Prático da Semana',
                summary: 'Preparo rápido em lote para 5 dias.',
                storageTip: 'Conservar refrigerado por até 4 dias.',
                modelName: 'gemini-3.8-flash',
                cached: true,
                sections: [
                  {
                    title: 'Proteínas base',
                    scheduleLabel: 'Domingo',
                    prepMinutes: 35,
                    ingredients: [
                      {
                        foodId: 1,
                        foodName: 'Peito de frango sem pele',
                        portionNote: '2 kg temperados',
                      },
                    ],
                    steps: ['Tempere e asse em lotes.', 'Divida em marmitas individuais.'],
                  },
                ],
                notes: [],
                createdAt: '2026-12-03T10:00:00Z',
                updatedAt: '2026-12-03T10:00:00Z',
              },
              notes: [
                'Planejamento economico e educativo baseado em valores nutricionais de referencia (nao substitui acompanhamento de nutricionista).',
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        throw new Error(`Unexpected call: ${url}`);
      });

      const { createObjectUrlSpy, revokeObjectUrlSpy } =
        stubVisualCardCanvasAndBlob('blob:public-card-png');

      renderApp();

      const preview = await screen.findByRole('region', { name: /Prévia do Card Visual/i });
      expect(preview).toHaveTextContent(/Semana Hipertrofia Economica/i);
      expect(preview).toHaveTextContent(/134\.2g proteina\/dia gastando R\$ 118\.90/i);

      // Visão pública não renderiza navegação de conta nem checkboxes de edição
      expect(screen.queryByRole('button', { name: /Histórico & Preços/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

      const shoppingListRegion = screen.getByRole('region', {
        name: /Lista de compras compartilhada por setor do mercado/i,
      });
      expect(within(shoppingListRegion).getByText('Açougue e Ovos')).toBeInTheDocument();
      expect(within(shoppingListRegion).getByText('Mercearia')).toBeInTheDocument();
      expect(within(shoppingListRegion).getByText(/Peito de frango sem pele/i)).toBeInTheDocument();
      expect(screen.getByText(/Proteína de soja texturizada/i)).toBeInTheDocument();
      expect(screen.getByText(/Roteiro Prático da Semana/i)).toBeInTheDocument();
      expect(screen.getByText(/Conservar refrigerado por até 4 dias\./i)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Baixar Card Visual \(PNG\)/i }));
      await waitFor(() => {
        expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
        expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:public-card-png');
      });
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('handles offline retry and 404 revoked link on /compartilhado/<token> and returns to simulator keeping pre-existing session and basket', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 401,
      name: 'Camila Neves',
      email: 'camila@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-03T10:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-camila',
        refreshToken: 'refresh-camila',
        expiresInSeconds: 900,
        user: authUser,
      })
    );
    saveActiveBasketSession({
      result: MOCK_SIMULATION,
      weeklyBudgetInput: '130',
      goal: 'HIPERTROFIA',
      proteinTargetInput: '130',
      lastSimulatedCustomPrices: {},
      customPricesBrl: {},
      excludedTags: [],
    });

    window.history.replaceState(null, '', '/compartilhado/tok_revogado_2');

    try {
      let sharedAttempt = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/api/v1/shared/tok_revogado_2')) {
          sharedAttempt += 1;
          if (sharedAttempt === 1) {
            throw new TypeError('Failed to fetch');
          }
          return new Response(
            JSON.stringify({
              title: 'Não encontrado',
              status: 404,
              detail: 'Resumo compartilhado nao encontrado.',
            }),
            { status: 404, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        if (url.includes('/api/v1/foods')) {
          return new Response(JSON.stringify(MOCK_FOODS), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/v1/users/me')) {
          return new Response(JSON.stringify(authUser), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/v1/users/me/pantry')) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/v1/users/me/food-prices')) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        throw new Error(`Unexpected call: ${url}`);
      });

      renderApp();

      // Falha de rede inicial oferece retry
      expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
      await user.click(screen.getByRole('button', { name: /Tentar conectar novamente/i }));

      // Tentativa seguinte recebe 404 e mostra estado amigável de link revogado/inválido
      expect(
        await screen.findByText(/Resumo compartilhado indisponível ou revogado/i)
      ).toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: /Montar minha própria cesta no RendePrato/i })
      );

      await waitFor(() => {
        expect(window.location.search).toBe('');
        expect(window.location.pathname).toBe('/');
        expect(screen.getByRole('button', { name: /Minha conta: Camila/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Recalcular cesta da semana/i })).toBeInTheDocument();
      });
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('recovers share and history detail errors with retry, invokes navigator.share on public link, unlinks after Troca Econômica, and renders public view with null recipe or 502 error', async () => {
    const user = userEvent.setup();
    const authUser = {
      id: 405,
      name: 'Diego Martins',
      email: 'diego@rendeprato.com.br',
      role: 'USER' as const,
      defaultWeeklyBudgetBrl: null,
      defaultGoal: null,
      defaultDailyProteinTargetGrams: null,
      defaultExcludedTags: [],
      createdAt: '2026-12-03T10:00:00Z',
    };

    saveAuthSession(
      toAuthSession({
        tokenType: 'Bearer',
        accessToken: 'jwt-diego',
        refreshToken: 'refresh-diego',
        expiresInSeconds: 900,
        user: authUser,
      })
    );

    const savedPlan = {
      id: 95,
      title: 'Semana Diego',
      status: 'ACTIVE' as const,
      goal: 'HIPERTROFIA' as const,
      weeklyBudgetBrl: 130,
      estimatedTotalBrl: 124.5,
      checkedItemsTotalBrl: 0,
      remainingBudgetBrl: 5.5,
      overBudget: false,
      totalItemsCount: 2,
      checkedItemsCount: 0,
      targetDailyProteinGrams: 130,
      estimatedDailyProteinGrams: 134.2,
      estimatedDailyCalories: 2150,
      excludedTags: [],
      items: [
        {
          id: 951,
          foodId: 1,
          name: 'Peito de frango sem pele',
          category: 'PROTEINA' as const,
          marketSection: 'Acougue e Ovos',
          quantity: 2,
          unitLabel: '1 kg',
          unitPriceBrl: 21.9,
          totalPriceBrl: 43.8,
          totalProteinGrams: 640,
          totalCalories: 3180,
          checked: false,
        },
        {
          id: 952,
          foodId: 11,
          name: 'Arroz branco tipo 1 cru',
          category: 'CARBOIDRATO' as const,
          marketSection: 'Mercearia',
          quantity: 2,
          unitLabel: 'pacote 1 kg',
          unitPriceBrl: 6.49,
          totalPriceBrl: 12.98,
          totalProteinGrams: 144,
          totalCalories: 7160,
          checked: false,
        },
      ],
      pantryItemsUsed: [],
      notes: [],
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    };

    const historySummary = {
      id: 88,
      title: 'Semana Antiga Retry',
      status: 'COMPLETED' as const,
      goal: 'ECONOMIA_SAUDAVEL' as const,
      weeklyBudgetBrl: 100,
      estimatedTotalBrl: 89,
      checkedItemsTotalBrl: 89,
      remainingBudgetBrl: 11,
      overBudget: false,
      totalItemsCount: 1,
      checkedItemsCount: 1,
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-11-21T10:00:00Z',
    };

    let shareAttempts = 0;
    let historyDetailAttempts = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/api/v1/foods')) {
        return new Response(JSON.stringify(MOCK_FOODS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me')) {
        return new Response(JSON.stringify(authUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/pantry')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/users/me/food-prices')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/planner/simulate') && method === 'POST') {
        return new Response(JSON.stringify(MOCK_SIMULATION), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'POST') {
        return new Response(JSON.stringify(savedPlan), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans') && method === 'GET') {
        return new Response(JSON.stringify([historySummary]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/plans/95/share') && method === 'POST') {
        shareAttempts += 1;
        if (shareAttempts === 1) {
          return new Response(
            JSON.stringify({ title: 'Indisponível', status: 503, detail: 'Tente gerar depois.' }),
            { status: 503, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        return new Response(
          JSON.stringify({
            shareToken: 'tok_diego_95',
            headline: 'Minha semana com 134.2g proteina/dia gastando R$ 124.50',
            notes: ['Planejamento educativo.'],
            createdAt: '2026-12-03T10:05:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/plans/88') && method === 'GET') {
        historyDetailAttempts += 1;
        if (historyDetailAttempts === 1) {
          return new Response(
            JSON.stringify({ title: 'Erro interno', status: 500, detail: 'Falha ao buscar plano.' }),
            { status: 500, headers: { 'Content-Type': 'application/problem+json' } }
          );
        }
        return new Response(
          JSON.stringify({
            ...historySummary,
            targetDailyProteinGrams: 80,
            estimatedDailyProteinGrams: 95,
            estimatedDailyCalories: 1900,
            excludedTags: [],
            items: [savedPlan.items[1]],
            pantryItemsUsed: [],
            notes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/planner/substitutions') && method === 'POST') {
        return new Response(
          JSON.stringify({
            sourceFoodId: 1,
            options: [
              {
                foodId: 8,
                name: 'Proteína de soja texturizada',
                category: 'PROTEINA',
                marketSection: 'MERCEARIA',
                suggestedQuantity: 2,
                unitLabel: 'pacote 400g',
                unitPriceBrl: 7.9,
                totalPriceBrl: 15.8,
                totalProteinGrams: 400,
                totalCalories: 2688,
                savingsBrl: 28,
                savingsPct: 64,
                proteinDeltaGrams: -240,
                caloriesDelta: -492,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/shared/tok_null_recipe')) {
        return new Response(
          JSON.stringify({
            title: 'Sem Cardápio',
            goal: 'ECONOMIA_SAUDAVEL',
            headline: 'Minha semana com 95g proteina/dia gastando R$ 89.00',
            estimatedTotalBrl: 89,
            estimatedDailyProteinGrams: 95,
            estimatedDailyCalories: 1900,
            items: [savedPlan.items[1]],
            pantryItemsUsed: [],
            recipe: null,
            notes: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/shared/tok_bad_502')) {
        return new Response(JSON.stringify({ broken: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected call: ${method} ${url}`);
    });

    const nativeShareSpy = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: nativeShareSpy,
    });

    try {
      const firstMount = renderApp();
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Minha conta: Diego/i })).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /Montar cesta da semana/i }));
      await user.click(await screen.findByRole('button', { name: /Salvar semana na conta/i }));
      await waitFor(() => {
        expect(screen.getByText(/Salva no histórico \(Ativa\)/i)).toBeInTheDocument();
      });

      // Share link 503 -> Tentar conectar novamente -> Compartilhar link via Web Share API
      await user.click(screen.getByRole('button', { name: /Compartilhar \/ Exportar/i }));
      let shareDrawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
      await user.click(within(shareDrawer).getByRole('button', { name: /Gerar link público/i }));
      expect(await within(shareDrawer).findByText(/Tente gerar depois\./i)).toBeInTheDocument();
      await user.click(within(shareDrawer).getByRole('button', { name: /Tentar conectar novamente/i }));
      await waitFor(() => {
        expect(within(shareDrawer).getByLabelText(/Link público do resumo/i)).toBeInTheDocument();
      });
      await user.click(within(shareDrawer).getByRole('button', { name: /Compartilhar link/i }));
      await waitFor(() => {
        expect(nativeShareSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            url: expect.stringContaining('/?share=tok_diego_95'),
          })
        );
      });
      await user.keyboard('{Escape}');

      // Troca Econômica desvincula o Plano Semanal e volta a exigir salvamento para link/PDF
      await user.click(screen.getAllByRole('button', { name: /Trocar por opção mais barata/i })[0]);
      await user.click(await screen.findByRole('button', { name: /Trocar por esta/i }));
      await user.click(screen.getByRole('button', { name: /Compartilhar \/ Exportar/i }));
      shareDrawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
      expect(
        within(shareDrawer).getByRole('button', { name: /Salvar semana e liberar link\/PDF/i })
      ).toBeInTheDocument();
      await user.keyboard('{Escape}');

      // Histórico: GET /plans/88 falha com 500 e recupera com retry
      await user.click(screen.getByRole('button', { name: /Histórico & Preços/i }));
      const historyDrawer = await screen.findByRole('dialog', {
        name: /Histórico & Meus Preços/i,
      });
      await user.click(
        await within(historyDrawer).findByRole('button', {
          name: /Compartilhar \/ Exportar \(Semana Antiga Retry\)/i,
        })
      );
      shareDrawer = await screen.findByRole('dialog', { name: /Compartilhar & Exportar/i });
      expect(await within(shareDrawer).findByText(/Falha ao buscar plano\./i)).toBeInTheDocument();
      await user.click(
        within(shareDrawer).getByRole('button', { name: /Tentar conectar novamente/i })
      );
      expect(
        await within(shareDrawer).findByRole('region', { name: /Prévia do Card Visual/i })
      ).toHaveTextContent(/Semana Antiga Retry/i);

      firstMount.unmount();

      // Resumo público com recipe: null omite Cardápio Semanal
      window.history.replaceState(null, '', '/?share=tok_null_recipe');
      const nullRecipeMount = renderApp();
      expect(
        await screen.findByRole('region', {
          name: /Lista de compras compartilhada por setor do mercado/i,
        })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('region', { name: /Cardápio Semanal compartilhado/i })
      ).not.toBeInTheDocument();
      nullRecipeMount.unmount();

      // Resumo público com payload inválido 200 mostra erro 502 recuperável
      window.history.replaceState(null, '', '/?share=tok_bad_502');
      renderApp();
      expect(await screen.findByRole('alert')).toHaveTextContent(/502/);
    } finally {
      window.history.replaceState(null, '', '/');
      delete (navigator as unknown as Record<string, unknown>).share;
    }
  });
});
