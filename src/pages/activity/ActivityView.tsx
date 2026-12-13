import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/common/components/common/PageHeader';
import { EmptyStateCard } from '@/common/ui/empty-state-card';
import { ActivityHistoryError } from '@/pages/activity/components/ActivityHistoryError';
import { ActivityFeed } from '@/pages/activity/components/ActivityFeed';
import { ActivityToolbar } from '@/pages/activity/components/ActivityToolbar';
import { ActivitySummary } from '@/pages/activity/components/ActivitySummary';
import { ActivityFilterPanel } from '@/pages/activity/components/ActivityFilterPanel';
import ActivityKindFilter from '@/pages/activity/components/ActivityKindFilter/ActivityKindFilter';
import { ActivityToolsMenu } from '@/pages/activity/components/ActivityToolsMenu';
import { ReviewQueueBanner } from '@/pages/activity/components/ReviewQueueBanner';
import { FilterResultsAnnouncer } from '@/pages/activity/components/FilterResultsAnnouncer';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import {
  useCategoriesData,
  useDataActions,
  useDataConfig,
  useTagsData,
} from '@/common/contexts/DataContext';
import { useQuickAdd } from '@/common/contexts/QuickAddContext';
import {
  useActivityFeed,
  type ActivityPeriod,
} from '@/pages/activity/hooks/useActivityFeed';
import { useActivityCsvExport } from '@/pages/activity/hooks/useActivityCsvExport';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useOnDemandHistory } from '@/common/hooks/data/useOnDemandHistory';
import { useSeedIncomeCategories } from '@/pages/activity/hooks/useSeedIncomeCategories';
import { isMonthPendingHistory } from '@/constants/dataCache';
import type { HistoryStatus } from '@/common/hooks/data/dataReducer';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import type { Category } from '@/types/Category';
import type { Tag } from '@/types/Tag';

const ActivityView = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isInitialized, historyStatus, defaultCurrency } = useDataConfig();
  const { loadHistory } = useDataActions();
  const { categories } = useCategoriesData();
  const tags = useTagsData();
  const quickAdd = useQuickAdd();
  const now = useCurrentDate();
  const activity = useActivityFeed(quickAdd.optimisticExpenses, now);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [appliedLinkKey, setAppliedLinkKey] = useState<string | null>(null);
  const linkedCategoryId = searchParams.get('category');
  // A detail view links here with a category and month. Each navigation has
  // its own key, so following the same link again re-applies it.
  if (null !== linkedCategoryId && location.key !== appliedLinkKey) {
    setAppliedLinkKey(location.key);
    activity.setSelectedCategoryId(linkedCategoryId);
    activity.setCategoryFilterMode('include');
    activity.setPeriod('month');
    activity.setSelectedMonth(
      resolveLinkedMonth(searchParams.get('month'), activity.selectedMonth),
    );
  }
  const [appliedSearchKey, setAppliedSearchKey] = useState<string | null>(null);
  const linkedSearch = searchParams.get('search');
  // A detail view links here with a description to look up, applied once per
  // navigation like the category link above.
  if (null !== linkedSearch && location.key !== appliedSearchKey) {
    setAppliedSearchKey(location.key);
    activity.setSearch(linkedSearch);
  }
  const csvExport = useActivityCsvExport(
    activity.filteredRows,
    activity.exportScope,
  );
  const isHistoryPending =
    (false === activity.hasTransactions &&
      isHistoryIncomplete(historyStatus)) ||
    isPendingHistory(
      historyStatus,
      activity.effectivePeriod,
      activity.selectedMonth,
    );
  const showSkeleton = useDelayedLoading(!isInitialized);

  useOnDemandHistory(isHistoryPending);
  useSeedIncomeCategories();

  const toolsMenu = (
    <ActivityToolsMenu
      isExportDisabled={csvExport.isExportDisabled}
      onExport={csvExport.handleExport}
    />
  );

  if (!isInitialized) {
    return renderLoading(showSkeleton);
  }

  if ('error' === historyStatus && false === activity.hasTransactions) {
    return (
      <div className="page-shell">
        <PageHeader title={t('activity.title')} action={toolsMenu} />
        <div className="mt-3">
          <ReviewQueueBanner />
        </div>
        <div className="mt-8">
          <ActivityHistoryError onRetry={() => void loadHistory()} />
        </div>
      </div>
    );
  }

  if ('ready' === historyStatus && false === activity.hasTransactions) {
    return (
      <div className="page-shell">
        <PageHeader title={t('activity.title')} action={toolsMenu} />
        <div className="mt-8">
          <EmptyStateCard
            variant="page"
            media={<Emoji3D emoji="🧾" className="h-16 w-16" />}
            title={t('activity.firstUseTitle')}
            description={t('activity.firstUseBody')}
            actionLabel={t('expenses.addExpense')}
            onAction={() => navigate('/today?action=add')}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-shell">
        <PageHeader title={t('activity.title')} action={toolsMenu} />
        <HistoryErrorNotice
          isVisible={'error' === historyStatus}
          onRetry={() => void loadHistory()}
        />
        <div className="mt-3">
          <ReviewQueueBanner />
        </div>
        <ActivityToolbar
          search={activity.search}
          isSearchingAllTime={activity.isSearchingAllTime}
          onSearchChange={activity.setSearch}
          period={activity.effectivePeriod}
          selectedMonth={activity.selectedMonth}
          onMonthChange={activity.setSelectedMonth}
          filterPanel={
            <FeedFilterPanel
              activity={activity}
              categories={categories}
              tags={tags}
            />
          }
        />
        <FilterResultsAnnouncer
          count={activity.filteredRows.length}
          active={activity.hasActiveFilters}
        />
        {renderSummary(activity, defaultCurrency)}
        <ActivityKindFilter
          kind={activity.kind}
          onKindChange={activity.setKind}
        />
        <div className="mt-6">
          <ActivityFeed
            transactions={activity.filteredRows}
            currency={defaultCurrency}
            isHistoryPending={isHistoryPending}
            hasTransactions={activity.hasTransactions}
            hasPeriodRows={activity.periodRows.length > 0}
            onShowAll={activity.showAllActivity}
            onExpenseEdit={quickAdd.handleExpenseEdit}
            onExpenseDelete={quickAdd.handleExpenseDelete}
            onSaveAsTemplate={quickAdd.handleSaveAsTemplate}
            onIncomeEdit={quickAdd.handleIncomeEdit}
            onIncomeDelete={quickAdd.handleIncomeDelete}
          />
        </div>
      </div>
    </div>
  );
};

export default ActivityView;

const FeedFilterPanel = ({
  activity,
  categories,
  tags,
}: {
  activity: ReturnType<typeof useActivityFeed>;
  categories: Category[];
  tags: Tag[];
}) => {
  return (
    <ActivityFilterPanel
      categories={categories}
      tags={tags}
      period={activity.period}
      selectedCategoryId={activity.selectedCategoryId}
      selectedTagId={activity.selectedTagId}
      categoryFilterMode={activity.categoryFilterMode}
      tagFilterMode={activity.tagFilterMode}
      onPeriodChange={activity.setPeriod}
      onCategoryChange={activity.setSelectedCategoryId}
      onTagChange={activity.setSelectedTagId}
      onCategoryModeChange={activity.setCategoryFilterMode}
      onTagModeChange={activity.setTagFilterMode}
    />
  );
};

const HistoryErrorNotice = ({
  isVisible,
  onRetry,
}: {
  isVisible: boolean;
  onRetry: () => void;
}) => {
  if (isVisible) {
    return (
      <div className="mt-3">
        <ActivityHistoryError onRetry={onRetry} />
      </div>
    );
  } else {
    return null;
  }
};

const renderSummary = (
  activity: ReturnType<typeof useActivityFeed>,
  currency: string,
) => {
  if (activity.filteredRows.length === 0) {
    return null;
  }

  return (
    <div className="mt-1">
      <ActivitySummary
        expenseTotal={activity.expenseTotal}
        incomeTotal={activity.incomeTotal}
        currency={currency}
      />
    </div>
  );
};

// Stage 1 fetches the last 12 months; everything older streams in afterwards.
// Only the periods that can actually reach past that horizon care.
const isPendingHistory = (
  historyStatus: HistoryStatus,
  period: ActivityPeriod,
  selectedMonth: string,
): boolean => {
  if (false === isHistoryIncomplete(historyStatus)) {
    return false;
  }
  if (period === 'all') {
    return true;
  }
  if (period === 'month') {
    return isMonthPendingHistory(selectedMonth);
  }

  return false;
};

// A failed request is neither pending nor complete, it waits for a retry.
const isHistoryIncomplete = (historyStatus: HistoryStatus): boolean =>
  'idle' === historyStatus || 'loading' === historyStatus;

// YYYY-MM
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

const resolveLinkedMonth = (
  linkedMonth: string | null,
  currentMonth: string,
): string => {
  if (null !== linkedMonth && MONTH_PATTERN.test(linkedMonth)) {
    return linkedMonth;
  } else {
    return currentMonth;
  }
};

const renderLoading = (showSkeleton: boolean) => {
  if (!showSkeleton) {
    return null;
  }

  return <TransactionsLoading />;
};
