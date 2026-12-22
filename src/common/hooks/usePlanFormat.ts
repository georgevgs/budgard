import { useCallback } from 'react';
import { useDataConfig } from '@/common/contexts/DataContext';
import { fromMinorUnits } from '@/constants/money';
import { formatShortCurrency } from '@/constants/utils';

export type PlanFormat = (minor: number) => string;

// Stored minor units belong to the plan's currency, the symbol follows the
// user's setting like everywhere else.
export const usePlanFormat = (planCurrency: string): PlanFormat => {
  const { defaultCurrency } = useDataConfig();

  return useCallback(
    (minor) =>
      formatShortCurrency(fromMinorUnits(minor, planCurrency), defaultCurrency),
    [defaultCurrency, planCurrency],
  );
};
