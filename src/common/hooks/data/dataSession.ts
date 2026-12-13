import type {
  DataAction,
  DataSetters,
  HistoryStatus,
} from '@/common/hooks/data/dataReducer';
import type { TranslateFunction } from '@/constants/translate';
import type { useToast } from '@/common/hooks/useToast';
import type { LocalWriteLog } from '@/common/hooks/data/localWrites';
import { hasDataSnapshot } from '@/constants/dataCache';
import type {
  OnDemandDomain,
  OnDemandRequest,
} from '@/common/hooks/data/dataOptional';

type DataFeedback = {
  t: TranslateFunction;
  toast: ReturnType<typeof useToast>['toast'];
};

// Each boot owns its request state. Disposing a session invalidates even
// responses from services that settle after their signal was aborted.
export type DataSession = {
  userId: string;
  setters: DataSetters;
  dispatch: (action: DataAction) => void;
  getFeedback: () => DataFeedback;
  localWrites: LocalWriteLog;
  isActive: boolean;
  controller: AbortController | null;
  isFetching: boolean;
  fetchPromise: Promise<void> | null;
  optionalRequests: Map<OnDemandDomain, OnDemandRequest>;
  lastFetchAt: number;
  wasAborted: boolean;
  isHydratedFromCache: boolean;
  historyStatus: HistoryStatus;
  isHistoryRequested: boolean;
  historyController: AbortController | null;
  historyLoad: Promise<void> | null;
};

export const createDataSession = (
  userId: string,
  setters: DataSetters,
  dispatch: (action: DataAction) => void,
  getFeedback: () => DataFeedback,
  localWrites: LocalWriteLog,
): DataSession => ({
  userId,
  setters,
  dispatch,
  getFeedback,
  localWrites,
  isActive: true,
  controller: null,
  isFetching: false,
  fetchPromise: null,
  optionalRequests: new Map(),
  lastFetchAt: 0,
  wasAborted: false,
  isHydratedFromCache: hasDataSnapshot(userId),
  historyStatus: 'idle',
  isHistoryRequested: false,
  historyController: null,
  historyLoad: null,
});

export const abortDataSession = (session: DataSession): void => {
  if (session.isFetching) {
    session.wasAborted = true;
  }
  session.controller?.abort();
  session.fetchPromise = null;
  for (const request of session.optionalRequests.values()) {
    request.controller?.abort();
    request.promise = null;
  }
  session.historyController?.abort();
  session.historyLoad = null;
};

export const disposeDataSession = (session: DataSession): void => {
  session.isActive = false;
  abortDataSession(session);
};
