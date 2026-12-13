import { useTranslation } from 'react-i18next';
import {
  useDataActions,
  useDataConfig,
  useCategoriesData,
  useExpensesData,
} from '@/common/contexts/DataContext';
import { AnalyticsLoading } from '@/pages/analytics/components/AnalyticsLoading';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { PageHeader } from '@/common/components/common/PageHeader';
import AnalyticsHistoryError from '@/pages/analytics/components/AnalyticsHistoryError/AnalyticsHistoryError';
import { AnalyticsEmpty } from '@/pages/analytics/components/AnalyticsEmpty';
import { useSubscription } from '@/common/contexts/SubscriptionContext';
import { AnalyticsDrillDownDialogs } from '@/pages/analytics/components/AnalyticsDrillDownDialogs';
import { TrendsOverview } from '@/pages/analytics/components/TrendsOverview';
import { YearPill } from '@/common/components/common/YearPill';
import { useAnalyticsData } from '@/pages/analytics/hooks/useAnalyticsData';
import { useAnalyticsDrillDown } from '@/pages/analytics/hooks/useAnalyticsDrillDown';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { getAnalyticsPhase } from '@/pages/analytics/utils/readiness';

const AnalyticsView = () => {
  const { t } = useTranslation();
  const { isPro } = useSubscription();
  const { expenseCategories: categories } = useCategoriesData();
  const { isInitialized, historyStatus } = useDataConfig();
  const { loadHistory } = useDataActions();
  const allExpenses = useExpensesData();
  const now = useCurrentDate();

  const analytics = useAnalyticsData(now);
  const drillDown = useAnalyticsDrillDown(
    analytics.yearExpenses,
    analytics.selectedYear,
    categories,
  );
  const phase = getAnalyticsPhase({ isInitialized, historyStatus, isPro });
  const showSkeleton = useDelayedLoading('loading' === phase);

  if ('error' === phase) {
    return <AnalyticsHistoryError onRetry={loadHistory} />;
  } else if ('loading' === phase) {
    return renderLoading(showSkeleton);
  } else if (0 === allExpenses.length) {
    // First run: a wall of zeroed charts explains nothing, point the user
    // at adding an expense instead.
    return <AnalyticsEmpty />;
  } else {
    return (
      <div className="page-shell">
        <PageHeader
          title={t('navigation.trends')}
          action={
            <YearPill
              selectedYear={analytics.selectedYear}
              availableYears={analytics.availableYears}
              onYearChange={analytics.setSelectedYear}
            />
          }
        />

        <TrendsOverview
          analytics={analytics}
          isPro={isPro}
          onMonthClick={drillDown.handleMonthClick}
          onCategoryClick={drillDown.handleCategoryClick}
        />

        <AnalyticsDrillDownDialogs
          drillDown={drillDown}
          expenses={analytics.yearExpenses}
          categories={categories}
        />
      </div>
    );
  }
};

export default AnalyticsView;

const renderLoading = (showSkeleton: boolean) => {
  if (!showSkeleton) {
    return null;
  }

  return <AnalyticsLoading />;
};
