import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/common/components/common/PageHeader';
import { PlanOverviewCard } from '@/pages/plan/components/PlanOverviewCard';
import { MonthlyDecisionCard } from '@/pages/plan/components/MonthlyDecisionCard';
import FullPlanSetup from '@/pages/plan/components/FullPlanSetup/FullPlanSetup';
import { PlanDetails } from '@/pages/plan/components/PlanDetails';
import { PlanTimeline } from '@/pages/plan/components/PlanTimeline';
import {
  useDataConfig,
  useIncomesData,
  usePlanBooksOrNull,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { useBudgetOps } from '@/common/hooks/dataOps/useBudgetOps';
import { useMoneyTimeline } from '@/pages/plan/hooks/useMoneyTimeline';
import type { TimelineRange } from '@/pages/plan/utils/moneyTimeline';
import { useMonthlyPosition } from '@/common/hooks/useMonthlyPosition';
import { getMonthlyAmount } from '@/constants/recurring';
import { formatCurrency } from '@/constants/utils';
import type { Expense } from '@/types/Expense';

type SimplePlanProps = {
  expenses: Expense[];
  now: Date;
};

// The simple budget: one monthly figure and its category caps.
const SimplePlan = ({ expenses, now }: SimplePlanProps) => {
  const { t } = useTranslation();
  const config = useDataConfig();
  const incomes = useIncomesData();
  const hasPlanBefore = null !== usePlanBooksOrNull();
  const { recurringExpenses, recurringIncomes } = useRecurringData();
  const { handleBudgetUpdate } = useBudgetOps();
  const [areDetailsOpen, setDetailsOpen] = useState(false);
  // The month is the window the budget is kept in, so it is the one the screen
  // opens on. The rolling 30 days stays a tap away for "what is coming after
  // this month closes".
  const [timelineRange, setTimelineRange] = useState<TimelineRange>('month');
  const monthly = useMonthlyPosition(expenses, now);
  const transactions = useMemo(
    () => [...expenses, ...incomes],
    [expenses, incomes],
  );
  const { timeline, hasSchedules } = useMoneyTimeline({
    recurringExpenses,
    recurringIncomes,
    transactions,
    range: timelineRange,
    now,
  });
  const recurring = summarizeRecurring(recurringExpenses);

  return (
    <div className="page-shell">
      <PageHeader title={t('plan.title')} />
      <FirstPlan isVisible={false === hasPlanBefore} />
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
      <div className="surface-card-flush mt-8 divide-y divide-border/40">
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
        <PlanBefore isVisible={hasPlanBefore} />
      </div>
    </div>
  );
};

export default SimplePlan;

// Whoever never had a plan meets the setup first, not under everything else.
const FirstPlan = ({ isVisible }: { isVisible: boolean }) => {
  if (isVisible) {
    return (
      <div className="surface-card-flush mt-6">
        <FullPlanSetup />
      </div>
    );
  } else {
    return null;
  }
};

const PlanBefore = ({ isVisible }: { isVisible: boolean }) => {
  if (isVisible) {
    return <FullPlanSetup />;
  } else {
    return null;
  }
};

const resolveValueOrNull = (count: number, value: string): string | null => {
  if (0 === count) {
    return null;
  } else {
    return value;
  }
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
