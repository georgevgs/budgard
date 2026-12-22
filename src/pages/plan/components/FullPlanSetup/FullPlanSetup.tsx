import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useCategoriesData,
  useDataConfig,
  usePlanBooksOrNull,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import { useProGate } from '@/common/hooks/useProGate';
import { todayIso } from '@/constants/dates';
import { toMinorUnits } from '@/constants/money';
import { getMonthlyAmount } from '@/constants/recurring';
import PlanActionRow from '@/pages/plan/components/PlanActionRow/PlanActionRow';
import { buildStarterPlan } from '@/pages/plan/utils/starterPlan';

// One tap builds a plan from the budget and bills already in the app. Coming
// back to a plan that was switched off keeps it as it was.
const FullPlanSetup = () => {
  const { t } = useTranslation();
  const books = usePlanBooksOrNull();
  const config = useDataConfig();
  const { recurringExpenses, recurringIncomes } = useRecurringData();
  const { expenseCategories } = useCategoriesData();
  const { handlePlanStart, handlePlanUpdate } = usePlanOps();
  const { allow } = useProGate();
  const [isStarting, setStarting] = useState(false);

  const startNew = () => {
    const currency = config.defaultCurrency;
    const expectedIncome = recurringIncomes
      .filter((income) => income.active)
      .reduce((total, income) => total + getMonthlyAmount(income), 0);

    return handlePlanStart(
      currency,
      buildStarterPlan({
        monthlyTotal: toMinorUnits(
          config.monthlyBudget ?? expectedIncome,
          currency,
        ),
        savingsPct: config.defaultSavingsPct,
        recurringExpenses,
        categories: expenseCategories,
        currency,
        startsOn: todayIso(),
        t,
      }),
    );
  };

  const start = async () => {
    setStarting(true);
    try {
      if (null !== books) {
        await handlePlanUpdate({ is_enabled: true });
      } else if (allow('fullPlan')) {
        await startNew();
      }
    } catch {
      // The runner already showed the error with its retry.
    }
    setStarting(false);
  };

  return (
    <PlanActionRow
      title={t('fullPlan.setup.title')}
      description={t('fullPlan.setup.description')}
      emoji="📊"
      isDisabled={isStarting}
      onSelect={() => void start()}
    />
  );
};

export default FullPlanSetup;
