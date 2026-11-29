import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { BudgetUsedTile } from '@/pages/today/components/tiles/BudgetUsedTile';
import { DebtsTile } from '@/pages/today/components/tiles/DebtsTile';
import { InsightTile } from '@/pages/today/components/tiles/InsightTile';
import { MonthPaceTile } from '@/pages/today/components/tiles/MonthPaceTile';
import { NetWorthTile } from '@/pages/today/components/tiles/NetWorthTile';
import { RecentActivityTile } from '@/pages/today/components/tiles/RecentActivityTile';
import { SafeToSpendTile } from '@/pages/today/components/tiles/SafeToSpendTile';
import { TopCategoryTile } from '@/pages/today/components/tiles/TopCategoryTile';
import { UpcomingTile } from '@/pages/today/components/tiles/UpcomingTile';
import { WeeklyRecapTile } from '@/pages/today/components/tiles/WeeklyRecapTile';
import TodayActions from '@/pages/today/components/TodayActions/TodayActions';
import type { DailyPace } from '@/pages/today/hooks/useDailyPace';
import type { TopCategory } from '@/pages/today/hooks/useTopCategory';
import type { useTodayGuidance } from '@/pages/today/hooks/useTodayGuidance';
import type { Insight } from '@/common/hooks/useSpendingInsights';
import {
  findUnpairedHalfTiles,
  type TodayTileId,
} from '@/pages/today/utils/bentoLayout';
import { BentoGrid } from '@/common/components/bento';

type TodayGridProps = {
  visible: TodayTileId[];
  guidance: ReturnType<typeof useTodayGuidance>;
  pace: DailyPace;
  topCategory: TopCategory | null;
  monthlyBudget: number | null;
  onArrange: () => void;
};

// The user's own arrangement, drawn. Order is theirs; which tiles exist at all
// is still ours, and a tile that has nothing to say returns null and gives its
// cell back rather than sitting there empty.
export const TodayGrid = (props: TodayGridProps) => {
  if (props.visible.length === 0) {
    return <EmptyGrid onArrange={props.onArrange} />;
  }

  const unpairedTiles = findUnpairedHalfTiles(
    props.visible.filter((id) => isShown(id, props.topCategory)),
  );

  return (
    <BentoGrid className="bento-enter mt-6">
      {props.visible.map((id) =>
        renderTileOrNull(id, unpairedTiles.includes(id), props),
      )}
    </BentoGrid>
  );
};

// Top category is the one half tile that can have nothing to show. Its tile
// returns null then, so it cannot be anyone's partner on a row.
const isShown = (id: TodayTileId, topCategory: TopCategory | null): boolean =>
  'topCategory' !== id || null !== topCategory;

// Every module can be hidden, which means all of them can be — ten taps in
// Arrange and this is the screen. The way back has to be on it: the header's
// Arrange button is still there, but a blank page does not tell anyone that.
const EmptyGrid = ({ onArrange }: { onArrange: () => void }) => {
  const { t } = useTranslation();

  return (
    <div className="tile-ghost mt-4 px-5 py-10 text-center" role="status">
      <p className="type-heading">{t('today.arrange.emptyTitle')}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {t('today.arrange.emptyBody')}
      </p>
      <button
        type="button"
        onClick={onArrange}
        className="mt-5 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-foreground px-4 text-sm font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {t('today.arrange.open')}
      </button>
    </div>
  );
};

// The slab already answers "how much a day is left", in bigger type and with
// the authority of being the screen's headline. An insight tile repeating it
// spends the grid's one observation slot saying the same thing twice, so the
// daily-allowance insight is skipped here — and only here; Trends still shows
// it, where there is no slab above it.
const DUPLICATES_SLAB = 'dailyBudgetRemaining';

const pickInsight = (insights: Insight[]): Insight | null => {
  const fresh = insights.find((insight) => insight.id !== DUPLICATES_SLAB);

  return fresh ?? null;
};

const renderTileOrNull = (
  id: TodayTileId,
  isWide: boolean,
  props: TodayGridProps,
) => {
  const { guidance } = props;

  // The actions travel with the headline figure, the way a bank's buttons sit
  // under its balance.
  if ('safeToSpend' === id) {
    return (
      <Fragment key={id}>
        <SafeToSpendTile
          status={guidance.status}
          safeToSpend={guidance.safeToSpend}
          spentThisMonth={guidance.spentThisMonth}
          budgetSpent={guidance.budgetSpent}
          monthlyBudget={props.monthlyBudget}
          timeProgress={guidance.timeProgress}
          typicalDay={guidance.typicalDay}
          daysRemaining={guidance.daysRemaining}
          currency={guidance.currency}
        />
        <TodayActions />
      </Fragment>
    );
  } else if ('budgetUsed' === id) {
    return (
      <BudgetUsedTile
        key={id}
        allowance={guidance.paceAllowance}
        spentToday={getSpentToday(props.pace)}
        currency={guidance.currency}
        isWide={isWide}
      />
    );
  } else if ('monthPace' === id) {
    return (
      <MonthPaceTile
        key={id}
        pace={props.pace}
        hasAllowance={hasAllowance(guidance.paceAllowance)}
        isWide={isWide}
      />
    );
  } else if ('upcoming' === id) {
    return (
      <UpcomingTile
        key={id}
        upcoming={guidance.upcomingWeek}
        currency={guidance.currency}
      />
    );
  } else if ('topCategory' === id) {
    return (
      <TopCategoryTile
        key={id}
        category={props.topCategory}
        currency={guidance.currency}
        isWide={isWide}
      />
    );
  } else if ('insight' === id) {
    return <InsightTile key={id} insight={pickInsight(guidance.insights)} />;
  } else if ('recentActivity' === id) {
    return (
      <RecentActivityTile
        key={id}
        items={guidance.recentActivity}
        currency={guidance.currency}
      />
    );
  } else if ('weeklyRecap' === id) {
    return <WeeklyRecapTile key={id} />;
  } else if ('netWorth' === id) {
    return <NetWorthTile key={id} isWide={isWide} />;
  } else if ('debts' === id) {
    return <DebtsTile key={id} isWide={isWide} />;
  } else {
    return renderUnhandled(id);
  }
};

// The pace window ends on today, so its last bar is today's everyday spending.
const getSpentToday = (pace: DailyPace): number =>
  pace.days[pace.days.length - 1].amount;

const hasAllowance = (allowance: number | null): boolean =>
  null !== allowance && 0 < allowance;

// `id` is narrowed to `never` by the branches above, so adding a tile to
// TODAY_TILES without a branch here stops compiling — rather than quietly
// rendering the last tile in the chain under someone else's label.
const renderUnhandled = (id: never): null => {
  void id;

  return null;
};
