import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useDataActions, useDataConfig } from '@/common/contexts/DataContext';
import { dataService } from '@/common/api/dataService';
import { setScalarOptimistic } from '@/common/hooks/dataOps/helpers';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import { useAuth } from '@/common/contexts/AuthContext';
import { trackProductEvent } from '@/common/api/productEventService';

export const useBudgetOps = () => {
  const { userId } = useAuth();
  const { monthlyBudget } = useDataConfig();
  const { setMonthlyBudget } = useDataActions();
  const { t } = useTranslation();
  const runMutation = useMutationRunner();

  return useMemo(() => {
    // The headline budget is a scalar and does not buzz — the figure changing
    // on screen is the confirmation.
    const handleBudgetUpdate = async (amount: number): Promise<void> => {
      await runMutation({
        operation: 'upsertBudget',
        errorMessage: t('budget.toasts.updateFailed'),
        successHaptic: 'none',
        optimistic: () =>
          setScalarOptimistic(setMonthlyBudget, monthlyBudget, amount),
        perform: () => dataService.upsertBudget(amount, userId),
      });
      trackProductEvent({ name: 'monthly_budget_saved' });
    };

    return { handleBudgetUpdate };
  }, [userId, monthlyBudget, setMonthlyBudget, runMutation, t]);
};
