type AnalyticsReadiness = {
  isInitialized: boolean;
  isHistoryLoaded: boolean;
  isPro: boolean;
};

// Free analytics is deliberately bounded to the primary recent window. Pro
// charts promise full history, so they may not render a partial answer while
// older months are still arriving.
export const isAnalyticsReady = ({
  isInitialized,
  isHistoryLoaded,
  isPro,
}: AnalyticsReadiness): boolean => {
  if (!isInitialized) {
    return false;
  }
  if (!isPro) {
    return true;
  }

  return isHistoryLoaded;
};
