import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Calculator,
  Check,
  Download,
  ShoppingBasket,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { ApiErrorAlert } from './components/ApiFeedback';
import { BasketSummary } from './components/BasketSummary';
import { CatalogSection } from './components/CatalogSection';
import { InstallAppBanner } from './components/InstallAppBanner';
import { MarketModeList } from './components/MarketModeList';
import { SimulatorForm } from './components/SimulatorForm';
import { GOAL_METADATA } from './lib/format';
import { useBasketSession } from './lib/useBasketSession';
import { usePwaInstall } from './lib/usePwaInstall';

type ActiveTab = 'simulator' | 'market' | 'catalog';

interface NavTabItem {
  id: ActiveTab;
  desktopLabel: string;
  mobileLabel: string;
  icon: ReactNode;
  badge?: ReactNode;
}

export function App() {
  const session = useBasketSession();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    session.hasInitialSession ? 'market' : 'simulator'
  );
  const { installMode, triggerInstall, dismissInstallPrompt } = usePwaInstall();

  const customPricesCount = Object.keys(session.customPricesBrl).length;
  const remainingMarketItemsCount = session.activeBasket
    ? session.activeBasket.shoppingList.filter(
        (item) => !session.checkedFoodIds.includes(item.foodId)
      ).length
    : 0;

  const navTabs: NavTabItem[] = [
    {
      id: 'simulator',
      desktopLabel: 'Simular Cesta',
      mobileLabel: 'Simular',
      icon: <Calculator className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />,
    },
    {
      id: 'market',
      desktopLabel: 'Modo Mercado',
      mobileLabel: 'Mercado',
      icon: <ShoppingCart className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />,
      badge: session.activeBasket ? (
        <span
          className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
            remainingMarketItemsCount === 0
              ? 'bg-emerald-600 text-white'
              : activeTab === 'market'
                ? 'bg-white text-emerald-900 sm:bg-stone-900 sm:text-white'
                : 'bg-emerald-700 text-white sm:bg-stone-900'
          }`}
        >
          {remainingMarketItemsCount === 0 ? (
            <Check className="h-3 w-3" aria-label="Compra concluída" />
          ) : (
            remainingMarketItemsCount
          )}
        </span>
      ) : undefined,
    },
    {
      id: 'catalog',
      desktopLabel: 'Catálogo & Proteína/R$',
      mobileLabel: 'Catálogo',
      icon: <BookOpen className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />,
      badge:
        customPricesCount > 0 ? (
          <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
            {customPricesCount}
          </span>
        ) : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-stone-50 pb-24 sm:pb-12">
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
                <span className="hidden rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-900 uppercase lg:inline-block">
                  O Anti-Contador de Calorias
                </span>
              </div>
              <p className="text-[11px] text-stone-500 sm:text-xs">
                Dinheiro e proteína que rendem antes do supermercado
              </p>
            </div>
          </div>

          {/* Navegação desktop + atalho sutil de instalação (fora da aba Mercado) */}
          <div className="flex items-center gap-2">
            {installMode && activeTab !== 'market' && (
              <button
                type="button"
                onClick={() => {
                  if (installMode === 'native') {
                    void triggerInstall();
                  } else {
                    setActiveTab('simulator');
                  }
                }}
                aria-label="Atalho para instalar aplicativo"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Instalar</span>
              </button>
            )}

            <nav
              className="hidden items-center gap-1 rounded-2xl bg-stone-100 p-1 sm:flex"
              aria-label="Navegação principal"
            >
              {navTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      isActive
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.icon}
                    {tab.desktopLabel}
                    {tab.badge}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-5 sm:px-6 sm:pt-7">
        {activeTab === 'simulator' && (
          <>
            {installMode && (
              <InstallAppBanner
                mode={installMode}
                onInstall={() => {
                  void triggerInstall();
                }}
                onDismiss={dismissInstallPrompt}
              />
            )}

            <SimulatorForm
              weeklyBudgetInput={session.weeklyBudgetInput}
              onWeeklyBudgetInputChange={session.setWeeklyBudgetInput}
              goal={session.goal}
              onGoalChange={session.setGoal}
              proteinTargetInput={session.proteinTargetInput}
              onProteinTargetInputChange={session.setProteinTargetInput}
              excludedTags={session.excludedTags}
              onToggleTag={session.toggleTag}
              onClearTags={session.clearTags}
              customPricesBrl={session.customPricesBrl}
              onClearCustomPrices={session.clearCustomPrices}
              defaultProfile={session.defaultProfile}
              onSaveDefaultProfile={session.saveCurrentAsDefaultProfile}
              onRestoreDefaultProfile={session.restoreDefaultProfile}
              onClearDefaultProfile={session.clearDefaultProfile}
              onSubmit={(request) =>
                session.runSimulation(request, {
                  mode: 'new',
                  onSuccess: () => setActiveTab('market'),
                })
              }
              isLoading={session.isSimulating}
              hasResult={Boolean(session.activeBasket)}
            />

            {session.simulationError && (
              <ApiErrorAlert
                error={session.simulationError}
                onRetry={() =>
                  session.simulateFromCurrentParams({
                    mode: 'new',
                    onSuccess: () => setActiveTab('market'),
                  })
                }
                contextLabel="simular sua cesta semanal"
              />
            )}

            {session.isSimulating && !session.activeBasket && (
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

            {!session.activeBasket && !session.isSimulating && !session.simulationError && (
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
                  <strong>{GOAL_METADATA[session.goal].label}</strong> e organiza tudo por corredor
                  do mercado.
                </p>
              </section>
            )}
          </>
        )}

        {activeTab === 'market' && (
          <>
            {session.simulationError && (
              <ApiErrorAlert
                error={session.simulationError}
                onRetry={() =>
                  session.simulateFromCurrentParams({
                    mode: 'recalculate',
                    onSuccess: () => setActiveTab('market'),
                  })
                }
                contextLabel="recalcular sua cesta semanal"
              />
            )}

            {session.activeBasket ? (
              <div className="space-y-6">
                <BasketSummary
                  result={session.activeBasket}
                  onStartNewSimulation={() => setActiveTab('simulator')}
                />
                <MarketModeList
                  items={session.activeBasket.shoppingList}
                  checkedFoodIds={session.checkedFoodIds}
                  onToggleChecked={session.toggleChecked}
                  onClearChecked={session.clearChecked}
                  customPricesBrl={session.customPricesBrl}
                  lastSimulatedCustomPrices={session.lastSimulatedCustomPrices}
                  onSetCustomPrice={session.setCustomPrice}
                  onRemoveCustomPrice={session.removeCustomPrice}
                  onRecalculate={() =>
                    session.simulateFromCurrentParams({
                      mode: 'recalculate',
                      onSuccess: () => setActiveTab('market'),
                    })
                  }
                  isRecalculating={session.isSimulating}
                />
              </div>
            ) : (
              <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-6 text-center shadow-xs sm:p-8">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <ShoppingBasket className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-base font-bold text-stone-900 sm:text-lg">
                  Sua Cesta Semanal ainda está vazia
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-stone-600 sm:text-sm">
                  Monte primeiro sua Cesta Semanal na aba Simular para ver os itens agrupados
                  por Setor do Mercado e marcar tudo com uma mão no corredor.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('simulator')}
                  className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800"
                >
                  <Calculator className="h-4 w-4" aria-hidden="true" />
                  Montar minha cesta semanal
                </button>
              </section>
            )}
          </>
        )}

        {activeTab === 'catalog' && (
          <CatalogSection
            excludedTags={session.excludedTags}
            customPricesBrl={session.customPricesBrl}
            onSetCustomPrice={session.setCustomPrice}
            onRemoveCustomPrice={session.removeCustomPrice}
            onGoToSimulator={() => {
              const started = session.simulateFromCurrentParams({
                mode: session.activeBasket ? 'recalculate' : 'new',
                onSuccess: () => setActiveTab('market'),
              });
              setActiveTab(started && session.activeBasket ? 'market' : 'simulator');
            }}
          />
        )}
      </main>

      {/* Barra inferior mobile ergonômica (uma mão + safe-area) */}
      <nav
        aria-label="Navegação móvel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-2.5 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1.5">
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-bold transition ${
                  isActive
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700'
                }`}
              >
                {tab.icon}
                <span>{tab.mobileLabel}</span>
                {tab.badge}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
