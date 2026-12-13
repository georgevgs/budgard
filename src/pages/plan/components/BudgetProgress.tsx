import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { Button } from '@/common/ui/button';
import { Progress } from '@/common/ui/progress';
import { formatCurrency, cn } from '@/constants/utils';
import { BudgetForm } from '@/pages/plan/components/BudgetForm';
import { CategoryBudgetsManager } from '@/pages/plan/components/CategoryBudgetsManager';
import {
  BudgetCategorySection,
  WARNING_THRESHOLD,
  EXCEEDED_THRESHOLD,
  type BudgetCategoryRow,
} from '@/pages/plan/components/BudgetCategorySection';
import {
  useExpensesData,
  useCategoriesData,
  useCategoryBudgetsData,
} from '@/common/contexts/DataContext';
import { useCurrentMonthSpendingByCategory } from '@/common/hooks/useCurrentMonthSpendingByCategory';
import { useProGate } from '@/common/hooks/useProGate';
import type { Category } from '@/types/Category';
import type { CategoryBudget } from '@/types/CategoryBudget';

type BudgetProgressProps = {
  monthlyBudget: number | null;
  monthlySpent: number;
  /** What the plan leaves after spending, bills due and savings, the figure
   *  Plan's gauge shows. Null without a budget. */
  monthlyLeft: number | null;
  onBudgetUpdate: (amount: number) => Promise<void>;
  currencyCode?: string;
};

const BudgetProgressComponent = ({
  monthlyBudget,
  monthlySpent,
  monthlyLeft,
  onBudgetUpdate,
  currencyCode = 'EUR',
}: BudgetProgressProps) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const { allow } = useProGate();
  const { expenseCategories } = useCategoriesData();
  const categoryBudgets = useCategoryBudgetsData();
  const expenses = useExpensesData();
  const spendingByCategory = useCurrentMonthSpendingByCategory(expenses);
  const categoryRows = useMemo(
    () =>
      buildCategoryRows(expenseCategories, categoryBudgets, spendingByCategory),
    [expenseCategories, categoryBudgets, spendingByCategory],
  );

  const openForm = () => setIsFormOpen(true);
  const closeForm = () => setIsFormOpen(false);
  const closeManager = () => setIsManagerOpen(false);

  const openManager = () => {
    if (!allow('categoryBudgets')) {
      return;
    }

    setIsManagerOpen(true);
  };

  if (null === monthlyBudget || null === monthlyLeft) {
    return (
      <NoBudgetState
        isFormOpen={isFormOpen}
        currencyCode={currencyCode}
        onOpen={openForm}
        onClose={closeForm}
        onSubmit={onBudgetUpdate}
      />
    );
  } else {
    return (
      <BudgetState
        monthlyBudget={monthlyBudget}
        monthlySpent={monthlySpent}
        monthlyLeft={monthlyLeft}
        currencyCode={currencyCode}
        isFormOpen={isFormOpen}
        isManagerOpen={isManagerOpen}
        expenseCategoryCount={expenseCategories.length}
        categoryRows={categoryRows}
        onBudgetUpdate={onBudgetUpdate}
        onFormOpen={openForm}
        onFormClose={closeForm}
        onManagerOpen={openManager}
        onManagerClose={closeManager}
      />
    );
  }
};

// Memoised: the parent re-renders on every data mutation, this subtree does not.
export const BudgetProgress = memo(BudgetProgressComponent);
type NoBudgetStateProps = {
  isFormOpen: boolean;
  currencyCode: string;
  onOpen: () => void;
  onClose: () => void;
  onSubmit: (amount: number) => Promise<void>;
};

const NoBudgetState = ({
  isFormOpen,
  currencyCode,
  onOpen,
  onClose,
  onSubmit,
}: NoBudgetStateProps) => {
  const { t } = useTranslation();

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={onOpen}
        className="w-full justify-start text-muted-foreground"
      >
        <Plus className="h-4 w-4 mr-2" />
        {t('budget.setBudget')}
      </Button>

      <BudgetForm
        isOpen={isFormOpen}
        onClose={onClose}
        onSubmit={onSubmit}
        currentBudget={null}
        currencyCode={currencyCode}
      />
    </>
  );
};

type BudgetStateProps = {
  monthlyBudget: number;
  monthlySpent: number;
  monthlyLeft: number;
  currencyCode: string;
  isFormOpen: boolean;
  isManagerOpen: boolean;
  expenseCategoryCount: number;
  categoryRows: BudgetCategoryRow[];
  onBudgetUpdate: (amount: number) => Promise<void>;
  onFormOpen: () => void;
  onFormClose: () => void;
  onManagerOpen: () => void;
  onManagerClose: () => void;
};

const BudgetState = ({
  monthlyBudget,
  monthlySpent,
  monthlyLeft,
  currencyCode,
  isFormOpen,
  isManagerOpen,
  expenseCategoryCount,
  categoryRows,
  onBudgetUpdate,
  onFormOpen,
  onFormClose,
  onManagerOpen,
  onManagerClose,
}: BudgetStateProps) => {
  const { t } = useTranslation();
  const percentage = Math.min((monthlySpent / monthlyBudget) * 100, 100);
  // Left and over come from the same position as the gauge above, so bills
  // still due cannot read as money left here while the gauge says over.
  const remaining = monthlyLeft;
  const isOverBudget = monthlyLeft < 0;
  const isWarning =
    false === isOverBudget &&
    WARNING_THRESHOLD <= percentage &&
    EXCEEDED_THRESHOLD > percentage;
  const progressColor = pickProgressColor(isOverBudget, isWarning);

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted-foreground">
            {t('budget.monthlyBudget')}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={onFormOpen}
            aria-label={t('budget.editBudget')}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </div>

        <Progress
          value={percentage}
          className="h-2 progress-fill"
          indicatorClassName={progressColor}
          aria-label={t('budget.budgetProgress', {
            current: formatCurrency(monthlySpent, currencyCode),
            total: formatCurrency(monthlyBudget, currencyCode),
          })}
        />

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          <span className="font-medium">
            {t('budget.budgetProgress', {
              current: formatCurrency(monthlySpent, currencyCode),
              total: formatCurrency(monthlyBudget, currencyCode),
            })}
          </span>
          <span
            className={cn(
              'font-medium',
              getRemainingClassName(isOverBudget, isWarning),
            )}
          >
            <RemainingLabel
              isOverBudget={isOverBudget}
              remaining={remaining}
              currency={currencyCode}
            />
          </span>
        </div>

        <BudgetCategorySection
          totalCategoryCount={expenseCategoryCount}
          rows={categoryRows}
          currency={currencyCode}
          onManage={onManagerOpen}
        />
      </div>

      <BudgetForm
        isOpen={isFormOpen}
        onClose={onFormClose}
        onSubmit={onBudgetUpdate}
        currentBudget={monthlyBudget}
        currencyCode={currencyCode}
      />

      <CategoryBudgetsManager isOpen={isManagerOpen} onClose={onManagerClose} />
    </>
  );
};

const pickProgressColor = (isOverBudget: boolean, isWarning: boolean) => {
  if (isOverBudget) {
    return 'bg-destructive';
  }
  if (isWarning) {
    return 'bg-warning';
  }

  return 'bg-primary';
};

const getRemainingClassName = (isOverBudget: boolean, isWarning: boolean) => {
  if (isOverBudget) {
    return 'text-destructive-ink';
  } else if (isWarning) {
    return 'text-warning-ink';
  } else {
    return '';
  }
};

const RemainingLabel = ({
  isOverBudget,
  remaining,
  currency,
}: {
  isOverBudget: boolean;
  remaining: number;
  currency: string;
}) => {
  const { t } = useTranslation();

  if (isOverBudget) {
    return <>{t('budget.overBudget')}</>;
  } else {
    return (
      <>
        {formatCurrency(remaining, currency)} {t('budget.remaining')}
      </>
    );
  }
};

const buildCategoryRows = (
  categories: Category[],
  budgets: CategoryBudget[],
  spending: Map<string, number>,
): BudgetCategoryRow[] => {
  const byCategoryId = new Map(categories.map((c) => [c.id, c]));
  const rows: BudgetCategoryRow[] = [];

  for (const budget of budgets) {
    const category = byCategoryId.get(budget.category_id);
    if (!category) {
      continue;
    }

    const spent = spending.get(category.id) ?? 0;
    const percent = computePercent(spent, budget.monthly_amount);

    rows.push({
      id: category.id,
      name: category.name,
      icon: category.icon ?? null,
      cap: budget.monthly_amount,
      spent,
      percent,
      remaining: budget.monthly_amount - spent,
      isOver: spent >= budget.monthly_amount,
      isWarning: percent >= WARNING_THRESHOLD && percent < EXCEEDED_THRESHOLD,
    });
  }

  rows.sort(compareRowUrgency);

  return rows;
};

const computePercent = (spent: number, cap: number) => {
  if (cap === 0) {
    return 0;
  }

  return (spent / cap) * 100;
};

const compareRowUrgency = (a: BudgetCategoryRow, b: BudgetCategoryRow) => {
  if (a.isOver && !b.isOver) {
    return -1;
  }
  if (!a.isOver && b.isOver) {
    return 1;
  }

  return b.percent - a.percent;
};
