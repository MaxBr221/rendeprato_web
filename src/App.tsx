import { useCallback, useEffect, useState } from 'react';
import { BookOpen, ShoppingCart, Sparkles, UtensilsCrossed } from 'lucide-react';
import { ApiErrorAlert } from './components/ApiFeedback';
import { BasketSummary } from './components/BasketSummary';
import { CatalogSection } from './components/CatalogSection';
import { MarketModeList } from './components/MarketModeList';
import { SimulatorForm } from './components/SimulatorForm';
import { useSimulatePlanMutation } from './lib/api-hooks';
import { GOAL_METADATA, parseBrlInput } from './lib/format';
import { loadCheckedFoodIds, saveCheckedFoodIds } from './lib/storage';
import type { GoalType, PlanSimulationRequest } from './types/api';

type ActiveTab = 'simulator' | 'catalog';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulator');

  // Estado do formulário do simulador
  const [weeklyBudgetInput, setWeeklyBudgetInput] = useState('130,00');
  const [goal, setGoal] = useState<GoalType>('HIPERTROFIA');
  const [proteinTargetInput, setProteinTargetInput] = useState('');
  const [excludedTags, setExcludedTags] = useState<string[]>([]);

  // Preços de prateleira customizados (foodId -> preço em R$)
  const [customPricesBrl, setCustomPricesBrl] = useState<Record<number, number>>({});
  const [lastSimulatedCustomPrices, setLastSimulatedCustomPrices] = useState<
    Record<number, number>
  >({});

  // Checklist persistido localmente no Modo Mercado
  const [checkedFoodIds, setCheckedFoodIds] = useState<number[]>(() =>
    loadCheckedFoodIds()
  );

  useEffect(() => {
    saveCheckedFoodIds(checkedFoodIds);
  }, [checkedFoodIds]);

  const simulateMutation = useSimulatePlanMutation();

  const handleToggleTag = useCallback((tag: string) => {
    setExcludedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }, []);

  const handleSetCustomPrice = useCallback((foodId: number, price: number) => {
    setCustomPricesBrl((prev) => ({
      ...prev,
      [foodId]: price,
    }));
  }, []);

  const handleRemoveCustomPrice = useCallback((foodId: number) => {
    setCustomPricesBrl((prev) => {
      const next = { ...prev };
      delete next[foodId];
      return next;
    });
  }, []);

  const handleClearCustomPrices = useCallback(() => {
    setCustomPricesBrl({});
  }, []);

  const handleToggleChecked = useCallback((foodId: number) => {
    setCheckedFoodIds((prev) =>
      prev.includes(foodId) ? prev.filter((id) => id !== foodId) : [...prev, foodId]
    );
  }, []);

  const handleClearChecked = useCallback(() => {
    setCheckedFoodIds([]);
  }, []);

  function runSimulation(request: PlanSimulationRequest) {
    const snapshotCustomPrices = request.customPricesBrl
      ? { ...request.customPricesBrl }
      : {};

    simulateMutation.mutate(request, {
      onSuccess: () => {
        setLastSimulatedCustomPrices(snapshotCustomPrices);
      },
    });
  }

  function handleRecalculateFromMarket() {
    const parsedBudget = parseBrlInput(weeklyBudgetInput);
    if (parsedBudget === null || parsedBudget < 30 || parsedBudget > 5000) {
      return;
    }

    const trimmedProtein = proteinTargetInput.trim();
    const parsedProtein = trimmedProtein.length > 0 ? Number(trimmedProtein) : undefined;
    const customCount = Object.keys(customPricesBrl).length;

    runSimulation({
      weeklyBudgetBrl: parsedBudget,
      goal,
      ...(parsedProtein !== undefined && Number.isInteger(parsedProtein)
        ? { dailyProteinTargetGrams: parsedProtein }
        : {}),
      ...(excludedTags.length > 0 ? { excludedTags } : {}),
      ...(customCount > 0 ? { customPricesBrl } : {}),
    });
  }

  const customPricesCount = Object.keys(customPricesBrl).length;

  return (
    <div className="min-h-screen bg-stone-50 pb-20 sm:pb-12">
      {/* Header fixo mobile-first */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-xs">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-stone-900">
                  RendePrato
                </span>
                <span className="hidden rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-900 uppercase sm:inline-block">
                  O Anti-Contador de Calorias
                </span>
              </div>
              <p className="text-[11px] text-stone-500 sm:text-xs">
                Dinheiro e proteína que rendem antes do supermercado
              </p>
            </div>
          </div>

          {/* Navegação desktop */}
          <nav className="hidden items-center gap-1 rounded-2xl bg-stone-100 p-1 sm:flex" aria-label="Navegação principal">
            <button
              type="button"
              onClick={() => setActiveTab('simulator')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'simulator'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              Simulador & Mercado
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'catalog'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Catálogo & Proteína/R$
              {customPricesCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {customPricesCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-5 sm:px-6 sm:pt-7">
        {activeTab === 'simulator' ? (
          <>
            <SimulatorForm
              weeklyBudgetInput={weeklyBudgetInput}
              onWeeklyBudgetInputChange={setWeeklyBudgetInput}
              goal={goal}
              onGoalChange={setGoal}
              proteinTargetInput={proteinTargetInput}
              onProteinTargetInputChange={setProteinTargetInput}
              excludedTags={excludedTags}
              onToggleTag={handleToggleTag}
              onClearTags={() => setExcludedTags([])}
              customPricesBrl={customPricesBrl}
              onClearCustomPrices={handleClearCustomPrices}
              onSubmit={runSimulation}
              isLoading={simulateMutation.isPending}
              hasResult={Boolean(simulateMutation.data)}
            />

            {simulateMutation.isError && (
              <ApiErrorAlert
                error={simulateMutation.error}
                onRetry={handleRecalculateFromMarket}
                contextLabel="simular sua cesta semanal"
              />
            )}

            {simulateMutation.isPending && !simulateMutation.data && (
              <div
                aria-busy="true"
                className="rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-xs"
              >
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-emerald-200 border-t-emerald-700" />
                <p className="mt-3 text-sm font-semibold text-stone-800">
                  Calculando a melhor combinação de proteína e orçamento...
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Agrupando sua lista pelos setores do supermercado.
                </p>
              </div>
            )}

            {!simulateMutation.data && !simulateMutation.isPending && !simulateMutation.isError && (
              <section className="rounded-3xl border border-dashed border-stone-300 bg-white/70 p-6 text-center sm:p-8">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <Sparkles className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-base font-bold text-stone-900">
                  Pronto para montar sua lista inteligente
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-stone-600 sm:text-sm">
                  Defina seu orçamento semanal e toque em{' '}
                  <strong>Montar cesta da semana</strong>. O motor busca o maior retorno em{' '}
                  <strong>gramas de proteína por Real</strong> para{' '}
                  <strong>{GOAL_METADATA[goal].label}</strong> e organiza tudo por corredor do
                  mercado.
                </p>
              </section>
            )}

            {simulateMutation.data && (
              <div className="space-y-6">
                <BasketSummary result={simulateMutation.data} />
                <MarketModeList
                  items={simulateMutation.data.shoppingList}
                  checkedFoodIds={checkedFoodIds}
                  onToggleChecked={handleToggleChecked}
                  onClearChecked={handleClearChecked}
                  customPricesBrl={customPricesBrl}
                  lastSimulatedCustomPrices={lastSimulatedCustomPrices}
                  onSetCustomPrice={handleSetCustomPrice}
                  onRemoveCustomPrice={handleRemoveCustomPrice}
                  onRecalculate={handleRecalculateFromMarket}
                  isRecalculating={simulateMutation.isPending}
                />
              </div>
            )}
          </>
        ) : (
          <CatalogSection
            customPricesBrl={customPricesBrl}
            onSetCustomPrice={handleSetCustomPrice}
            onRemoveCustomPrice={handleRemoveCustomPrice}
            onGoToSimulator={() => {
              setActiveTab('simulator');
              handleRecalculateFromMarket();
            }}
          />
        )}
      </main>

      {/* Barra inferior mobile */}
      <nav
        aria-label="Navegação móvel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-3 py-2 backdrop-blur-md sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === 'simulator'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-stone-100 text-stone-700'
            }`}
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            Simulador & Mercado
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === 'catalog'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-stone-100 text-stone-700'
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Catálogo & Prot/R$
            {customPricesCount > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {customPricesCount}
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
