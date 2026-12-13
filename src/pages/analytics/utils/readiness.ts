import type { HistoryStatus } from '@/common/hooks/data/dataReducer';

export type AnalyticsPhase = 'loading' | 'ready' | 'error';

type AnalyticsReadiness = {
  isInitialized: boolean;
  historyStatus: HistoryStatus;
  isPro: boolean;
};

// Free analytics is deliberately bounded to the primary recent window. Pro
// charts promise full history, so they may not render a partial answer while
// older months are arriving or after their request failed.
export const getAnalyticsPhase = ({
  isInitialized,
  historyStatus,
  isPro,
}: AnalyticsReadiness): AnalyticsPhase => {
  if (false === isInitialized) {
    return 'loading';
  } else if (false === isPro || 'ready' === historyStatus) {
    return 'ready';
  } else if ('error' === historyStatus) {
    return 'error';
  } else {
    return 'loading';
  }
};
