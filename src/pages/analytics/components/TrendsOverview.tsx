import { CashFlowSection } from '@/pages/analytics/components/CashFlowSection';
import { WhereItWentTile } from '@/pages/analytics/components/tiles/WhereItWentTile';
import type { useAnalyticsData } from '@/pages/analytics/hooks/useAnalyticsData';
import { BentoGrid } from '@/common/components/bento';
import { useDataConfig, useExpensesData } from '@/common/contexts/DataContext';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { usePlanMonthOrNull } from '@/common/hooks/usePlanMonth';
import PlanReportCard from '@/pages/analytics/components/PlanReportCard/PlanReportCard';
import TrendsHeadline from '@/pages/analytics/components/TrendsHeadline/TrendsHeadline';
import SixMonthsCard from '@/pages/analytics/components/SixMonthsCard/SixMonthsCard';

type TrendsOverviewProps = {
  analytics: ReturnType<typeof useAnalyticsData>;
  isPro: boolean;
  onMonthClick: (index: number) => void;
  onCategoryClick: (
    category: ReturnType<
      typeof useAnalyticsData
    >['yearlyStats']['categoryBreakdown'][number],
  ) => void;
};

// Trends opens with its answer on the page, the last six months as one chart
// and where the money went. The year chart and its Pro depth follow.
export const TrendsOverview = (props: TrendsOverviewProps) => {
  const { defaultCurrency } = useDataConfig();
  const stats = props.analytics.yearlyStats;

  return (
    <div>
      <TrendsHeadline
        comparison={props.analytics.monthComparison}
        currency={defaultCurrency}
      />
      <SixMonthsCard
        months={props.analytics.rhythmMonths}
        currency={defaultCurrency}
      />
      <PlanReportSection />
      <BentoGrid className="mt-8">
        <WhereItWentTile
          breakdown={stats.categoryBreakdown}
          year={props.analytics.selectedYear}
          currentMonthIndex={currentMonthIndexOrNull(
            props.analytics.selectedYear,
          )}
          onCategoryClick={props.onCategoryClick}
        />
      </BentoGrid>
      <div className="mt-8">
        <CashFlowSection
          selectedYear={props.analytics.selectedYear}
          isPro={props.isPro}
          monthlyData={props.analytics.monthlyData}
          yAxisMax={props.analytics.yAxisMax}
          totalSpent={stats.totalSpent}
          monthlyAverage={stats.monthlyAverage}
          monthsElapsed={stats.monthsElapsed}
          onMonthClick={props.onMonthClick}
        />
      </div>
    </div>
  );
};

const PlanReportSection = () => {
  const now = useCurrentDate();
  const active = usePlanMonthOrNull(useExpensesData(), now);

  if (null === active) {
    return null;
  } else {
    return <PlanReportCard active={active} />;
  }
};

const currentMonthIndexOrNull = (selectedYear: number): number | null => {
  const now = new Date();

  if (now.getFullYear() === selectedYear) {
    return now.getMonth();
  } else {
    return null;
  }
};
