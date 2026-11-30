import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, isApiError, rendePratoApi } from './api-client';
import { clampPantryGrams, toPantryItemEntries, toPantryItemRequests } from './pantry';
import type { PantryItemEntry } from './storage';

interface UsePantrySyncOptions {
  userId: number | null;
  pantryItems: PantryItemEntry[];
  replacePantryItems: (items: PantryItemEntry[]) => void;
}

function toSyncError(error: unknown): ApiError {
  return isApiError(error)
    ? error
    : new ApiError({
        message: 'Falha ao sincronizar sua Despensa com o servidor.',
        kind: 'network',
      });
}

/**
 * Sincroniza a Despensa local com /api/v1/users/me/pantry de forma sequencial (FIFO),
 * preservando edições concorrentes durante o login e recuperando de falhas transitórias.
 */
export function usePantrySync({
  userId,
  pantryItems,
  replacePantryItems,
}: UsePantrySyncOptions) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<ApiError | null>(null);

  const syncedUserIdRef = useRef<number | null>(null);
  const dirtySinceAuthSyncRef = useRef(false);
  const needsFullReconcileRef = useRef(false);
  const activeOpsRef = useRef(0);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());

  const pantryItemsRef = useRef(pantryItems);
  pantryItemsRef.current = pantryItems;
  const replacePantryItemsRef = useRef(replacePantryItems);
  replacePantryItemsRef.current = replacePantryItems;

  const enqueueSyncOperation = useCallback(
    (operation: () => Promise<void>) => {
      activeOpsRef.current += 1;
      setIsSyncing(true);
      setSyncError(null);

      const nextPromise = syncChainRef.current.then(async () => {
        try {
          await operation();
          needsFullReconcileRef.current = false;
        } catch (error) {
          needsFullReconcileRef.current = true;
          setSyncError(toSyncError(error));
        } finally {
          activeOpsRef.current = Math.max(0, activeOpsRef.current - 1);
          if (activeOpsRef.current === 0) {
            setIsSyncing(false);
          }
        }
      });

      syncChainRef.current = nextPromise.catch(() => undefined);
    },
    []
  );

  useEffect(() => {
    if (userId === null) {
      syncedUserIdRef.current = null;
      dirtySinceAuthSyncRef.current = false;
      needsFullReconcileRef.current = false;
      activeOpsRef.current = 0;
      setIsSyncing(false);
      setSyncError(null);
      return;
    }

    if (syncedUserIdRef.current === userId) {
      return;
    }
    syncedUserIdRef.current = userId;
    dirtySinceAuthSyncRef.current = false;

    let cancelled = false;
    activeOpsRef.current += 1;
    setIsSyncing(true);
    setSyncError(null);

    const startupPromise = syncChainRef.current.then(async () => {
      try {
        const remotePantry = await rendePratoApi.listMyPantry();
        if (cancelled) {
          return;
        }

        if (dirtySinceAuthSyncRef.current) {
          if (pantryItemsRef.current.length > 0) {
            await rendePratoApi.upsertMyPantry({
              items: toPantryItemRequests(pantryItemsRef.current),
            });
          } else {
            await rendePratoApi.resetMyPantry();
          }
          return;
        }

        if (remotePantry.length > 0) {
          replacePantryItemsRef.current(
            toPantryItemEntries(remotePantry, pantryItemsRef.current)
          );
        } else if (pantryItemsRef.current.length > 0) {
          const uploaded = await rendePratoApi.upsertMyPantry({
            items: toPantryItemRequests(pantryItemsRef.current),
          });
          if (!cancelled && uploaded.length > 0 && !dirtySinceAuthSyncRef.current) {
            replacePantryItemsRef.current(
              toPantryItemEntries(uploaded, pantryItemsRef.current)
            );
          }
        }
        needsFullReconcileRef.current = false;
      } catch (error) {
        if (!cancelled) {
          needsFullReconcileRef.current = true;
          setSyncError(toSyncError(error));
        }
      } finally {
        activeOpsRef.current = Math.max(0, activeOpsRef.current - 1);
        if (!cancelled && activeOpsRef.current === 0) {
          setIsSyncing(false);
        }
      }
    });

    syncChainRef.current = startupPromise.catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const syncUpsert = useCallback(
    (entry: PantryItemEntry, currentSnapshotAfterMutation: PantryItemEntry[]) => {
      dirtySinceAuthSyncRef.current = true;
      if (userId === null) {
        return;
      }
      enqueueSyncOperation(async () => {
        if (needsFullReconcileRef.current) {
          await rendePratoApi.resetMyPantry();
          if (currentSnapshotAfterMutation.length > 0) {
            await rendePratoApi.upsertMyPantry({
              items: toPantryItemRequests(currentSnapshotAfterMutation),
            });
          }
          return;
        }
        await rendePratoApi.upsertMyPantry({
          items: [
            {
              foodId: entry.foodId,
              availableGrams: clampPantryGrams(entry.availableGrams),
            },
          ],
        });
      });
    },
    [userId, enqueueSyncOperation]
  );

  const syncRemove = useCallback(
    (foodId: number, currentSnapshotAfterMutation: PantryItemEntry[]) => {
      dirtySinceAuthSyncRef.current = true;
      if (userId === null) {
        return;
      }
      enqueueSyncOperation(async () => {
        if (needsFullReconcileRef.current) {
          await rendePratoApi.resetMyPantry();
          if (currentSnapshotAfterMutation.length > 0) {
            await rendePratoApi.upsertMyPantry({
              items: toPantryItemRequests(currentSnapshotAfterMutation),
            });
          }
          return;
        }
        await rendePratoApi.deleteMyPantryItem(foodId);
      });
    },
    [userId, enqueueSyncOperation]
  );

  const syncReset = useCallback(() => {
    dirtySinceAuthSyncRef.current = true;
    if (userId === null) {
      return;
    }
    enqueueSyncOperation(async () => {
      await rendePratoApi.resetMyPantry();
    });
  }, [userId, enqueueSyncOperation]);

  return {
    isSyncing,
    syncError,
    syncUpsert,
    syncRemove,
    syncReset,
  };
}
