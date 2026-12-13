import { Button } from '@/common/ui/button';
import { EmptyStateCard } from '@/common/ui/empty-state-card';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { Dialog, DialogContent } from '@/common/ui/dialog';
import type { RecurringExpense } from '@/types/RecurringExpense';
import { RecurringExpenseForm } from '@/pages/recurring/components/RecurringExpenseForm';
import { RecurringExpenseCard } from '@/pages/recurring/components/RecurringExpenseCard';
import { useRecurringList } from '@/pages/recurring/hooks/useRecurringList';
import type { RecurringMode } from '@/pages/recurring/hooks/useRecurringActions';
import { formatCurrency } from '@/constants/utils';
import { calculateNextOccurrence } from '@/constants/recurring';
import { PageHeader } from '@/common/components/common/PageHeader';
import { RecurringLoading } from '@/pages/recurring/components/RecurringLoading';
import { useTranslation } from 'react-i18next';
import { RecurringSuggestions } from '@/pages/recurring/components/RecurringSuggestions';
import type { PriceChange } from '@/pages/recurring/utils/priceChange';
import type { TranslateFunction } from '@/constants/translate';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';

const RecurringExpensesList = () => {
  const { t } = useTranslation();
  const list = useRecurringList();

  if (!list.isReady) {
    return renderLoading(list.showSkeleton);
  }

  return (
    <div className="page-shell space-y-4">
      <div className="flex flex-col gap-4">
        {renderHeader(
          list.mode,
          list.activeCount,
          list.monthlyTotal,
          list.yearlyTotal,
          list.defaultCurrency,
          0 < list.items.length,
          list.handleAddClick,
          t,
        )}

        {renderModeToggle(list.mode, list.setMode, t)}
      </div>

      <RecurringSuggestions
        suggestions={list.suggestions}
        currency={list.defaultCurrency}
        hasError={list.hasSuggestionsError}
        onRetry={list.retrySuggestions}
        onAccept={list.handleSuggestionAccept}
        onDismiss={list.handleSuggestionDismiss}
      />

      <div className="grid grid-cols-1 gap-4">
        {renderExpensesList(
          list.items,
          list.mode,
          list.priceChangeById,
          list.handleEdit,
          list.handleDelete,
          list.handleToggle,
          list.handleUseAmount,
          list.openForm,
          t,
        )}
      </div>

      <Dialog open={list.isFormOpen} onOpenChange={list.closeForm}>
        <DialogContent
          className="sm:max-w-[500px] p-0 gap-0"
          onOpenChange={list.closeForm}
        >
          <RecurringExpenseForm
            expense={list.selectedExpense}
            categories={list.categories}
            type={list.mode}
            onSubmit={list.handleSubmit}
            onClose={list.closeForm}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default RecurringExpensesList;

const renderLoading = (showSkeleton: boolean) => {
  if (!showSkeleton) {
    return null;
  }

  return <RecurringLoading />;
};

const renderHeader = (
  mode: RecurringMode,
  activeCount: number,
  monthlyTotal: number,
  yearlyTotal: number,
  currency: string,
  hasItems: boolean,
  onAddClick: () => void,
  t: TranslateFunction,
) => (
  <PageHeader
    title={renderModeTitle(mode, t)}
    subtitle={renderMonthlySummary(
      activeCount,
      monthlyTotal,
      yearlyTotal,
      mode,
      t,
      currency,
    )}
    action={
      <HeaderAddButton
        isVisible={hasItems}
        mode={mode}
        onAddClick={onAddClick}
      />
    }
  />
);

// An empty list already leads with its own add button.
const HeaderAddButton = ({
  isVisible,
  mode,
  onAddClick,
}: {
  isVisible: boolean;
  mode: RecurringMode;
  onAddClick: () => void;
}) => {
  const { t } = useTranslation();
  const label = renderAddCtaLabel(mode, t);

  if (isVisible) {
    return (
      <Button
        onClick={onAddClick}
        size="sm"
        aria-label={label}
        className="h-10 rounded-full px-3.5"
      >
        <Plus className="h-4 w-4 sm:mr-2" />
        <span className="hidden sm:inline">{label}</span>
      </Button>
    );
  } else {
    return null;
  }
};

const renderModeToggle = (
  mode: RecurringMode,
  setMode: (mode: RecurringMode) => void,
  t: TranslateFunction,
) => (
  <div role="tablist" className="segmented self-start">
    <button
      type="button"
      role="tab"
      aria-selected={mode === 'expense'}
      data-active={mode === 'expense'}
      onClick={() => setMode('expense')}
      className={SEGMENT}
    >
      {t('expenses.title')}
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={mode === 'income'}
      data-active={mode === 'income'}
      onClick={() => setMode('income')}
      className={SEGMENT}
    >
      {t('income.title')}
    </button>
  </div>
);

const renderModeTitle = (mode: RecurringMode, t: TranslateFunction): string => {
  if (mode === 'income') {
    return t('recurring.income.title');
  }

  return t('recurring.expensesTitle');
};

const SEGMENT =
  'segmented-item cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const renderAddCtaLabel = (
  mode: RecurringMode,
  t: TranslateFunction,
): string => {
  if (mode === 'income') {
    return t('recurring.income.addRecurring');
  }

  return t('recurring.addRecurring');
};

const renderMonthlySummary = (
  activeCount: number,
  monthlyTotal: number,
  yearlyTotal: number,
  mode: RecurringMode,
  t: TranslateFunction,
  currency: string,
): string | undefined => {
  if (activeCount === 0) {
    return undefined;
  }

  let key = 'recurring.monthlyFrom';
  if (mode === 'income') {
    key = 'recurring.income.monthlyFrom';
  }

  return t(key, {
    amount: formatCurrency(monthlyTotal, currency),
    yearly: formatCurrency(yearlyTotal, currency),
    count: activeCount,
  });
};

const renderExpensesList = (
  expenses: RecurringExpense[],
  mode: RecurringMode,
  priceChangeById: Record<string, PriceChange | null>,
  onEdit: (expense: RecurringExpense) => void,
  onDelete: (id: string) => void,
  onToggle: (id: string, active: boolean) => void,
  onUseAmount: (id: string, amount: number) => void,
  onOpenForm: (open: boolean) => void,
  t: TranslateFunction,
) => {
  if (expenses.length === 0) {
    return renderEmptyState(mode, onOpenForm, t);
  }

  return expenses.map((expense) => {
    const nextOccurrence = calculateNextOccurrence(expense);
    const isOverdue = !!(nextOccurrence && nextOccurrence <= new Date());

    return (
      <RecurringExpenseCard
        key={expense.id}
        expense={expense}
        nextOccurrence={nextOccurrence}
        isOverdue={isOverdue}
        priceChange={priceChangeById[expense.id]}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggle={onToggle}
        onUseAmount={onUseAmount}
      />
    );
  });
};

const renderEmptyState = (
  mode: RecurringMode,
  onOpenForm: (open: boolean) => void,
  t: TranslateFunction,
) => {
  let titleKey = 'recurring.noRecurring';
  let descKey = 'recurring.noRecurringDescription';
  let ctaKey = 'recurring.addFirstRecurring';
  if (mode === 'income') {
    titleKey = 'recurring.income.empty';
    descKey = 'recurring.income.emptyDescription';
    ctaKey = 'recurring.income.addFirstRecurring';
  }

  return (
    <EmptyStateCard
      media={<Emoji3D emoji="🗓️" className="h-16 w-16" />}
      title={t(titleKey)}
      description={t(descKey)}
      actionLabel={t(ctaKey)}
      onAction={() => onOpenForm(true)}
    />
  );
};
