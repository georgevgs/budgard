import { captureException } from '@/config/sentry';
import { dataService } from '@/common/api/dataService';
import type { DataSession } from '@/common/hooks/data/dataSession';
import type { HistoryStatus } from '@/common/hooks/data/dataReducer';
import {
  mergeUniqueById,
  isAbortError,
  isExpiredJwtError,
} from '@/common/contexts/dataContextHelpers';
import { getRecentCutoff } from '@/constants/dataCache';

export const loadHistory = async (session: DataSession): Promise<void> => {
  if (!session.isActive) {
    return;
  }
  session.isHistoryRequested = true;
  if ('ready' === session.historyStatus) {
    return;
  }
  if (session.historyLoad) {
    return session.historyLoad;
  }
  publishHistoryStatus(session, 'loading');
  session.historyController?.abort();
  const controller = new AbortController();
  session.historyController = controller;
  const promise = fetchHistoryTopUp(session, controller.signal).finally(() => {
    // A cancelled load can settle after foregrounding has started another.
    if (session.historyLoad === promise) {
      session.historyLoad = null;
    }
  });
  session.historyLoad = promise;

  return promise;
};

const fetchHistoryTopUp = async (
  session: DataSession,
  signal: AbortSignal,
): Promise<void> => {
  const { userId, setters } = session;
  const recentCutoff = getRecentCutoff();
  try {
    const [expenses, incomes] = await Promise.all([
      dataService.getExpenses(userId, signal, undefined, recentCutoff),
      dataService.getIncomes(userId, signal, undefined, recentCutoff),
    ]);
    if (signal.aborted) {
      return;
    }
    // Concurrent mutations may already have inserted some of these rows.
    setters.setExpenses((prev) => mergeUniqueById(prev, expenses));
    setters.setIncomes((prev) => mergeUniqueById(prev, incomes));
    publishHistoryStatus(session, 'ready');
  } catch (error) {
    if (signal.aborted || isAbortError(error) || isExpiredJwtError(error)) {
      return;
    }
    // Let screens leave their loading state without claiming the tail is empty.
    publishHistoryStatus(session, 'error');
    captureException(error, { tags: { context: 'fetchOlderTransactions' } });
  }
};

const publishHistoryStatus = (
  session: DataSession,
  status: HistoryStatus,
): void => {
  session.historyStatus = status;
  session.setters.setHistoryStatus(status);
};
