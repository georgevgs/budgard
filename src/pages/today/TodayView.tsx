import { format } from 'date-fns';
import { TodayGrid } from '@/pages/today/components/TodayGrid';
import { TodayHeader } from '@/pages/today/components/TodayHeader';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useQuickAdd } from '@/common/contexts/QuickAddContext';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { useExpenseAlerts } from '@/pages/today/hooks/useExpenseAlerts';
import { useTodayGuidance } from '@/pages/today/hooks/useTodayGuidance';

// The home screen: what is safe to spend, what is about to leave the account,
// then what already happened.
const TodayView = () => {
  const { isInitialized, monthlyBudget } = useDataConfig();
  const { optimisticExpenses } = useQuickAdd();
  const dateLocale = useDateLocale();
  const now = useCurrentDate();
  const guidance = useTodayGuidance(optimisticExpenses, now);
  const isLoading = false === isInitialized;
  const showSkeleton = useDelayedLoading(isLoading);
  const currentMonth = format(now, 'yyyy-MM');

  // Today is the tab that is always mounted, so the budget and per-category
  // threshold alerts hang off it. It only ever shows the current month, hence
  // selectedMonth === currentMonth.
  useExpenseAlerts({
    selectedMonth: currentMonth,
    currentMonth,
    monthlyTotal: guidance.budgetSpent,
  });

  if (isLoading) {
    return renderLoading(showSkeleton);
  }

  return (
    <div className="page-shell">
      <TodayHeader
        greeting={guidance.greeting}
        dateLabel={format(now, 'EEEE, d LLLL', { locale: dateLocale })}
      />
      <TodayGrid guidance={guidance} monthlyBudget={monthlyBudget} />
    </div>
  );
};

export default TodayView;

const renderLoading = (showSkeleton: boolean) => {
  if (!showSkeleton) {
    return null;
  }

  return <TransactionsLoading />;
};
