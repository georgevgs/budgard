import { useEffect, useCallback, useRef } from 'react';
import { captureException } from '@/config/sentry';
import { useTranslation } from 'react-i18next';
import { offlineQueue, type QueuedMutation } from '@/constants/offlineQueue';
import { dataService } from '@/common/api/dataService';
import { useAuth } from '@/common/contexts/AuthContext';
import { useDataActions } from '@/common/contexts/DataContext';
import { toast } from '@/common/hooks/useToast';
import { isOfflineError } from '@/constants/offlineError';

// A permanently-failing mutation (validation, RLS, unknown type) is retried a
// few times to ride out a misclassified blip, then dropped so it can't block
// the rest of the queue forever.
const MAX_RETRIES = 5;

export const useOfflineSync = (): void => {
  const { t } = useTranslation();
  const { accessToken } = useAuth();
  const { refreshExpenses, refreshIncomes } = useDataActions();
  const isSyncing = useRef(false);

  const reportSync = useCallback(
    (successCount: number, failCount: number) => {
      if (successCount > 0) {
        toast({
          variant: 'success',
          title: t('offline.syncSuccess', { count: successCount }),
        });
        // Refresh to get server state (real ids replace optimistic temp rows).
        refreshExpenses().catch((err) => {
          captureException(err, {
            tags: { operation: 'refreshExpenses', context: 'afterOfflineSync' },
          });
        });
        refreshIncomes().catch((err) => {
          captureException(err, {
            tags: { operation: 'refreshIncomes', context: 'afterOfflineSync' },
          });
        });
      }

      if (failCount > 0) {
        toast({
          variant: 'destructive',
          title: t('offline.syncFailed', { count: failCount }),
        });
      }
    },
    [refreshExpenses, refreshIncomes, t],
  );

  const syncQueue = useCallback(async () => {
    if (isSyncing.current) {
      return;
    }
    if (!navigator.onLine) {
      return;
    }

    // Claimed before the first await. 'online', 'visibilitychange' and the
    // mount pass routinely fire together; checking the flag and only setting
    // it after reading the queue let two passes read the same entries and
    // replay every queued create twice.
    isSyncing.current = true;
    try {
      const { successCount, failCount } = await drainQueue();
      reportSync(successCount, failCount);
    } catch (error) {
      // An IndexedDB failure mid-pass. The queue is untouched past the last
      // removed entry, so the next trigger picks up where this one stopped.
      captureException(error, { tags: { operation: 'offlineSync' } });
    } finally {
      isSyncing.current = false;
    }
  }, [reportSync]);

  // Drain the queue when connectivity returns, when the app is foregrounded
  // (covers a server that recovered while the app sat in the background, where
  // no 'online' event fires), and once on mount.
  useEffect(() => {
    const handleOnline = (): void => {
      syncQueue();
    };

    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        syncQueue();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    syncQueue();

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncQueue]);

  // A refreshed token means the server is reachable again, even when no
  // 'online' event fired.
  useEffect(() => {
    syncQueue();
  }, [accessToken, syncQueue]);
};

type SyncOutcome = { successCount: number; failCount: number };

// Replays the queue in id order and stops the pass on the first failure, so
// dependent mutations can't run out of order.
const drainQueue = async (): Promise<SyncOutcome> => {
  const mutations = await offlineQueue.getAll();
  let successCount = 0;
  let failCount = 0;

  for (const mutation of mutations) {
    try {
      await applyMutation(mutation);
      await offlineQueue.remove(mutation.id);
      successCount++;
    } catch (error) {
      // Still offline / server still unreachable — keep the change untouched
      // and retry on the next trigger. Don't count it against the retry cap.
      if (isOfflineError(error)) {
        break;
      }

      // Permanent failure: count a retry, and drop it once it's clearly poison.
      const retries = (mutation.retries ?? 0) + 1;
      captureException(error, {
        tags: { operation: 'offlineSync', mutationType: mutation.type },
        extra: { retries },
      });

      if (retries >= MAX_RETRIES) {
        await offlineQueue.remove(mutation.id);
      } else {
        await offlineQueue.update(mutation.id, { retries });
      }
      failCount++;
      break;
    }
  }

  return { successCount, failCount };
};

const applyMutation = async (mutation: QueuedMutation): Promise<void> => {
  const queuedType: string = mutation.type;
  switch (mutation.type) {
    case 'createExpense': {
      // __tempId is local-only metadata used to coalesce offline create+edit/delete
      // chains; the server does not know about it.
      const { __tempId: _tempId, ...fields } = mutation.payload;
      await dataService.createExpense(fields, readOwnerId(fields));
      break;
    }
    case 'updateExpense':
      await dataService.updateExpense(mutation.payload, mutation.payload.id);
      break;
    case 'deleteExpense':
      await dataService.deleteExpense(mutation.payload.id);
      break;
    case 'createIncome': {
      const { __tempId: _tempId, ...fields } = mutation.payload;
      await dataService.createIncome(fields, readOwnerId(fields));
      break;
    }
    case 'updateIncome':
      await dataService.updateIncome(mutation.payload, mutation.payload.id);
      break;
    case 'deleteIncome':
      await dataService.deleteIncome(mutation.payload.id);
      break;
    default: {
      // Exhaustiveness guard: a stale entry of an unknown type must fail loudly
      // (then be retried/dropped), never be silently treated as synced.
      throwUnknownMutation(mutation, queuedType);
    }
  }
};

const readOwnerId = (payload: { user_id?: string }): string => {
  if (typeof payload.user_id !== 'string' || payload.user_id === '') {
    throw new Error('Offline mutation is missing its financial space');
  }

  return payload.user_id;
};

const throwUnknownMutation = (_mutation: never, queuedType: string): never => {
  throw new Error(`Unknown offline mutation type: ${queuedType}`);
};
