import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  UserFoodPriceItemRequest,
  UserFoodPriceResponse,
} from '../types/api';
import { ApiError, isApiError, rendePratoApi } from './api-client';

interface UseFoodPricesSyncOptions {
  userId: number | null;
  customPricesBrl: Record<number, number>;
  replaceCustomPrices: (next: Record<number, number>) => void;
}

function toFoodPriceSyncError(error: unknown): ApiError {
  return isApiError(error)
    ? error
    : new ApiError({
        message: 'Falha ao sincronizar seus Preços de Prateleira com o servidor.',
        kind: 'network',
      });
}

function toFoodPriceRequests(
  prices: Record<number, number>
): UserFoodPriceItemRequest[] {
  return Object.entries(prices)
    .map(([foodIdRaw, priceBrl]) => ({
      foodId: Number(foodIdRaw),
      priceBrl: Math.round(priceBrl * 100) / 100,
    }))
    .filter(
      (item) =>
        Number.isInteger(item.foodId) &&
        item.foodId > 0 &&
        Number.isFinite(item.priceBrl) &&
        item.priceBrl > 0
    )
    .sort((a, b) => a.foodId - b.foodId);
}

function toPriceMap(items: readonly UserFoodPriceResponse[]): Record<number, number> {
  const next: Record<number, number> = {};
  for (const item of items) {
    if (
      Number.isInteger(item.foodId) &&
      item.foodId > 0 &&
      typeof item.customPriceBrl === 'number' &&
      Number.isFinite(item.customPriceBrl) &&
      item.customPriceBrl > 0
    ) {
      next[item.foodId] = Math.round(item.customPriceBrl * 100) / 100;
    }
  }
  return next;
}

/**
 * Sincroniza os Preços de Prateleira locais com /api/v1/users/me/food-prices em fila FIFO,
 * protegida por época de sessão (evita vazamento ao sair/trocar de conta) e com retentativa
 * segura de hidratação inicial sem apagar preços remotos em caso de falha na leitura.
 */
export function useFoodPricesSync({
  userId,
  customPricesBrl,
  replaceCustomPrices,
}: UseFoodPricesSyncOptions) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<ApiError | null>(null);
  const [remotePriceDetails, setRemotePriceDetails] = useState<
    UserFoodPriceResponse[]
  >([]);
  const [syncedNoticeVisible, setSyncedNoticeVisible] = useState(false);

  const sessionEpochRef = useRef(0);
  const syncedUserIdRef = useRef<number | null>(null);
  const hasHydratedRef = useRef(false);
  const dirtySinceAuthSyncRef = useRef(false);
  const explicitDeleteDuringStartupRef = useRef(false);
  const needsFullReconcileRef = useRef(false);
  const needsDeleteReconcileRef = useRef(false);
  const activeOpsRef = useRef(0);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());

  const customPricesRef = useRef(customPricesBrl);
  customPricesRef.current = customPricesBrl;
  const replaceCustomPricesRef = useRef(replaceCustomPrices);
  replaceCustomPricesRef.current = replaceCustomPrices;

  const enqueueSyncOperation = useCallback(
    (
      operation: () => Promise<void>,
      kind: 'upsert' | 'remove' | 'reset'
    ): Promise<boolean> => {
      const capturedEpoch = sessionEpochRef.current;
      activeOpsRef.current += 1;
      setIsSyncing(true);
      setSyncError(null);

      let succeeded = false;
      const nextPromise = syncChainRef.current.then(async () => {
        if (sessionEpochRef.current !== capturedEpoch) {
          return;
        }
        try {
          await operation();
          if (sessionEpochRef.current !== capturedEpoch) {
            return;
          }
          needsFullReconcileRef.current = false;
          needsDeleteReconcileRef.current = false;
          succeeded = true;
        } catch (error) {
          if (sessionEpochRef.current !== capturedEpoch) {
            return;
          }
          needsFullReconcileRef.current = true;
          if (kind === 'remove' || kind === 'reset') {
            needsDeleteReconcileRef.current = true;
          }
          setSyncedNoticeVisible(false);
          setSyncError(toFoodPriceSyncError(error));
          succeeded = false;
        } finally {
          if (sessionEpochRef.current === capturedEpoch) {
            activeOpsRef.current = Math.max(0, activeOpsRef.current - 1);
            if (activeOpsRef.current === 0) {
              setIsSyncing(false);
            }
          }
        }
      });

      syncChainRef.current = nextPromise.catch(() => undefined);
      return nextPromise.then(() => succeeded);
    },
    []
  );

  const runStartupHydration = useCallback(async (capturedEpoch: number) => {
    if (sessionEpochRef.current !== capturedEpoch) {
      return;
    }
    activeOpsRef.current += 1;
    setIsSyncing(true);
    setSyncError(null);

    const startupPromise = syncChainRef.current.then(async () => {
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      try {
        const remotePrices = await rendePratoApi.listMyFoodPrices();
        if (sessionEpochRef.current !== capturedEpoch) {
          return;
        }

        const localRequests = toFoodPriceRequests(customPricesRef.current);

        if (dirtySinceAuthSyncRef.current) {
          if (localRequests.length > 0) {
            const uploaded = await rendePratoApi.upsertMyFoodPrices({
              items: localRequests,
            });
            if (sessionEpochRef.current === capturedEpoch) {
              setRemotePriceDetails(uploaded);
            }
          } else if (explicitDeleteDuringStartupRef.current) {
            await rendePratoApi.resetMyFoodPrices();
            if (sessionEpochRef.current === capturedEpoch) {
              setRemotePriceDetails([]);
            }
          } else if (remotePrices.length > 0) {
            setRemotePriceDetails(remotePrices);
            replaceCustomPricesRef.current(toPriceMap(remotePrices));
          }
          hasHydratedRef.current = true;
          needsFullReconcileRef.current = false;
          needsDeleteReconcileRef.current = false;
          return;
        }

        if (remotePrices.length > 0) {
          setRemotePriceDetails(remotePrices);
          replaceCustomPricesRef.current(toPriceMap(remotePrices));
        } else if (localRequests.length > 0) {
          const uploaded = await rendePratoApi.upsertMyFoodPrices({
            items: localRequests,
          });
          if (
            sessionEpochRef.current === capturedEpoch &&
            uploaded.length > 0 &&
            !dirtySinceAuthSyncRef.current
          ) {
            setRemotePriceDetails(uploaded);
            replaceCustomPricesRef.current(toPriceMap(uploaded));
          }
        } else {
          setRemotePriceDetails([]);
        }
        hasHydratedRef.current = true;
        needsFullReconcileRef.current = false;
        needsDeleteReconcileRef.current = false;
      } catch (error) {
        if (sessionEpochRef.current === capturedEpoch) {
          setSyncError(toFoodPriceSyncError(error));
        }
      } finally {
        if (sessionEpochRef.current === capturedEpoch) {
          activeOpsRef.current = Math.max(0, activeOpsRef.current - 1);
          if (activeOpsRef.current === 0) {
            setIsSyncing(false);
          }
        }
      }
    });

    syncChainRef.current = startupPromise.catch(() => undefined);
    await startupPromise;
  }, []);

  useEffect(() => {
    if (userId === null) {
      sessionEpochRef.current += 1;
      syncedUserIdRef.current = null;
      hasHydratedRef.current = false;
      dirtySinceAuthSyncRef.current = false;
      explicitDeleteDuringStartupRef.current = false;
      needsFullReconcileRef.current = false;
      needsDeleteReconcileRef.current = false;
      activeOpsRef.current = 0;
      setIsSyncing(false);
      setSyncError(null);
      setRemotePriceDetails([]);
      setSyncedNoticeVisible(false);
      return;
    }

    if (syncedUserIdRef.current === userId) {
      return;
    }
    sessionEpochRef.current += 1;
    const capturedEpoch = sessionEpochRef.current;
    syncedUserIdRef.current = userId;
    hasHydratedRef.current = false;
    dirtySinceAuthSyncRef.current = false;
    explicitDeleteDuringStartupRef.current = false;

    void runStartupHydration(capturedEpoch);
  }, [userId, runStartupHydration]);

  const syncFullSnapshot = useCallback(
    async (snapshot: Record<number, number>): Promise<void> => {
      const items = toFoodPriceRequests(snapshot);
      if (needsDeleteReconcileRef.current || items.length === 0) {
        await rendePratoApi.resetMyFoodPrices();
      }
      if (items.length > 0) {
        const uploaded = await rendePratoApi.upsertMyFoodPrices({ items });
        setRemotePriceDetails(uploaded);
      } else {
        setRemotePriceDetails([]);
      }
    },
    []
  );

  const syncUpsert = useCallback(
    (foodId: number, priceBrl: number, nextSnapshot: Record<number, number>) => {
      dirtySinceAuthSyncRef.current = true;
      setSyncedNoticeVisible(false);
      if (userId === null) {
        return;
      }
      void enqueueSyncOperation(async () => {
        if (needsFullReconcileRef.current || needsDeleteReconcileRef.current) {
          await syncFullSnapshot(nextSnapshot);
          return;
        }
        const rounded = Math.round(priceBrl * 100) / 100;
        const updated = await rendePratoApi.upsertMyFoodPrices({
          items: [{ foodId, priceBrl: rounded }],
        });
        setRemotePriceDetails(updated);
        hasHydratedRef.current = true;
      }, 'upsert');
    },
    [userId, enqueueSyncOperation, syncFullSnapshot]
  );

  const syncUpsertBatch = useCallback(
    (batchPrices: Record<number, number>, nextSnapshot: Record<number, number>) => {
      const items = toFoodPriceRequests(batchPrices);
      if (items.length === 0) {
        return;
      }
      dirtySinceAuthSyncRef.current = true;
      setSyncedNoticeVisible(false);
      if (userId === null) {
        return;
      }
      void enqueueSyncOperation(async () => {
        if (needsFullReconcileRef.current || needsDeleteReconcileRef.current) {
          await syncFullSnapshot(nextSnapshot);
          return;
        }
        const updated = await rendePratoApi.upsertMyFoodPrices({ items });
        setRemotePriceDetails(updated);
        hasHydratedRef.current = true;
      }, 'upsert');
    },
    [userId, enqueueSyncOperation, syncFullSnapshot]
  );

  const syncRemove = useCallback(
    (foodId: number, nextSnapshot: Record<number, number>) => {
      dirtySinceAuthSyncRef.current = true;
      explicitDeleteDuringStartupRef.current = true;
      setSyncedNoticeVisible(false);
      if (userId === null) {
        return;
      }
      void enqueueSyncOperation(async () => {
        if (needsFullReconcileRef.current || needsDeleteReconcileRef.current) {
          await syncFullSnapshot(nextSnapshot);
          return;
        }
        await rendePratoApi.deleteMyFoodPrice(foodId);
        setRemotePriceDetails((prev) =>
          prev.filter((item) => item.foodId !== foodId)
        );
      }, 'remove');
    },
    [userId, enqueueSyncOperation, syncFullSnapshot]
  );

  const syncReset = useCallback(() => {
    dirtySinceAuthSyncRef.current = true;
    explicitDeleteDuringStartupRef.current = true;
    setSyncedNoticeVisible(false);
    if (userId === null) {
      return;
    }
    void enqueueSyncOperation(async () => {
      await rendePratoApi.resetMyFoodPrices();
      setRemotePriceDetails([]);
      hasHydratedRef.current = true;
    }, 'reset');
  }, [userId, enqueueSyncOperation]);

  const syncNow = useCallback(
    async (currentSnapshot: Record<number, number>): Promise<boolean> => {
      if (userId === null) {
        return false;
      }

      if (!hasHydratedRef.current && !dirtySinceAuthSyncRef.current) {
        await runStartupHydration(sessionEpochRef.current);
        return hasHydratedRef.current;
      }

      const items = toFoodPriceRequests(currentSnapshot);
      const ok = await enqueueSyncOperation(
        async () => {
          if (needsFullReconcileRef.current || needsDeleteReconcileRef.current) {
            await syncFullSnapshot(currentSnapshot);
            return;
          }
          if (items.length > 0) {
            const uploaded = await rendePratoApi.upsertMyFoodPrices({ items });
            setRemotePriceDetails(uploaded);
            hasHydratedRef.current = true;
          } else {
            await rendePratoApi.resetMyFoodPrices();
            setRemotePriceDetails([]);
          }
        },
        items.length > 0 ? 'upsert' : 'reset'
      );
      if (ok) {
        setSyncedNoticeVisible(true);
      }
      return ok;
    },
    [userId, runStartupHydration, enqueueSyncOperation, syncFullSnapshot]
  );

  const dismissSyncedNotice = useCallback(() => {
    setSyncedNoticeVisible(false);
  }, []);

  return {
    isSyncing,
    syncError,
    remotePriceDetails,
    syncedNoticeVisible,
    syncUpsert,
    syncUpsertBatch,
    syncRemove,
    syncReset,
    syncNow,
    dismissSyncedNotice,
  };
}
