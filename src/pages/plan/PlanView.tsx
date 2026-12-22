import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/common/components/common/PageHeader';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { PlanOverviewCard } from '@/pages/plan/components/PlanOverviewCard';
import { MonthlyDecisionCard } from '@/pages/plan/components/MonthlyDecisionCard';
import FullPlan from '@/pages/plan/components/FullPlan/FullPlan';
import FullPlanSetup from '@/pages/plan/components/FullPlanSetup/FullPlanSetup';
import PlanActionRow from '@/pages/plan/components/PlanActionRow/PlanActionRow';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import {
  usePlanMonthOrNull,
  type ActivePlan,
} from '@/common/hooks/usePlanMonth';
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
  const active = usePlanMonthOrNull(optimisticExpenses, now);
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
      <PlanLead active={active} now={now}>
        <MonthlyDecisionCard
          decision={monthly.position}
          monthlyBudget={config.monthlyBudget}
          currency={config.defaultCurrency}
          onOpenDetails={() => setDetailsOpen(true)}
          onShowCommitted={() => setTimelineRange('month')}
        />
      </PlanLead>
      <PlanTimeline
        timeline={timeline}
        hasSchedules={hasSchedules}
        currency={config.defaultCurrency}
        onRangeChange={setTimelineRange}
      />
      <SimpleOnly isVisible={null === active}>
        <PlanDetails
          isOpen={areDetailsOpen}
          monthlyBudget={config.monthlyBudget}
          monthlySpent={monthly.position.spent}
          monthlyLeft={monthly.position.available}
          currency={config.defaultCurrency}
          onOpenChange={setDetailsOpen}
          onBudgetUpdate={handleBudgetUpdate}
        />
      </SimpleOnly>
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
        <PlanModeRow active={active} />
      </div>
    </div>
  );
};

export default PlanView;

// The full plan answers for the whole income, the simple budget for one
// monthly figure. Only one of them leads the screen.
const PlanLead = ({
  active,
  now,
  children,
}: {
  active: ActivePlan | null;
  now: Date;
  children: ReactNode;
}) => {
  if (null === active) {
    return children;
  } else {
    return <FullPlan active={active} now={now} />;
  }
};

// The monthly figure and the category caps belong to the simple budget.
const SimpleOnly = ({
  isVisible,
  children,
}: {
  isVisible: boolean;
  children: ReactNode;
}) => {
  if (isVisible) {
    return children;
  } else {
    return null;
  }
};

const PlanModeRow = ({ active }: { active: ActivePlan | null }) => {
  const { t } = useTranslation();
  const { handlePlanUpdate } = usePlanOps();

  if (null === active) {
    return <FullPlanSetup />;
  } else {
    return (
      <PlanActionRow
        title={t('fullPlan.simple.title')}
        description={t('fullPlan.simple.description')}
        emoji="🧾"
        isDisabled={false}
        onSelect={() =>
          void handlePlanUpdate({ is_enabled: false }).catch(() => undefined)
        }
      />
    );
  }
};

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
