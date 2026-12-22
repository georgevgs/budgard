import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useQuickAdd } from '@/common/contexts/QuickAddContext';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { usePlanMonthOrNull } from '@/common/hooks/usePlanMonth';
import FullPlan from '@/pages/plan/components/FullPlan/FullPlan';
import SimplePlan from '@/pages/plan/components/SimplePlan/SimplePlan';

// The full plan answers for the whole income, the simple budget for one
// monthly figure. Each has a screen of its own.
const PlanView = () => {
  const { isInitialized, isSecondaryLoaded } = useDataConfig();
  const { optimisticExpenses } = useQuickAdd();
  const now = useCurrentDate();
  const active = usePlanMonthOrNull(optimisticExpenses, now);
  const isLoading = false === isInitialized || false === isSecondaryLoaded;
  const isSkeletonVisible = useDelayedLoading(isLoading);

  if (isLoading) {
    return <PlanLoading isVisible={isSkeletonVisible} />;
  } else if (null === active) {
    return <SimplePlan expenses={optimisticExpenses} now={now} />;
  } else {
    return <FullPlan active={active} now={now} />;
  }
};

export default PlanView;

const PlanLoading = ({ isVisible }: { isVisible: boolean }) => {
  if (isVisible) {
    return <TransactionsLoading />;
  } else {
    return null;
  }
};
