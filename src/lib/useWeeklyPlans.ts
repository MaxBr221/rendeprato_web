import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PlanSimulationResponse,
  WeeklyPlanDetailResponse,
  WeeklyPlanStatus,
  WeeklyPlanSummaryResponse,
} from '../types/api';
import { ApiError, isApiError, rendePratoApi } from './api-client';
import {
  toActivePlanLink,
  toCreateWeeklyPlanRequest,
  toWeeklyPlanSummary,
} from './plans';
import type { ActivePlanLink } from './storage';

interface UseWeeklyPlansOptions {
  isAuthenticated: boolean;
  activeBasket: PlanSimulationResponse | null;
  activePlan: ActivePlanLink | null;
  excludedTags: string[];
  customPricesBrl: Record<number, number>;
  checkedFoodIds: number[];
  linkActivePlan: (link: ActivePlanLink | null) => void;
  loadSavedPlanIntoSession: (detail: WeeklyPlanDetailResponse) => void;
  replaceCheckedFoodIds: (foodIds: number[]) => void;
  clearCheckedLocal: () => void;
  onOpenedInMarket?: () => void;
}

function toPlanActionError(error: unknown): ApiError {
  return isApiError(error)
    ? error
    : new ApiError({
        message: 'Não foi possível sincronizar seu Plano Semanal agora.',
        kind: 'network',
      });
}

/**
 * Gerencia salvamento e sincronização do Plano Semanal ativo (Resumo / Modo Mercado)
 * separadamente das operações do Drawer de Histórico, com proteção de época contra
 * reentrância e trocas de sessão.
 */
export function useWeeklyPlans({
  isAuthenticated,
  activeBasket,
  activePlan,
  excludedTags,
  customPricesBrl,
  checkedFoodIds,
  linkActivePlan,
  loadSavedPlanIntoSession,
  replaceCheckedFoodIds,
  clearCheckedLocal,
  onOpenedInMarket,
}: UseWeeklyPlansOptions) {
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [activePlanError, setActivePlanError] = useState<ApiError | null>(null);

  const [historySummaries, setHistorySummaries] = useState<
    WeeklyPlanSummaryResponse[]
  >([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [drawerError, setDrawerError] = useState<ApiError | null>(null);
  const [selectedPlanDetail, setSelectedPlanDetail] =
    useState<WeeklyPlanDetailResponse | null>(null);
  const [loadingDetailPlanId, setLoadingDetailPlanId] = useState<number | null>(
    null
  );
  const [busyPlanId, setBusyPlanId] = useState<number | null>(null);
  const [shareTokensByPlanId, setShareTokensByPlanId] = useState<
    Record<number, string>
  >({});

  const retryActivePlanRef = useRef<(() => Promise<void>) | null>(null);
  const retryDrawerActionRef = useRef<(() => Promise<void>) | null>(null);
  const detailRequestSeqRef = useRef(0);
  const sessionEpochRef = useRef(0);
  const isSavingRef = useRef(false);

  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  const activeBasketRef = useRef(activeBasket);
  activeBasketRef.current = activeBasket;
  const activePlanRef = useRef(activePlan);
  activePlanRef.current = activePlan;
  const excludedTagsRef = useRef(excludedTags);
  excludedTagsRef.current = excludedTags;
  const customPricesRef = useRef(customPricesBrl);
  customPricesRef.current = customPricesBrl;
  const checkedFoodIdsRef = useRef(checkedFoodIds);
  checkedFoodIdsRef.current = checkedFoodIds;

  useEffect(() => {
    sessionEpochRef.current += 1;
    if (!isAuthenticated) {
      setHistorySummaries([]);
      setDrawerError(null);
      setSelectedPlanDetail(null);
      setLoadingDetailPlanId(null);
      setBusyPlanId(null);
      setShareTokensByPlanId({});
      setActivePlanError(null);
      retryActivePlanRef.current = null;
      retryDrawerActionRef.current = null;
    }
  }, [isAuthenticated]);

  const clearPlanActionError = useCallback(() => {
    setActivePlanError(null);
    setDrawerError(null);
    retryActivePlanRef.current = null;
    retryDrawerActionRef.current = null;
  }, []);

  const resetHistoryState = useCallback(() => {
    sessionEpochRef.current += 1;
    setHistorySummaries([]);
    setDrawerError(null);
    setSelectedPlanDetail(null);
    setLoadingDetailPlanId(null);
    setBusyPlanId(null);
    setShareTokensByPlanId({});
    setActivePlanError(null);
    retryActivePlanRef.current = null;
    retryDrawerActionRef.current = null;
  }, []);

  const syncSelectedDetailIfMatching = useCallback(
    (updated: WeeklyPlanDetailResponse) => {
      setSelectedPlanDetail((prev) => (prev?.id === updated.id ? updated : prev));
    },
    []
  );

  const saveActiveBasketToAccount = useCallback(
    async (title?: string): Promise<ActivePlanLink | null> => {
      if (
        isSavingRef.current ||
        !activeBasketRef.current ||
        !isAuthenticatedRef.current
      ) {
        return null;
      }

      const execute = async (): Promise<ActivePlanLink | null> => {
        const currentBasket = activeBasketRef.current;
        if (isSavingRef.current || !currentBasket || !isAuthenticatedRef.current) {
          return null;
        }
        const capturedEpoch = sessionEpochRef.current;
        const preCheckedIds = new Set(checkedFoodIdsRef.current);
        isSavingRef.current = true;
        setIsSavingPlan(true);
        setActivePlanError(null);

        try {
          const payload = toCreateWeeklyPlanRequest(
            currentBasket,
            excludedTagsRef.current,
            customPricesRef.current,
            title
          );
          let created = await rendePratoApi.createPlan(payload);
          if (sessionEpochRef.current !== capturedEpoch) {
            return null;
          }

          // Se havia itens marcados localmente antes de salvar, sincroniza no novo plano.
          if (preCheckedIds.size > 0) {
            for (const item of created.items) {
              if (preCheckedIds.has(item.foodId)) {
                created = await rendePratoApi.updatePlanMarketItem(
                  created.id,
                  item.id,
                  { checked: true }
                );
              }
            }
          }

          if (sessionEpochRef.current !== capturedEpoch) {
            return null;
          }

          const link = toActivePlanLink(created);
          linkActivePlan(link);
          retryActivePlanRef.current = null;
          return link;
        } catch (error) {
          if (sessionEpochRef.current === capturedEpoch) {
            setActivePlanError(toPlanActionError(error));
            retryActivePlanRef.current = async () => {
              await execute();
            };
          }
          return null;
        } finally {
          isSavingRef.current = false;
          if (sessionEpochRef.current === capturedEpoch) {
            setIsSavingPlan(false);
          }
        }
      };

      return execute();
    },
    [linkActivePlan]
  );

  const togglePlanStatus = useCallback(
    async (nextStatus: WeeklyPlanStatus) => {
      const currentPlan = activePlanRef.current;
      if (!isAuthenticatedRef.current || !currentPlan) {
        return;
      }

      const execute = async () => {
        const plan = activePlanRef.current;
        if (!isAuthenticatedRef.current || !plan) {
          return;
        }
        const capturedEpoch = sessionEpochRef.current;
        setIsUpdatingStatus(true);
        setActivePlanError(null);
        try {
          const updated = await rendePratoApi.updatePlanStatus(plan.planId, {
            status: nextStatus,
          });
          if (sessionEpochRef.current !== capturedEpoch) {
            return;
          }
          linkActivePlan(toActivePlanLink(updated));
          syncSelectedDetailIfMatching(updated);
          retryActivePlanRef.current = null;
        } catch (error) {
          if (sessionEpochRef.current === capturedEpoch) {
            setActivePlanError(toPlanActionError(error));
            retryActivePlanRef.current = execute;
          }
        } finally {
          if (sessionEpochRef.current === capturedEpoch) {
            setIsUpdatingStatus(false);
          }
        }
      };

      await execute();
    },
    [linkActivePlan, syncSelectedDetailIfMatching]
  );

  const toggleMarketItemChecked = useCallback(
    async (foodId: number) => {
      const currentPlan = activePlanRef.current;
      if (currentPlan?.status === 'COMPLETED') {
        return;
      }

      const previousChecked = checkedFoodIdsRef.current;
      const isCurrentlyChecked = previousChecked.includes(foodId);
      const nextChecked = !isCurrentlyChecked;
      const optimisticChecked = nextChecked
        ? [...previousChecked, foodId]
        : previousChecked.filter((id) => id !== foodId);

      replaceCheckedFoodIds(optimisticChecked);

      if (!isAuthenticatedRef.current || !currentPlan) {
        return;
      }

      const planItemId = currentPlan.itemIdsByFoodId[foodId];
      if (!planItemId) {
        return;
      }

      const capturedEpoch = sessionEpochRef.current;
      setActivePlanError(null);
      try {
        const updated = await rendePratoApi.updatePlanMarketItem(
          currentPlan.planId,
          planItemId,
          { checked: nextChecked }
        );
        if (sessionEpochRef.current !== capturedEpoch) {
          return;
        }
        replaceCheckedFoodIds(
          updated.items.filter((item) => item.checked).map((item) => item.foodId)
        );
        linkActivePlan(toActivePlanLink(updated));
        syncSelectedDetailIfMatching(updated);
        retryActivePlanRef.current = null;
      } catch (error) {
        if (sessionEpochRef.current !== capturedEpoch) {
          return;
        }
        replaceCheckedFoodIds(
          isCurrentlyChecked
            ? Array.from(new Set([...checkedFoodIdsRef.current, foodId]))
            : checkedFoodIdsRef.current.filter((id) => id !== foodId)
        );
        if (
          isApiError(error) &&
          error.status === 422 &&
          activePlanRef.current?.planId === currentPlan.planId
        ) {
          linkActivePlan({ ...currentPlan, status: 'COMPLETED' });
        }
        setActivePlanError(toPlanActionError(error));
        retryActivePlanRef.current = async () => {
          await toggleMarketItemChecked(foodId);
        };
      }
    },
    [replaceCheckedFoodIds, linkActivePlan, syncSelectedDetailIfMatching]
  );

  const clearMarketChecklist = useCallback(async () => {
    const currentPlan = activePlanRef.current;
    if (currentPlan?.status === 'COMPLETED') {
      return;
    }

    const previousChecked = [...checkedFoodIdsRef.current];
    clearCheckedLocal();

    if (!isAuthenticatedRef.current || !currentPlan || previousChecked.length === 0) {
      return;
    }

    const capturedEpoch = sessionEpochRef.current;
    setActivePlanError(null);
    let lastUpdatedDetail: WeeklyPlanDetailResponse | null = null;
    try {
      for (const foodId of previousChecked) {
        const itemId = currentPlan.itemIdsByFoodId[foodId];
        if (itemId) {
          lastUpdatedDetail = await rendePratoApi.updatePlanMarketItem(
            currentPlan.planId,
            itemId,
            { checked: false }
          );
        }
      }
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      if (lastUpdatedDetail) {
        linkActivePlan(toActivePlanLink(lastUpdatedDetail));
        syncSelectedDetailIfMatching(lastUpdatedDetail);
      }
      retryActivePlanRef.current = null;
    } catch (error) {
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      replaceCheckedFoodIds(
        lastUpdatedDetail
          ? lastUpdatedDetail.items
              .filter((item) => item.checked)
              .map((item) => item.foodId)
          : previousChecked
      );
      if (
        isApiError(error) &&
        error.status === 422 &&
        activePlanRef.current?.planId === currentPlan.planId
      ) {
        linkActivePlan({ ...currentPlan, status: 'COMPLETED' });
      }
      setActivePlanError(toPlanActionError(error));
      retryActivePlanRef.current = clearMarketChecklist;
    }
  }, [
    clearCheckedLocal,
    replaceCheckedFoodIds,
    linkActivePlan,
    syncSelectedDetailIfMatching,
  ]);

  const retryActivePlanAction = useCallback(async () => {
    if (retryActivePlanRef.current) {
      await retryActivePlanRef.current();
    }
  }, []);

  const loadHistory = useCallback(async () => {
    if (!isAuthenticatedRef.current) {
      return;
    }
    const capturedEpoch = sessionEpochRef.current;
    setIsLoadingHistory(true);
    setDrawerError(null);
    try {
      const list = await rendePratoApi.listPlans();
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setHistorySummaries(list);
      retryDrawerActionRef.current = null;
    } catch (error) {
      if (sessionEpochRef.current === capturedEpoch) {
        setDrawerError(toPlanActionError(error));
        retryDrawerActionRef.current = loadHistory;
      }
    } finally {
      if (sessionEpochRef.current === capturedEpoch) {
        setIsLoadingHistory(false);
      }
    }
  }, []);

  const loadPlanDetail = useCallback(
    async (planId: number) => {
      if (!isAuthenticatedRef.current) {
        return;
      }
      if (selectedPlanDetail?.id === planId) {
        setSelectedPlanDetail(null);
        return;
      }

      const capturedEpoch = sessionEpochRef.current;
      detailRequestSeqRef.current += 1;
      const requestSeq = detailRequestSeqRef.current;
      setLoadingDetailPlanId(planId);
      setDrawerError(null);
      setBusyPlanId(planId);
      try {
        const detail = await rendePratoApi.getPlan(planId);
        if (
          sessionEpochRef.current !== capturedEpoch ||
          detailRequestSeqRef.current !== requestSeq
        ) {
          return;
        }
        setSelectedPlanDetail(detail);
        retryDrawerActionRef.current = null;
      } catch (error) {
        if (
          sessionEpochRef.current === capturedEpoch &&
          detailRequestSeqRef.current === requestSeq
        ) {
          setDrawerError(toPlanActionError(error));
          retryDrawerActionRef.current = async () => {
            await loadPlanDetail(planId);
          };
        }
      } finally {
        if (
          sessionEpochRef.current === capturedEpoch &&
          detailRequestSeqRef.current === requestSeq
        ) {
          setLoadingDetailPlanId(null);
          setBusyPlanId(null);
        }
      }
    },
    [selectedPlanDetail?.id]
  );

  const openPlanInMarket = useCallback(
    async (planId: number): Promise<boolean> => {
      if (!isAuthenticatedRef.current) {
        return false;
      }
      const capturedEpoch = sessionEpochRef.current;
      setDrawerError(null);
      setBusyPlanId(planId);
      try {
        const detail = await rendePratoApi.getPlan(planId);
        if (sessionEpochRef.current !== capturedEpoch) {
          return false;
        }
        setSelectedPlanDetail((prev) => (prev?.id === planId ? detail : prev));
        loadSavedPlanIntoSession(detail);
        retryDrawerActionRef.current = null;
        onOpenedInMarket?.();
        return true;
      } catch (error) {
        if (sessionEpochRef.current === capturedEpoch) {
          setDrawerError(toPlanActionError(error));
          retryDrawerActionRef.current = async () => {
            await openPlanInMarket(planId);
          };
        }
        return false;
      } finally {
        if (sessionEpochRef.current === capturedEpoch) {
          setBusyPlanId(null);
        }
      }
    },
    [loadSavedPlanIntoSession, onOpenedInMarket]
  );

  const duplicatePlanToMarket = useCallback(
    async (planId: number, title?: string): Promise<boolean> => {
      if (!isAuthenticatedRef.current) {
        return false;
      }
      const capturedEpoch = sessionEpochRef.current;
      setDrawerError(null);
      setBusyPlanId(planId);
      try {
        const duplicated = await rendePratoApi.duplicatePlan(
          planId,
          title ? { title } : undefined
        );
        if (sessionEpochRef.current !== capturedEpoch) {
          return false;
        }
        loadSavedPlanIntoSession(duplicated);
        setHistorySummaries((prev) => [toWeeklyPlanSummary(duplicated), ...prev]);
        retryDrawerActionRef.current = null;
        onOpenedInMarket?.();
        return true;
      } catch (error) {
        if (sessionEpochRef.current === capturedEpoch) {
          setDrawerError(toPlanActionError(error));
          retryDrawerActionRef.current = async () => {
            await duplicatePlanToMarket(planId, title);
          };
        }
        return false;
      } finally {
        if (sessionEpochRef.current === capturedEpoch) {
          setBusyPlanId(null);
        }
      }
    },
    [loadSavedPlanIntoSession, onOpenedInMarket]
  );

  const clearPlanShareToken = useCallback((planId: number) => {
    setShareTokensByPlanId((prev) => {
      if (!(planId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[planId];
      return next;
    });
  }, []);

  const deletePlanFromHistory = useCallback(
    async (planId: number): Promise<boolean> => {
      if (!isAuthenticatedRef.current) {
        return false;
      }
      const capturedEpoch = sessionEpochRef.current;
      setDrawerError(null);
      setBusyPlanId(planId);
      try {
        await rendePratoApi.deletePlan(planId);
        if (sessionEpochRef.current !== capturedEpoch) {
          return false;
        }
        setHistorySummaries((prev) => prev.filter((item) => item.id !== planId));
        setSelectedPlanDetail((prev) => (prev?.id === planId ? null : prev));
        clearPlanShareToken(planId);
        if (activePlanRef.current?.planId === planId) {
          linkActivePlan(null);
        }
        retryDrawerActionRef.current = null;
        return true;
      } catch (error) {
        if (sessionEpochRef.current === capturedEpoch) {
          setDrawerError(toPlanActionError(error));
          retryDrawerActionRef.current = async () => {
            await deletePlanFromHistory(planId);
          };
        }
        return false;
      } finally {
        if (sessionEpochRef.current === capturedEpoch) {
          setBusyPlanId(null);
        }
      }
    },
    [clearPlanShareToken, linkActivePlan]
  );

  const retryDrawerAction = useCallback(async () => {
    if (retryDrawerActionRef.current) {
      await retryDrawerActionRef.current();
    } else {
      await loadHistory();
    }
  }, [loadHistory]);

  const registerPlanShareToken = useCallback((planId: number, shareToken: string) => {
    setShareTokensByPlanId((prev) => ({
      ...prev,
      [planId]: shareToken,
    }));
  }, []);

  return {
    isSavingPlan,
    isUpdatingStatus,
    activePlanError,
    clearPlanActionError,
    resetHistoryState,
    saveActiveBasketToAccount,
    togglePlanStatus,
    toggleMarketItemChecked,
    clearMarketChecklist,
    retryActivePlanAction,
    historySummaries,
    isLoadingHistory,
    drawerError,
    selectedPlanDetail,
    loadingDetailPlanId,
    busyPlanId,
    shareTokensByPlanId,
    loadHistory,
    loadPlanDetail,
    openPlanInMarket,
    duplicatePlanToMarket,
    deletePlanFromHistory,
    retryDrawerAction,
    registerPlanShareToken,
    clearPlanShareToken,
  };
}
