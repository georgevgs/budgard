import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { useInfiniteScroll } from '@/pages/activity/hooks/useInfiniteScroll';
import { ActivityTransactionRow } from '@/pages/activity/components/ActivityTransactionRow';
import { SwipeableRow } from '@/pages/activity/components/SwipeableRow';
import { PendingHistoryNotice } from '@/pages/activity/components/PendingHistoryNotice';
import { SplitExpenseDialog } from '@/pages/activity/components/SplitExpenseDialog';
import { canSplit } from '@/pages/activity/utils/splitEligibility';
import { groupExpensesByDate } from '@/pages/activity/utils/dateGrouping';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { formatCurrency } from '@/constants/utils';
import { sumSpending } from '@/constants/spending';
import type { Expense } from '@/types/Expense';
import type { TranslateFunction } from '@/constants/translate';

type ActivityFeedProps = {
  transactions: Expense[];
  currency: string;
  isHistoryPending: boolean;
  hasTransactions: boolean;
  hasPeriodRows: boolean;
  onShowAll: () => void;
  onExpenseEdit: (expense: Expense) => void;
  onExpenseDelete: (id: string) => void;
  onSaveAsTemplate: (expense: Expense) => void;
  onIncomeEdit: (income: Expense) => void;
  onIncomeDelete: (id: string) => void;
};

const PAGE_SIZE = 20;

export const ActivityFeed = (props: ActivityFeedProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [splitTarget, setSplitTarget] = useState<Expense | null>(null);
  const hasMore = visibleCount < props.transactions.length;
  // The list extends itself as it is hasScrolled. A "Show more" button asks the
  // user to keep confirming that they do, in fact, want to keep reading.
  const sentinelRef = useInfiniteScroll({
    hasMore,
    onLoadMore: () => setVisibleCount((current) => current + PAGE_SIZE),
  });
  const groups = useMemo(
    () =>
      groupExpensesByDate(
        props.transactions.slice(0, visibleCount),
        dateLocale,
        t,
      ),
    [dateLocale, props.transactions, t, visibleCount],
  );

  if (props.transactions.length === 0) {
    // Older months arrive with the stage-2 history top-up. Telling the user
    // there is nothing here while their rows are still in flight would be a
    // lie, so the shimmer wins over the empty state until history lands.
    if (props.isHistoryPending) {
      return <PendingHistoryNotice />;
    }

    return renderEmptyState(props, t);
  }

  return (
    <div className="space-y-6">
      {groups.map((group) =>
        renderGroup(group, props, (expense) => setSplitTarget(expense), t),
      )}
      <SwipeSplitDialog
        expense={splitTarget}
        onClose={() => setSplitTarget(null)}
      />
      {renderPendingHistory(props.isHistoryPending)}
      <div ref={sentinelRef} aria-hidden="true" className="h-px" />
      {renderLoadMore(
        hasMore,
        () => setVisibleCount(visibleCount + PAGE_SIZE),
        t,
      )}
    </div>
  );
};

const renderEmptyState = (props: ActivityFeedProps, t: TranslateFunction) => {
  const copy = getEmptyCopy(props, t);

  return (
    <div
      className="rounded-[1.5rem] border border-dashed border-border px-5 py-10 text-center sm:px-6 sm:py-12"
      role="status"
    >
      <p className="type-heading">{copy.title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        {copy.body}
      </p>
      {renderShowAllAction(props, t)}
    </div>
  );
};

const getEmptyCopy = (props: ActivityFeedProps, t: TranslateFunction) => {
  if (!props.hasTransactions) {
    return { title: t('activity.emptyTitle'), body: t('activity.emptyBody') };
  }
  if (!props.hasPeriodRows) {
    return {
      title: t('activity.emptyPeriodTitle'),
      body: t('activity.emptyPeriodBody'),
    };
  }

  return {
    title: t('activity.noMatchesTitle'),
    body: t('activity.noMatchesBody'),
  };
};

const renderShowAllAction = (
  props: ActivityFeedProps,
  t: TranslateFunction,
) => {
  if (!props.hasTransactions) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="secondary"
      className="mt-4 rounded-full"
      onClick={props.onShowAll}
    >
      {t('activity.showAll')}
    </Button>
  );
};

// Rows already on screen stay usable while the rest streams in underneath.
const renderPendingHistory = (isHistoryPending: boolean) => {
  if (!isHistoryPending) {
    return null;
  }

  return <PendingHistoryNotice />;
};

type DateGroup = ReturnType<typeof groupExpensesByDate>[number];

const renderGroup = (
  group: DateGroup,
  props: ActivityFeedProps,
  onSplit: (expense: Expense) => void,
  t: TranslateFunction,
) => (
  <section
    key={group.date}
    aria-labelledby={`activity-${group.date}`}
    className="activity-day-group"
  >
    {/* Dates scroll with their group so they never float over transaction rows. */}
    <div className="activity-day-header mb-1 flex items-baseline justify-between gap-3 pb-1">
      <h2
        id={`activity-${group.date}`}
        className="text-sm font-[650] text-foreground"
      >
        {group.label}
      </h2>
      {renderDayTotal(group, props.currency)}
    </div>
    {/* Rows sit on the page under their day, the list Cash App draws. The
        negative margin lets a row's press state reach past the gutter while
        its icon stays in line with the day heading. */}
    <div className="-mx-3">
      {group.expenses.map((transaction) => (
        <SwipeableRow
          key={transaction.id}
          canSplit={isSplittable(transaction)}
          splitLabel={t('activity.splitTransaction', {
            description: transaction.description,
          })}
          deleteLabel={t('activity.deleteTransaction', {
            description: transaction.description,
          })}
          onSplit={() => onSplit(transaction)}
          onDelete={() => deleteTransaction(transaction, props)}
        >
          <ActivityTransactionRow
            transaction={transaction}
            currency={props.currency}
            onExpenseEdit={props.onExpenseEdit}
            onExpenseDelete={props.onExpenseDelete}
            onSaveAsTemplate={props.onSaveAsTemplate}
            onIncomeEdit={props.onIncomeEdit}
            onIncomeDelete={props.onIncomeDelete}
          />
        </SwipeableRow>
      ))}
    </div>
  </section>
);

const isSplittable = (transaction: Expense): boolean =>
  'income' !== transaction.type && canSplit(transaction);

// One split sheet for the whole feed, opened from whichever row was swiped.
const SwipeSplitDialog = ({
  expense,
  onClose,
}: {
  expense: Expense | null;
  onClose: () => void;
}) => {
  if (null === expense) {
    return null;
  }

  return (
    <SplitExpenseDialog
      expense={expense}
      open
      onOpenChange={(open) => {
        if (false === open) {
          onClose();
        }
      }}
    />
  );
};

const deleteTransaction = (transaction: Expense, props: ActivityFeedProps) => {
  if (transaction.type === 'income') {
    props.onIncomeDelete(transaction.id);

    return;
  }

  props.onExpenseDelete(transaction.id);
};

// Only money that left the account is summed here. A mixed net figure on a day
// that holds both a salary and a coffee reads as nonsense.
const renderDayTotal = (group: DateGroup, currency: string) => {
  const spent = sumSpending(group.expenses);

  if (spent <= 0) {
    return null;
  }

  return (
    <span className="shrink-0 text-[0.8125rem] tabular-nums text-muted-foreground">
      −{formatCurrency(spent, currency)}
    </span>
  );
};

// Kept as a fallback for anyone whose browser has no IntersectionObserver,
// and as a keyboard affordance — tabbing to the end of a list that only ever
// extends on scroll would otherwise be a dead end.
const renderLoadMore = (
  hasMore: boolean,
  onLoadMore: () => void,
  t: TranslateFunction,
) => {
  if (!hasMore) {
    return null;
  }

  return (
    <Button
      variant="outline"
      className="w-full rounded-full border-0 bg-tile shadow-[inset_0_0_0_1px_hsl(var(--tile-ring))]"
      onClick={onLoadMore}
    >
      {t('activity.loadMore')}
    </Button>
  );
};
