import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/common/hooks/useToast';
import type { DataAction, DataSetters } from '@/common/hooks/data/dataReducer';
import {
  createDataSession,
  abortDataSession,
  disposeDataSession,
  type DataSession,
} from '@/common/hooks/data/dataSession';
import type { LocalWriteLog } from '@/common/hooks/data/localWrites';
import { fetchData } from '@/common/hooks/data/dataFetch';
import { loadHistory } from '@/common/hooks/data/dataHistory';
import { refreshTransactions } from '@/common/hooks/data/dataRefresh';
import {
  loadOptionalData,
  DATA_FRESH_MS,
  type OnDemandDomain,
} from '@/common/hooks/data/dataOptional';
import { clearDataSnapshot } from '@/constants/dataCache';

// The mutable session stays in this hook. Helpers receive it only from
// effects or action callbacks; no ref is read or passed to a helper in render.
export const useDataLifecycle = (
  userId: string,
  isAuthLoading: boolean,
  setters: DataSetters,
  dispatch: (action: DataAction) => void,
  writeLog: LocalWriteLog,
  accessToken: string,
) => {
  const { t } = useTranslation();
  const { toast } = useToast();
  const feedbackRef = useRef({ t, toast });
  const sessionRef = useRef<DataSession | null>(null);

  useEffect(() => {
    feedbackRef.current = { t, toast };
  });

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }
    if ('' === userId) {
      clearDataSnapshot();

      return;
    }
    const session = createDataSession(
      userId,
      setters,
      dispatch,
      () => feedbackRef.current,
      writeLog,
    );
    sessionRef.current = session;
    void fetchData(session);

    return () => {
      disposeDataSession(session);
      sessionRef.current = null;
    };
  }, [isAuthLoading, userId, setters, dispatch, writeLog]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (sessionRef.current) {
        handleVisibilityChange(sessionRef.current);
      }
    };
    const onOnline = () => {
      if (null !== sessionRef.current) {
        refetchWhenStale(sessionRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (null !== sessionRef.current) {
      refetchWhenStale(sessionRef.current);
    }
  }, [accessToken]);

  return useMemo(
    () => ({
      refreshData: () =>
        runForUser(sessionRef, userId, (session) => fetchData(session, true)),
      loadOptionalData: (domain: OnDemandDomain, isForced = false) =>
        runForUser(sessionRef, userId, (session) =>
          loadOptionalData(session, domain, isForced),
        ),
      loadHistory: () => runForUser(sessionRef, userId, loadHistory),
      refreshExpenses: () =>
        runForUser(sessionRef, userId, (session) =>
          refreshTransactions(session, 'expenses'),
        ),
      refreshIncomes: () =>
        runForUser(sessionRef, userId, (session) =>
          refreshTransactions(session, 'incomes'),
        ),
    }),
    [userId],
  );
};

const runForUser = async (
  sessionRef: { current: DataSession | null },
  userId: string,
  run: (session: DataSession) => Promise<void>,
): Promise<void> => {
  // Cached screens can request history in a child effect before the parent's
  // boot effect. Let that commit finish before looking up its session.
  await Promise.resolve();
  const session = sessionRef.current;
  if (null !== session && userId === session.userId) {
    await run(session);
  }
};

const handleVisibilityChange = (session: DataSession): void => {
  if (document.visibilityState === 'hidden') {
    // Own the cancellation before iOS freezes the PWA's network requests.
    abortDataSession(session);

    return;
  }
  refetchWhenStale(session);
  if (session.isHistoryRequested && 'ready' !== session.historyStatus) {
    void loadHistory(session);
  }
};

const refetchWhenStale = (session: DataSession): void => {
  if (session.wasAborted || Date.now() - session.lastFetchAt >= DATA_FRESH_MS) {
    void fetchData(session);
  }
};
