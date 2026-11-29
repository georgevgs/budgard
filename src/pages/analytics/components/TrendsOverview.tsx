import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import { CashFlowSection } from '@/pages/analytics/components/CashFlowSection';
import { MonthlyReview } from '@/pages/analytics/components/MonthlyReview';
import { WhereItWentTile } from '@/pages/analytics/components/tiles/WhereItWentTile';
import type { useAnalyticsData } from '@/pages/analytics/hooks/useAnalyticsData';
import type { useMonthlyReview } from '@/pages/analytics/hooks/useMonthlyReview';
import { BentoGrid } from '@/common/components/bento';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import { useDataConfig } from '@/common/contexts/DataContext';
import TrendsHeadline from '@/pages/analytics/components/TrendsHeadline/TrendsHeadline';
import SixMonthsCard from '@/pages/analytics/components/SixMonthsCard/SixMonthsCard';

type TrendsOverviewProps = {
  analytics: ReturnType<typeof useAnalyticsData>;
  review: ReturnType<typeof useMonthlyReview>;
  isPro: boolean;
  onMonthClick: (index: number) => void;
  onCategoryClick: (
    category: ReturnType<
      typeof useAnalyticsData
    >['yearlyStats']['categoryBreakdown'][number],
  ) => void;
};

// Trends opens with its answer on the page, the last six months as one chart,
// where the money went, and the month in a few sentences. The year chart and
// its Pro depth follow, and everything analytical beyond lives one level down.
export const TrendsOverview = (props: TrendsOverviewProps) => {
  const { t } = useTranslation();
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
      <BentoGrid className="mt-8">
        <WhereItWentTile
          breakdown={stats.categoryBreakdown}
          currentMonthIndex={currentMonthIndexOrNull(
            props.analytics.selectedYear,
          )}
          onCategoryClick={props.onCategoryClick}
        />
      </BentoGrid>
      <MonthlyReview label={props.review.label} items={props.review.items} />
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
      <Link
        to="/trends/explore"
        viewTransition
        className="surface-card group mt-8 flex min-h-20 items-center gap-3.5 p-4 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ObjectTile emoji="📊" />
        <span className="min-w-0 flex-1">
          <span className="block type-heading">
            {t('analytics.explore.title')}
          </span>
          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
            {t('analytics.explore.description')}
          </span>
        </span>
        <ArrowRight
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    </div>
  );
};

const currentMonthIndexOrNull = (selectedYear: number): number | null => {
  const now = new Date();

  if (now.getFullYear() === selectedYear) {
    return now.getMonth();
  } else {
    return null;
  }
};
