import { captureException } from '@/config/sentry';
import { dataService } from '@/common/api/dataService';
import type { DataSession } from '@/common/hooks/data/dataSession';
import {
  keepPendingWrites,
  replaceRecentWindow,
  isAbortError,
  isExpiredJwtError,
} from '@/common/contexts/dataContextHelpers';
import { withLocalWrites } from '@/common/hooks/data/localWrites';
import { readPendingWrites } from '@/constants/offlineQueue';
import { getRecentCutoff } from '@/constants/dataCache';
import { fetchDeferredData } from '@/common/hooks/data/dataDeferred';
import { refreshOptionalData } from '@/common/hooks/data/dataOptional';
import { syncPlanSnapshots } from '@/common/hooks/data/dataPlanSnapshots';
import { fetchSupportingData } from '@/common/hooks/data/dataSupporting';

export const fetchData = (
  session: DataSession,
  isForced = false,
): Promise<void> => {
  if (!session.isActive) {
    return Promise.resolve();
  }
  if (!isForced && session.fetchPromise) {
    return session.fetchPromise;
  }
  const promise = performFetch(session, isForced).finally(() => {
    if (session.fetchPromise === promise) {
      session.fetchPromise = null;
    }
  });
  session.fetchPromise = promise;

  return promise;
};

const performFetch = async (
  session: DataSession,
  isForced: boolean,
): Promise<void> => {
  session.controller?.abort();
  const controller = new AbortController();
  session.controller = controller;
  session.isFetching = true;
  session.setters.setHasBootLoadError(false);
  const recentCutoff = getRecentCutoff();
  const isFullRead = isForced && 'ready' === session.historyStatus;
  const sinceDate = readWindowStart(isFullRead, recentCutoff);

  const deferred = fetchDeferredData(session, controller.signal).catch(
    (error) => {
      if (false === controller.signal.aborted) {
        handleFetchError(error, session);
      }

      return null;
    },
  );
  const supporting = fetchSupportingData(session, controller.signal).catch(
    (error) => {
      if (!controller.signal.aborted) {
        handleFetchError(error, session);
      }
    },
  );
  let optional = Promise.resolve();
  if (isForced) {
    optional = refreshOptionalData(session).catch((error) => {
      if (!controller.signal.aborted) {
        handleFetchError(error, session);
      }
    });
  }

  const writeMark = session.localWrites.mark();
  try {
    const { expenses, incomes, ...values } = await fetchEssentialData(
      session.userId,
      controller.signal,
      sinceDate,
      session.hasPlan,
    );
    session.hasPlan = null !== values.planBooks;
    const pending = await readPendingWrites();
    if (controller.signal.aborted) {
      return;
    }
    session.dispatch({ type: 'applyPrimary', values });
    if ('ready' === session.historyStatus && undefined !== sinceDate) {
      // Preserve the older tail, but allow server deletions in the recent
      // window to disappear. A merge alone would resurrect those rows.
      session.setters.setExpenses((prev) =>
        keepPendingWrites(
          prev,
          replaceRecentWindow(prev, expenses, recentCutoff),
          withLocalWrites(
            pending,
            session.localWrites.idsSince(writeMark),
            prev,
          ),
        ),
      );
      session.setters.setIncomes((prev) =>
        keepPendingWrites(
          prev,
          replaceRecentWindow(prev, incomes, recentCutoff),
          withLocalWrites(
            pending,
            session.localWrites.idsSince(writeMark),
            prev,
          ),
        ),
      );
    } else {
      session.setters.setExpenses((prev) =>
        keepPendingWrites(
          prev,
          expenses,
          withLocalWrites(
            pending,
            session.localWrites.idsSince(writeMark),
            prev,
          ),
        ),
      );
      session.setters.setIncomes((prev) =>
        keepPendingWrites(
          prev,
          incomes,
          withLocalWrites(
            pending,
            session.localWrites.idsSince(writeMark),
            prev,
          ),
        ),
      );
    }
    session.isHydratedFromCache = false;
    session.lastFetchAt = Date.now();
    session.wasAborted = false;
    const recurringIncomes = await deferred;
    if (null !== recurringIncomes && false === controller.signal.aborted) {
      await syncPlanSnapshots(session, values.planBooks, {
        expenses,
        incomes,
        recurringIncomes,
        recurringExpenses: values.recurringExpenses,
        categories: values.categories,
      });
    }
  } catch (error) {
    if (controller.signal.aborted) {
      return;
    }
    handleFetchError(error, session, 0 === session.lastFetchAt);
  } finally {
    await Promise.all([deferred, supporting, optional]);
    if (session.controller === controller) {
      session.isFetching = false;
    }
  }
};

const readWindowStart = (
  isFullRead: boolean,
  recentCutoff: string,
): string | undefined => {
  if (isFullRead) {
    return undefined;
  } else {
    return recentCutoff;
  }
};

// What the first authenticated screen is made of, and nothing else. Every
// request here is one the dashboard cannot draw without, so they are awaited
// together and committed in one go. Other summaries load independently;
// data used only by a form or settings screen loads on demand.
const fetchEssentialData = async (
  userId: string,
  signal: AbortSignal,
  recentCutoff: string | undefined,
  isPlanExpected: boolean,
) => {
  const [categories, expenses, incomes, recurringExpenses, budget, planBooks] =
    await Promise.all([
      dataService.getCategories(userId, signal),
      dataService.getExpenses(userId, signal, recentCutoff),
      dataService.getIncomes(userId, signal, recentCutoff),
      dataService.getRecurringExpenses(userId, signal),
      dataService.getBudget(userId, signal),
      dataService.getPlanBooksOrNull(userId, signal, isPlanExpected),
    ]);

  return {
    categories,
    expenses,
    incomes,
    recurringExpenses,
    planBooks,
    monthlyBudget: budget?.monthly_amount ?? null,
    defaultCurrency: budget?.default_currency ?? 'EUR',
    defaultSavingsPct: budget?.default_savings_pct ?? null,
    isInitialized: true,
    hasBootLoadError: false,
  };
};

const handleFetchError = (
  error: unknown,
  session: DataSession,
  isBootRead = false,
): void => {
  if (isAbortError(error)) {
    session.wasAborted = true;

    return;
  }
  if (isExpiredJwtError(error)) {
    return;
  }
  captureException(error, { tags: { context: 'fetchData' } });
  console.error('Failed to load data:', error);
  // A failed boot refresh leaves the hydrated view usable. Later failures
  // surface normally once fresh server data has replaced the snapshot.
  if (session.isHydratedFromCache) {
    return;
  }
  // With nothing on screen yet, the page itself shows the failure and its
  // retry, see BootLoadError.
  if (isBootRead) {
    session.setters.setHasBootLoadError(true);
  } else {
    showLoadFailedToast(session);
  }
};

const showLoadFailedToast = (session: DataSession): void => {
  const { t, toast } = session.getFeedback();
  toast({
    title: t('common.loadDataFailed'),
    description: t('common.loadDataHint'),
    variant: 'destructive',
    action: {
      label: t('common.tryAgain'),
      onClick: () => {
        void fetchData(session, true);
      },
    },
  });
};
