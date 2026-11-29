import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/common/components/common/PageHeader';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { PlanOverviewCard } from '@/pages/plan/components/PlanOverviewCard';
import { MonthlyDecisionCard } from '@/pages/plan/components/MonthlyDecisionCard';
import { PlanDetails } from '@/pages/plan/components/PlanDetails';
import { PlanTimeline } from '@/pages/plan/components/PlanTimeline';
import {
  useDataConfig,
  useIncomesData,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { useQuickAdd } from '@/common/contexts/QuickAddContext';
import { useBudgetOps } from '@/common/hooks/dataOps/useBudgetOps';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useMoneyTimeline } from '@/pages/plan/hooks/useMoneyTimeline';
import type { TimelineRange } from '@/pages/plan/utils/moneyTimeline';
import { useMonthlyPosition } from '@/common/hooks/useMonthlyPosition';
import { getMonthlyAmount } from '@/constants/recurring';
import { formatCurrency } from '@/constants/utils';

const PlanView = () => {
  const { t } = useTranslation();
  const config = useDataConfig();
  const incomes = useIncomesData();
  const { recurringExpenses, recurringIncomes } = useRecurringData();
  const { handleBudgetUpdate } = useBudgetOps();
  const { optimisticExpenses } = useQuickAdd();
  const [areDetailsOpen, setDetailsOpen] = useState(false);
  // The month is the window the budget is kept in, so it is the one the screen
  // opens on. The rolling 30 days stays a tap away for "what is coming after
  // this month closes".
  const [timelineRange, setTimelineRange] = useState<TimelineRange>('month');
  const now = useCurrentDate();
  const monthly = useMonthlyPosition(optimisticExpenses, now);
  const transactions = useMemo(
    () => [...optimisticExpenses, ...incomes],
    [optimisticExpenses, incomes],
  );
  const { timeline, hasSchedules } = useMoneyTimeline({
    recurringExpenses,
    recurringIncomes,
    transactions,
    range: timelineRange,
    now,
  });
  const recurring = summarizeRecurring(recurringExpenses);
  const isLoading = !config.isInitialized || !config.isSecondaryLoaded;
  const showSkeleton = useDelayedLoading(isLoading);

  if (isLoading) {
    return renderLoading(showSkeleton);
  }

  return (
    <div className="page-shell">
      <PageHeader title={t('plan.title')} />
      <MonthlyDecisionCard
        decision={monthly.position}
        monthlyBudget={config.monthlyBudget}
        currency={config.defaultCurrency}
        onOpenDetails={() => setDetailsOpen(true)}
        onShowCommitted={() => setTimelineRange('month')}
      />
      <PlanTimeline
        timeline={timeline}
        hasSchedules={hasSchedules}
        currency={config.defaultCurrency}
        onRangeChange={setTimelineRange}
      />
      <PlanDetails
        isOpen={areDetailsOpen}
        monthlyBudget={config.monthlyBudget}
        monthlySpent={monthly.position.spent}
        monthlyLeft={monthly.position.available}
        currency={config.defaultCurrency}
        onOpenChange={setDetailsOpen}
        onBudgetUpdate={handleBudgetUpdate}
      />
      <div className="surface-card-flush mt-8">
        <PlanOverviewCard
          title={t('plan.recurring.title')}
          value={resolveValueOrNull(
            recurring.count,
            formatCurrency(recurring.monthly, config.defaultCurrency),
          )}
          description={t('plan.recurring.description', {
            count: recurring.count,
          })}
          setupLabel={t('plan.tools.setUp')}
          path="/recurring"
          emoji="🗓️"
        />
      </div>
    </div>
  );
};

export default PlanView;

const resolveValueOrNull = (count: number, value: string): string | null => {
  if (0 === count) {
    return null;
  }

  return value;
};

const summarizeRecurring = (
  recurringExpenses: ReturnType<typeof useRecurringData>['recurringExpenses'],
) => {
  const active = recurringExpenses.filter((item) => item.active);

  return {
    monthly: active.reduce((sum, item) => sum + getMonthlyAmount(item), 0),
    count: active.length,
  };
};

const renderLoading = (showSkeleton: boolean) => {
  if (!showSkeleton) {
    return null;
  }

  return <TransactionsLoading />;
};
