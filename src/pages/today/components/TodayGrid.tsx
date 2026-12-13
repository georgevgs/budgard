import { InsightTile } from '@/pages/today/components/tiles/InsightTile';
import { RecentActivityTile } from '@/pages/today/components/tiles/RecentActivityTile';
import { SafeToSpendTile } from '@/pages/today/components/tiles/SafeToSpendTile';
import { UpcomingTile } from '@/pages/today/components/tiles/UpcomingTile';
import TodayActions from '@/pages/today/components/TodayActions/TodayActions';
import type { useTodayGuidance } from '@/pages/today/hooks/useTodayGuidance';
import type { Insight } from '@/pages/today/hooks/useSpendingInsights';
import { BentoGrid } from '@/common/components/bento';

type TodayGridProps = {
  guidance: ReturnType<typeof useTodayGuidance>;
  monthlyBudget: number | null;
};

export const TodayGrid = ({ guidance, monthlyBudget }: TodayGridProps) => {
  return (
    <BentoGrid className="bento-enter mt-6">
      <SafeToSpendTile
        status={guidance.status}
        safeToSpend={guidance.safeToSpend}
        spentThisMonth={guidance.spentThisMonth}
        monthlyBudget={monthlyBudget}
        timeProgress={guidance.timeProgress}
        typicalDay={guidance.typicalDay}
        daysRemaining={guidance.daysRemaining}
        currency={guidance.currency}
      />
      <TodayActions />
      <UpcomingTile
        upcoming={guidance.upcomingWeek}
        currency={guidance.currency}
      />
      <InsightTile insight={pickInsightOrNull(guidance.insights)} />
      <RecentActivityTile
        items={guidance.recentActivity}
        currency={guidance.currency}
      />
    </BentoGrid>
  );
};

// The slab already answers "how much a day is left". An insight tile repeating
// it would say the same thing twice, so the daily-allowance insight is skipped.
const DUPLICATES_SLAB = 'dailyBudgetRemaining';

const pickInsightOrNull = (insights: Insight[]): Insight | null => {
  const fresh = insights.find((insight) => DUPLICATES_SLAB !== insight.id);

  return fresh ?? null;
};
