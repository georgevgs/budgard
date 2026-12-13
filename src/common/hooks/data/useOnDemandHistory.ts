import { useEffect } from 'react';
import { useDataActions, useDataConfig } from '@/common/contexts/DataContext';

// Full transaction history is intentionally absent from the boot path. A
// screen opts in only when its current state can reach beyond the recent
// window; the data layer deduplicates concurrent requests across consumers.
// Only an idle status starts a request, so a failure waits for an explicit
// retry instead of looping through this effect.
export const useOnDemandHistory = (required: boolean): void => {
  const { loadHistory } = useDataActions();
  const { isInitialized, historyStatus } = useDataConfig();

  useEffect(() => {
    if (required && isInitialized && 'idle' === historyStatus) {
      void loadHistory();
    }
  }, [required, isInitialized, historyStatus, loadHistory]);
};
