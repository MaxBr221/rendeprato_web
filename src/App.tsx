import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  Download,
  History,
  LogIn,
  ShoppingBasket,
  ShoppingCart,
  Sparkles,
  User,
  UserCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { ApiErrorAlert } from './components/ApiFeedback';
import { AuthModal } from './components/AuthModal';
import { BasketSummary } from './components/BasketSummary';
import { CatalogSection } from './components/CatalogSection';
import { FlyerScannerDrawer } from './components/FlyerScannerDrawer';
import {
  HistoryPricesDrawer,
  type HistoryPricesDrawerTab,
} from './components/HistoryPricesDrawer';
import { InstallAppBanner } from './components/InstallAppBanner';
import { MarketModeList } from './components/MarketModeList';
import { MealPlanView } from './components/MealPlanView';
import { PantryDrawer } from './components/PantryDrawer';
import {
  ShareExportDrawer,
  type ShareExportTarget,
} from './components/ShareExportDrawer';
import { SharedPlanView } from './components/SharedPlanView';
import { SimulatorForm } from './components/SimulatorForm';
import { isApiError, rendePratoApi } from './lib/api-client';
import { useWeeklyMealPlanQuery } from './lib/api-hooks';
import { updateAuthSessionUser } from './lib/auth-session';
import { GOAL_METADATA } from './lib/format';
import { computeMealPlanSignature } from './lib/meal-plan';
import { mergePantryUpsert, removePantryById } from './lib/pantry';
import {
  clearShareLocation,
  parseShareTokenFromLocation,
} from './lib/share-export';
import type { PantryItemEntry } from './lib/storage';
import { useAuthSession } from './lib/useAuthSession';
import { useBasketSession } from './lib/useBasketSession';
import { useFoodPricesSync } from './lib/useFoodPricesSync';
import { usePantrySync } from './lib/usePantrySync';
import { useWeeklyPlans } from './lib/useWeeklyPlans';
import { usePwaInstall } from './lib/usePwaInstall';
import {
  profileFromUserResponse,
  toUpdateUserProfileRequest,
} from './lib/user-preferences';
import type {
  PlanSimulationRequest,
  WeeklyMealPlanRequest,
} from './types/api';

type ActiveTab = 'simulator' | 'market' | 'catalog';
type MarketViewMode = 'shopping' | 'meal-plan';

interface NavTabItem {
  id: ActiveTab;
  desktopLabel: string;
  mobileLabel: string;
  icon: ReactNode;
  badge?: ReactNode;
}

export function App() {
  const auth = useAuthSession();
  const session = useBasketSession();
  const [activeShareToken, setActiveShareToken] = useState<string | null>(() =>
    parseShareTokenFromLocation()
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    session.hasInitialSession ? 'market' : 'simulator'
  );
  const [marketViewMode, setMarketViewMode] = useState<MarketViewMode>('shopping');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [authContextMessage, setAuthContextMessage] = useState<string | null>(null);
  const [pantryDrawerOpen, setPantryDrawerOpen] = useState(false);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [historyDrawerTab, setHistoryDrawerTab] =
    useState<HistoryPricesDrawerTab>('history');
  const [drawerFormWarning, setDrawerFormWarning] = useState<string | null>(null);
  const [readyAccountSyncUserId, setReadyAccountSyncUserId] = useState<number | null>(null);
  const lastAuthenticatedUserIdRef = useRef<number | null>(null);
  const closeHistoryDrawer = useCallback(() => {
    setHistoryDrawerOpen(false);
  }, []);
  const [flyerDrawerOpen, setFlyerDrawerOpen] = useState(false);
  const [resumeFlyerAfterAuth, setResumeFlyerAfterAuth] = useState(false);
  const [flyerDrawerWarning, setFlyerDrawerWarning] = useState<string | null>(null);
  const [flyerSimulationActive, setFlyerSimulationActive] = useState(false);
  const [shareDrawerOpen, setShareDrawerOpen] = useState(false);
  const [shareHistoryPlanId, setShareHistoryPlanId] = useState<number | null>(null);
  const [resumeShareAfterAuth, setResumeShareAfterAuth] = useState(false);
  const closeShareDrawer = useCallback(() => {
    setShareDrawerOpen(false);
    setShareHistoryPlanId(null);
  }, []);
  const closeFlyerDrawer = useCallback(() => {
    setFlyerDrawerWarning(null);
    setFlyerSimulationActive(false);
    setFlyerDrawerOpen(false);
  }, []);

  const [visitorBypassedGate, setVisitorBypassedGate] = useState(false);
  const [pendingVisitorRequest, setPendingVisitorRequest] =
    useState<PlanSimulationRequest | null>(null);

  const { installMode, triggerInstall, dismissInstallPrompt } = usePwaInstall();

  const pantrySync = usePantrySync({
    userId: readyAccountSyncUserId,
    pantryItems: session.pantryItems,
    replacePantryItems: session.replacePantryItems,
  });

  const foodPricesSync = useFoodPricesSync({
    userId: readyAccountSyncUserId,
    customPricesBrl: session.customPricesBrl,
    replaceCustomPrices: session.replaceCustomPrices,
  });

  const weeklyPlans = useWeeklyPlans({
    isAuthenticated: auth.isAuthenticated,
    activeBasket: session.activeBasket,
    activePlan: session.activePlan,
    excludedTags: session.excludedTags,
    customPricesBrl: session.customPricesBrl,
    checkedFoodIds: session.checkedFoodIds,
    linkActivePlan: session.linkActivePlan,
    loadSavedPlanIntoSession: session.loadSavedPlanIntoSession,
    replaceCheckedFoodIds: session.replaceCheckedFoodIds,
    clearCheckedLocal: session.clearChecked,
    onOpenedInMarket: () => {
      setHistoryDrawerOpen(false);
      setMarketViewMode('shopping');
      setActiveTab('market');
    },
  });

  function openHistoryDrawer(tab: HistoryPricesDrawerTab = 'history') {
    setHistoryDrawerTab(tab);
    setHistoryDrawerOpen(true);
    if (tab === 'history' && auth.isAuthenticated) {
      void weeklyPlans.loadHistory();
    }
  }

  const syncedUserIdRef = useRef<number | null>(null);
  const defaultProfileRef = useRef(session.defaultProfile);
  defaultProfileRef.current = session.defaultProfile;
  const applySyncedDefaultProfileRef = useRef(session.applySyncedDefaultProfile);
  applySyncedDefaultProfileRef.current = session.applySyncedDefaultProfile;
  const resetAccountSessionState = useCallback(() => {
    session.clearPantryItems();
    session.clearCustomPrices();
    session.clearFlyerOffers();
    session.linkActivePlan(null);
    weeklyPlans.resetHistoryState();
    setShareDrawerOpen(false);
    setShareHistoryPlanId(null);
    setResumeShareAfterAuth(false);
  }, [
    session.clearPantryItems,
    session.clearCustomPrices,
    session.clearFlyerOffers,
    session.linkActivePlan,
    weeklyPlans.resetHistoryState,
  ]);
  const resetAccountSessionRef = useRef(resetAccountSessionState);
  resetAccountSessionRef.current = resetAccountSessionState;

  useEffect(() => {
    if (activeShareToken !== null) {
      return;
    }
    const userId = auth.user?.id ?? null;
    if (userId === null) {
      syncedUserIdRef.current = null;
      setReadyAccountSyncUserId(null);
      return;
    }
    if (syncedUserIdRef.current === userId) {
      return;
    }
    syncedUserIdRef.current = userId;

    // Se a sessão anterior expirou sem logout explícito e outro usuário entrou, limpa resíduos locais antes de hidratar.
    if (
      lastAuthenticatedUserIdRef.current !== null &&
      lastAuthenticatedUserIdRef.current !== userId
    ) {
      resetAccountSessionRef.current();
    }
    lastAuthenticatedUserIdRef.current = userId;

    let cancelled = false;
    void (async () => {
      let authRejected = false;
      try {
        const remoteUser = await rendePratoApi.getMe();
        if (cancelled) {
          return;
        }
        updateAuthSessionUser(remoteUser);
        const remoteDefault = profileFromUserResponse(remoteUser);
        if (remoteDefault) {
          applySyncedDefaultProfileRef.current(remoteDefault);
        } else if (defaultProfileRef.current) {
          const updated = await rendePratoApi.updateMe(
            toUpdateUserProfileRequest(remoteUser.name, defaultProfileRef.current)
          );
          if (!cancelled) {
            updateAuthSessionUser(updated);
          }
        }
      } catch (error) {
        if (isApiError(error) && error.kind === 'auth') {
          authRejected = true;
        }
      }

      if (!cancelled && !authRejected) {
        setReadyAccountSyncUserId(userId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeShareToken, auth.user?.id]);

  function handleUpsertPantryItem(entry: PantryItemEntry) {
    const nextSnapshot = mergePantryUpsert(session.pantryItems, entry);
    session.upsertPantryItem(entry);
    pantrySync.syncUpsert(entry, nextSnapshot);
  }

  function handleRemovePantryItem(foodId: number) {
    const nextSnapshot = removePantryById(session.pantryItems, foodId);
    session.removePantryItem(foodId);
    pantrySync.syncRemove(foodId, nextSnapshot);
  }

  function handleClearPantryItems() {
    session.clearPantryItems();
    pantrySync.syncReset();
  }

  function handleSetCustomPrice(foodId: number, priceBrl: number) {
    const nextSnapshot = { ...session.customPricesBrl, [foodId]: priceBrl };
    session.setCustomPrice(foodId, priceBrl);
    foodPricesSync.syncUpsert(foodId, priceBrl, nextSnapshot);
  }

  function handleRemoveCustomPrice(foodId: number) {
    const nextSnapshot = { ...session.customPricesBrl };
    delete nextSnapshot[foodId];
    session.removeCustomPrice(foodId);
    foodPricesSync.syncRemove(foodId, nextSnapshot);
  }

  function handleSyncCustomPricesNow() {
    return foodPricesSync.syncNow(session.customPricesBrl);
  }

  function handleClearAllCustomPrices() {
    session.clearCustomPrices();
    foodPricesSync.syncReset();
  }

  function openAuthDialog(options?: {
    tab?: 'login' | 'register';
    reason?: string | null;
  }) {
    auth.clearAuthError();
    setAuthModalTab(options?.tab ?? 'login');
    setAuthContextMessage(options?.reason ?? null);
    setAuthModalOpen(true);
  }

  function openSavePricesAuthDialog() {
    openAuthDialog({
      tab: 'register',
      reason:
        'Entre ou crie sua conta gratuita para salvar seus Preços de Prateleira do bairro.',
    });
  }

  function openMarketShoppingView() {
    setMarketViewMode('shopping');
    setActiveTab('market');
  }

  function handleSimulatorSubmit(request: PlanSimulationRequest) {
    if (!auth.isAuthenticated && session.hasVisitorSimulated && !visitorBypassedGate) {
      setPendingVisitorRequest(request);
      return;
    }
    setPendingVisitorRequest(null);
    session.runSimulation(request, {
      mode: 'new',
      onSuccess: openMarketShoppingView,
    });
  }

  function handleContinueAsVisitor() {
    setVisitorBypassedGate(true);
    if (!pendingVisitorRequest) {
      return;
    }
    const requestToRun = pendingVisitorRequest;
    setPendingVisitorRequest(null);
    session.runSimulation(requestToRun, {
      mode: 'new',
      onSuccess: openMarketShoppingView,
    });
  }

  async function handleSaveDefaultProfile(): Promise<boolean> {
    const saved = session.saveCurrentAsDefaultProfile();
    if (!saved) {
      return false;
    }
    if (!auth.user) {
      return true;
    }
    try {
      await auth.updateProfile(toUpdateUserProfileRequest(auth.user.name, saved));
      return true;
    } catch {
      auth.clearAuthError();
      return false;
    }
  }

  async function handleAuthCompleted() {
    setAuthModalOpen(false);
    setAuthContextMessage(null);
    if (resumeFlyerAfterAuth) {
      setResumeFlyerAfterAuth(false);
      setFlyerDrawerOpen(true);
    }
    if (resumeShareAfterAuth) {
      setResumeShareAfterAuth(false);
      if (shareHistoryPlanId !== null || session.activeBasket !== null) {
        setShareDrawerOpen(true);
      }
      return;
    }
    if (pendingVisitorRequest) {
      const requestToRun = pendingVisitorRequest;
      setPendingVisitorRequest(null);
      session.runSimulation(requestToRun, {
        mode: 'new',
        onSuccess: openMarketShoppingView,
      });
    }
  }

  const mealPlanRequest: WeeklyMealPlanRequest | null = session.activeBasket
    ? {
      goal: session.activeBasket.goal,
      weeklyBudgetBrl: session.activeBasket.weeklyBudgetBrl,
      targetDailyProteinGrams: session.activeBasket.targetDailyProteinGrams,
      excludedTags: session.excludedTags,
      shoppingList: session.activeBasket.shoppingList,
      pantryItemsUsed: session.activeBasket.pantryItemsUsed ?? [],
    }
    : null;
  const mealPlanSignature = mealPlanRequest
    ? computeMealPlanSignature(mealPlanRequest)
    : '';
  const cachedMatchingMealPlan =
    mealPlanSignature.length > 0 &&
    session.cachedMealPlan?.signature === mealPlanSignature
      ? session.cachedMealPlan.plan
      : null;
  const mealPlanQuery = useWeeklyMealPlanQuery(
    mealPlanRequest,
    mealPlanSignature,
    activeTab === 'market' &&
      marketViewMode === 'meal-plan' &&
      cachedMatchingMealPlan === null
  );

  useEffect(() => {
    if (
      mealPlanQuery.data &&
      mealPlanSignature.length > 0 &&
      session.cachedMealPlan?.signature !== mealPlanSignature
    ) {
      session.updateCachedMealPlan(mealPlanSignature, mealPlanQuery.data);
    }
  }, [
    mealPlanQuery.data,
    mealPlanSignature,
    session.cachedMealPlan?.signature,
    session.updateCachedMealPlan,
  ]);

  const firstName = auth.user?.name.trim().split(/\s+/)[0] || '';
  const customPricesCount = Object.keys(session.customPricesBrl).length;
  const remainingMarketItemsCount = session.activeBasket
    ? session.activeBasket.shoppingList.filter(
      (item) => !session.checkedFoodIds.includes(item.foodId)
    ).length
    : 0;

  if (activeShareToken !== null) {
    return (
      <SharedPlanView
        shareToken={activeShareToken}
        onExitToSimulator={() => {
          clearShareLocation();
          setActiveShareToken(null);
          setActiveTab('simulator');
        }}
      />
    );
  }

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
          className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${remainingMarketItemsCount === 0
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

          {/* Navegação desktop + atalho de conta e instalação */}
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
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
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${isActive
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

            <button
              type="button"
              onClick={() => openHistoryDrawer('history')}
              aria-label="Histórico & Preços"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-800 transition hover:bg-stone-50"
            >
              <History className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span className="sm:hidden">Histórico</span>
              <span className="hidden sm:inline">Histórico &amp; Preços</span>
            </button>

            {auth.user ? (
              <button
                type="button"
                aria-label={`Minha conta: ${firstName}`}
                onClick={() => openAuthDialog()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold text-stone-800 transition hover:bg-stone-100"
              >
                <User className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>{firstName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthDialog({ tab: 'login' })}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-800 transition hover:bg-stone-50"
              >
                <LogIn className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Entrar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-5 sm:px-6 sm:pt-7">
        {auth.sessionExpired && !auth.isAuthenticated && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div className="space-y-0.5 leading-relaxed">
                <p className="text-sm font-bold">Sua sessão expirou</p>
                <p>
                  Entre novamente para continuar sincronizando sua conta. Sua Cesta Semanal e
                  Preços de Prateleira locais continuam preservados neste aparelho.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openAuthDialog({
                    tab: 'login',
                    reason:
                      'Sua sessão expirou. Entre novamente para sincronizar seu Perfil Padrão e sua conta.',
                  })
                }
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-900"
              >
                Entrar novamente
              </button>
              <button
                type="button"
                onClick={auth.dismissExpiredNotice}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                Dispensar
              </button>
            </div>
          </div>
        )}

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

            {pendingVisitorRequest && !auth.isAuthenticated && (
              <section
                aria-label="Convite para entrar antes de nova simulação"
                className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <UserCheck
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="text-xs leading-relaxed text-emerald-950">
                      <p className="text-sm font-bold">
                        Você já testou sua 1ª Cesta Semanal gratuita!
                      </p>
                      <p className="mt-0.5">
                        Entre ou crie sua conta para sincronizar seu Perfil Padrão e salvar
                        suas compras, ou continue testando como visitante.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openAuthDialog({
                          tab: 'register',
                          reason:
                            'Crie sua conta gratuita ou entre para salvar suas semanas, preços e Perfil Padrão.',
                        })
                      }
                      className="inline-flex min-h-10 items-center justify-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                    >
                      Entrar ou criar conta
                    </button>
                    <button
                      type="button"
                      onClick={handleContinueAsVisitor}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100"
                    >
                      Continuar testando sem conta
                    </button>
                  </div>
                </div>
              </section>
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
              onClearCustomPrices={handleClearAllCustomPrices}
              defaultProfile={session.defaultProfile}
              onSaveDefaultProfile={handleSaveDefaultProfile}
              onRestoreDefaultProfile={session.restoreDefaultProfile}
              onClearDefaultProfile={session.clearDefaultProfile}
              isAuthenticated={auth.isAuthenticated}
              onRequestAuthToSyncProfile={() =>
                openAuthDialog({
                  tab: 'register',
                  reason:
                    'Entre ou crie sua conta gratuita para sincronizar seu Perfil Padrão em outros dispositivos.',
                })
              }
              pantryItems={session.pantryItems}
              flyerOffers={session.flyerOffers}
              onClearFlyerOffers={session.clearFlyerOffers}
              onOpenFlyerScanner={() => {
                setFlyerDrawerWarning(null);
                setFlyerSimulationActive(false);
                setFlyerDrawerOpen(true);
              }}
              onOpenPantryDrawer={() => {
                setDrawerFormWarning(null);
                setPantryDrawerOpen(true);
              }}
              onSubmit={handleSimulatorSubmit}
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
                  appliedSubstitutionsCount={session.appliedSubstitutions.length}
                  accumulatedSavingsBrl={session.accumulatedSavingsBrl}
                  pantryItemsCount={session.pantryItems.length}
                  activePlan={session.activePlan}
                  isSavingPlan={weeklyPlans.isSavingPlan}
                  isUpdatingPlanStatus={weeklyPlans.isUpdatingStatus}
                  planActionError={weeklyPlans.activePlanError}
                  onRetrySavePlan={() => void weeklyPlans.retryActivePlanAction()}
                  onOpenPantryDrawer={() => setPantryDrawerOpen(true)}
                  onOpenMealPlan={() =>
                    setMarketViewMode((prev) =>
                      prev === 'meal-plan' ? 'shopping' : 'meal-plan'
                    )
                  }
                  isMealPlanActive={marketViewMode === 'meal-plan'}
                  onOpenHistoryPanel={() => openHistoryDrawer('history')}
                  onOpenShareExport={() => {
                    setShareHistoryPlanId(null);
                    setShareDrawerOpen(true);
                  }}
                  onStartNewSimulation={() => setActiveTab('simulator')}
                  isAuthenticated={auth.isAuthenticated}
                  onSaveWeekToAccount={() => {
                    void weeklyPlans.saveActiveBasketToAccount();
                  }}
                  onTogglePlanStatus={(nextStatus) => {
                    void weeklyPlans.togglePlanStatus(nextStatus);
                  }}
                  onRequestAuthToSaveWeek={() =>
                    openAuthDialog({
                      tab: 'register',
                      reason:
                        'Entre ou crie sua conta gratuita para salvar sua Cesta Semanal e consultar suas compras.',
                    })
                  }
                />

                <div
                  role="group"
                  aria-label="Modos da Cesta Semanal"
                  className="grid grid-cols-2 gap-1.5 rounded-2xl border border-stone-200 bg-stone-100 p-1 sm:inline-grid sm:w-auto"
                >
                  <button
                    type="button"
                    aria-pressed={marketViewMode === 'shopping'}
                    onClick={() => setMarketViewMode('shopping')}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${marketViewMode === 'shopping'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                      }`}
                  >
                    <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                    Lista de Compras
                  </button>
                  <button
                    type="button"
                    aria-pressed={marketViewMode === 'meal-plan'}
                    onClick={() => setMarketViewMode('meal-plan')}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${marketViewMode === 'meal-plan'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                      }`}
                  >
                    <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                    Cardápio &amp; Marmitas
                  </button>
                </div>

                {marketViewMode === 'meal-plan' ? (
                  <MealPlanView
                    plan={cachedMatchingMealPlan ?? mealPlanQuery.data ?? null}
                    isLoading={cachedMatchingMealPlan === null && mealPlanQuery.isFetching}
                    error={cachedMatchingMealPlan ? null : (mealPlanQuery.error ?? null)}
                    onRetry={() => {
                      void mealPlanQuery.refetch();
                    }}
                    onBackToShoppingList={() => setMarketViewMode('shopping')}
                  />
                ) : (
                  <MarketModeList
                    items={session.activeBasket.shoppingList}
                    checkedFoodIds={session.checkedFoodIds}
                    onToggleChecked={(foodId) => {
                      void weeklyPlans.toggleMarketItemChecked(foodId);
                    }}
                    onClearChecked={() => {
                      void weeklyPlans.clearMarketChecklist();
                    }}
                    customPricesBrl={session.customPricesBrl}
                    lastSimulatedCustomPrices={session.lastSimulatedCustomPrices}
                    onSetCustomPrice={handleSetCustomPrice}
                    onRemoveCustomPrice={handleRemoveCustomPrice}
                    onRecalculate={() =>
                      session.simulateFromCurrentParams({
                        mode: 'recalculate',
                        onSuccess: () => setActiveTab('market'),
                      })
                    }
                    isRecalculating={session.isSimulating}
                    goal={session.activeBasket.goal}
                    excludedTags={session.excludedTags}
                    appliedSubstitutions={session.appliedSubstitutions}
                    onApplySubstitution={session.applySubstitution}
                    onUndoSubstitution={session.undoSubstitution}
                    isAuthenticated={auth.isAuthenticated}
                    isSyncingPrices={foodPricesSync.isSyncing}
                    pricesSyncError={foodPricesSync.syncError}
                    pricesSyncedVisible={foodPricesSync.syncedNoticeVisible}
                    onSyncPricesNow={handleSyncCustomPricesNow}
                    onOpenNeighborhoodPrices={() => openHistoryDrawer('prices')}
                    onRequestAuthToSavePrices={openSavePricesAuthDialog}
                    isCompletedPlan={session.activePlan?.status === 'COMPLETED'}
                    isUpdatingPlanStatus={weeklyPlans.isUpdatingStatus}
                    flyerOffers={session.flyerOffers}
                    onClearFlyerOffers={session.clearFlyerOffers}
                    onReopenCompletedPlan={() => {
                      if (!auth.isAuthenticated) {
                        openAuthDialog({
                          tab: 'login',
                          reason: 'Entre novamente para reabrir seu Plano Semanal.',
                        });
                        return;
                      }
                      void weeklyPlans.togglePlanStatus('ACTIVE');
                    }}
                  />
                )}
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
            onSetCustomPrice={handleSetCustomPrice}
            onRemoveCustomPrice={handleRemoveCustomPrice}
            isAuthenticated={auth.isAuthenticated}
            isSyncingPrices={foodPricesSync.isSyncing}
            pricesSyncError={foodPricesSync.syncError}
            pricesSyncedVisible={foodPricesSync.syncedNoticeVisible}
            onSyncPricesNow={handleSyncCustomPricesNow}
            onOpenNeighborhoodPrices={() => openHistoryDrawer('prices')}
            onRequestAuthToSavePrices={openSavePricesAuthDialog}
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
                className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-bold transition ${isActive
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

      <AuthModal
        isOpen={authModalOpen}
        initialTab={authModalTab}
        contextMessage={authContextMessage}
        session={auth.session}
        isBusy={auth.isBusy}
        apiError={auth.authError}
        onClearError={auth.clearAuthError}
        onLogin={async (payload) => {
          await auth.login(payload);
          await handleAuthCompleted();
        }}
        onRegister={async (payload) => {
          await auth.register(payload);
          await handleAuthCompleted();
        }}
        onUpdateName={async (name) => {
          const profileForUpdate =
            session.defaultProfile ??
            (auth.user ? profileFromUserResponse(auth.user) : null);
          await auth.updateProfile(
            toUpdateUserProfileRequest(name, profileForUpdate)
          );
        }}
        onLogout={async () => {
          await auth.logout();
          lastAuthenticatedUserIdRef.current = null;
          resetAccountSessionState();
          setFlyerDrawerOpen(false);
          setResumeFlyerAfterAuth(false);
          closeShareDrawer();
          setResumeShareAfterAuth(false);
          setAuthModalOpen(false);
        }}
        onClose={() => {
          auth.clearAuthError();
          setAuthModalOpen(false);
          setResumeFlyerAfterAuth(false);
          setResumeShareAfterAuth(false);
        }}
      />

      <FlyerScannerDrawer
        isOpen={flyerDrawerOpen}
        isAuthenticated={auth.isAuthenticated}
        isSimulating={session.isSimulating}
        simulationError={flyerSimulationActive ? session.simulationError : null}
        formWarning={flyerDrawerWarning}
        onClose={closeFlyerDrawer}
        onConfirmPromotions={({ offers, saveToNeighborhoodPrices }) => {
          setFlyerDrawerWarning(null);
          const nextCustomPrices = saveToNeighborhoodPrices
            ? { ...session.customPricesBrl, ...offers }
            : undefined;
          const started = session.simulateWithFlyerOffers(offers, {
            customPricesSnapshot: nextCustomPrices,
            onSuccess: () => {
              if (nextCustomPrices) {
                session.replaceCustomPrices(nextCustomPrices);
                foodPricesSync.syncUpsertBatch(offers, nextCustomPrices);
              }
              setFlyerSimulationActive(false);
              setFlyerDrawerOpen(false);
              openMarketShoppingView();
            },
          });
          if (started) {
            setFlyerSimulationActive(true);
          } else {
            setFlyerSimulationActive(false);
            setFlyerDrawerWarning(
              'Verifique o orçamento semanal (R$ 30 a R$ 5.000) e a meta proteica na aba Simular antes de continuar.'
            );
          }
        }}
        onRequestAuth={() => {
          setFlyerDrawerOpen(false);
          setResumeFlyerAfterAuth(true);
          openAuthDialog({
            tab: 'login',
            reason:
              'Entre ou crie sua conta gratuita para ler encartes de ofertas e simular com as promoções.',
          });
        }}
      />

      <PantryDrawer
        isOpen={pantryDrawerOpen}
        pantryItems={session.pantryItems}
        excludedTags={session.excludedTags}
        isAuthenticated={auth.isAuthenticated}
        syncError={pantrySync.syncError}
        isSyncing={pantrySync.isSyncing}
        simulationError={session.simulationError}
        simulationFormWarning={drawerFormWarning}
        onRequestAuthToSyncPantry={() => {
          setPantryDrawerOpen(false);
          openAuthDialog({
            tab: 'register',
            reason:
              'Entre ou crie sua conta gratuita para sincronizar sua Despensa entre seus aparelhos.',
          });
        }}
        onUpsertItem={handleUpsertPantryItem}
        onRemoveItem={handleRemovePantryItem}
        onClearAll={handleClearPantryItems}
        isSimulating={session.isSimulating}
        onGoToSimulator={() => {
          setDrawerFormWarning(null);
          setPantryDrawerOpen(false);
          setActiveTab('simulator');
        }}
        onSimulateWithPantry={() => {
          setDrawerFormWarning(null);
          const started = session.simulateFromCurrentParams({
            mode: session.activeBasket ? 'recalculate' : 'new',
            onSuccess: () => {
              setPantryDrawerOpen(false);
              setActiveTab('market');
            },
          });
          if (!started) {
            setDrawerFormWarning(
              'Verifique o orçamento semanal (R$ 30 a R$ 5.000) e a meta proteica na aba Simular antes de continuar.'
            );
          }
        }}
        onClose={() => {
          setDrawerFormWarning(null);
          setPantryDrawerOpen(false);
        }}
      />

      <HistoryPricesDrawer
        isOpen={historyDrawerOpen}
        activeTab={historyDrawerTab}
        onChangeTab={(nextTab) => setHistoryDrawerTab(nextTab)}
        onClose={closeHistoryDrawer}
        isAuthenticated={auth.isAuthenticated}
        onRequestAuth={(reason) => {
          setHistoryDrawerOpen(false);
          openAuthDialog({ tab: 'login', reason });
        }}
        hasUnsavedLocalBasket={
          session.activeBasket !== null && session.activePlan === null
        }
        summaries={weeklyPlans.historySummaries}
        isLoadingHistory={weeklyPlans.isLoadingHistory}
        selectedDetail={weeklyPlans.selectedPlanDetail}
        loadingDetailPlanId={weeklyPlans.loadingDetailPlanId}
        busyPlanId={weeklyPlans.busyPlanId}
        drawerError={weeklyPlans.drawerError}
        onRefreshHistory={() => {
          void weeklyPlans.loadHistory();
        }}
        onRetryDrawerAction={() => {
          void weeklyPlans.retryDrawerAction();
        }}
        onInspectPlan={(planId) => {
          void weeklyPlans.loadPlanDetail(planId);
        }}
        onOpenPlanInMarket={(planId) => weeklyPlans.openPlanInMarket(planId)}
        onDuplicatePlan={(planId) => weeklyPlans.duplicatePlanToMarket(planId)}
        onDeletePlan={(planId) => weeklyPlans.deletePlanFromHistory(planId)}
        onSharePlan={(planId) => {
          setHistoryDrawerOpen(false);
          setShareHistoryPlanId(planId);
          setShareDrawerOpen(true);
        }}
        customPricesBrl={session.customPricesBrl}
        remotePriceDetails={foodPricesSync.remotePriceDetails}
        isSyncingPrices={foodPricesSync.isSyncing}
        pricesSyncError={foodPricesSync.syncError}
        onSetCustomPrice={handleSetCustomPrice}
        onRemoveCustomPrice={handleRemoveCustomPrice}
        onClearAllPrices={handleClearAllCustomPrices}
        onRetrySyncPrices={() => {
          void handleSyncCustomPricesNow();
        }}
      />

      <ShareExportDrawer
        isOpen={shareDrawerOpen}
        isAuthenticated={auth.isAuthenticated}
        target={
          shareHistoryPlanId !== null
            ? ({ kind: 'history-plan', planId: shareHistoryPlanId } satisfies ShareExportTarget)
            : session.activeBasket
              ? ({
                  kind: 'active-basket',
                  basket: session.activeBasket,
                  savedPlanId: session.activePlan?.planId ?? null,
                  title: session.activePlan?.title,
                  accumulatedSavingsBrl: session.accumulatedSavingsBrl,
                } satisfies ShareExportTarget)
              : null
        }
        shareTokensByPlanId={weeklyPlans.shareTokensByPlanId}
        isSavingPlan={weeklyPlans.isSavingPlan}
        savePlanError={weeklyPlans.activePlanError}
        onSavePlanToUnlock={async () => {
          const saved = await weeklyPlans.saveActiveBasketToAccount();
          return saved !== null;
        }}
        onRequestAuth={() => {
          setPendingVisitorRequest(null);
          setShareDrawerOpen(false);
          setResumeShareAfterAuth(true);
          openAuthDialog({
            tab: 'login',
            reason:
              'Entre ou crie sua conta gratuita para salvar a semana, gerar link público e baixar o PDF completo.',
          });
        }}
        onShareTokenCreated={weeklyPlans.registerPlanShareToken}
        onShareTokenRevoked={weeklyPlans.clearPlanShareToken}
        onClose={closeShareDrawer}
      />
    </div>
  );
}

export default App;
