import { useMemo } from 'react';
import {
  useDataConfig,
  useExpensesData,
  useCategoriesData,
  useCategoryBudgetsData,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { useBudgetAlerts } from '@/pages/today/hooks/useBudgetAlerts';
import { useCategoryBudgetAlerts } from '@/pages/today/hooks/useCategoryBudgetAlerts';
import { isPlanActive } from '@/constants/planLinks';
import type { PlanBooks } from '@/types/BudgetPlan';
import { useSubscription } from '@/common/contexts/SubscriptionContext';
import { useCurrentMonthSpendingByCategory } from '@/common/hooks/useCurrentMonthSpendingByCategory';

type UseExpenseAlertsArgs = {
  selectedMonth: string;
  currentMonth: string;
  monthlyTotal: number;
};

export const useExpenseAlerts = ({
  selectedMonth,
  currentMonth,
  monthlyTotal,
}: UseExpenseAlertsArgs) => {
  const expenses = useExpensesData();
  const { expenseCategories: categories } = useCategoriesData();
  const categoryBudgets = useCategoryBudgetsData();
  const { monthlyBudget, defaultCurrency } = useDataConfig();
  const { isPro } = useSubscription();
  const books = usePlanBooksOrNull();

  useBudgetAlerts({
    monthlyBudget: alertBudgetOrNull(books, monthlyBudget),
    monthlySpent: getBudgetSpent(selectedMonth, currentMonth, monthlyTotal),
    defaultCurrency,
  });

  // Per-category alerts read directly from the live `expenses` list because
  // the optimistic copy doesn't include reverted-but-not-yet-purged items.
  const spendingByCategory = useCurrentMonthSpendingByCategory(expenses);
  const categoryAlertInputs = useMemo(() => {
    const byCategoryId = new Map(categories.map((c) => [c.id, c]));

    return categoryBudgets
      .map((budget) => {
        const category = byCategoryId.get(budget.category_id);
        if (!category) {
          return null;
        }

        return {
          categoryId: category.id,
          categoryName: category.name,
          cap: budget.monthly_amount,
          spent: spendingByCategory.get(category.id) ?? 0,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [categoryBudgets, categories, spendingByCategory]);

  // Per-category budgets are a Pro feature — a downgraded user keeps their
  // old caps in the DB, but they shouldn't keep getting the alerts.
  useCategoryBudgetAlerts({
    alerts: categoryAlertInputs,
    defaultCurrency,
    isEnabled:
      selectedMonth === currentMonth && isPro && false === isPlanActive(books),
  });
};

// The full plan replaces the monthly figure, warning about both would
// contradict the slab.
const alertBudgetOrNull = (
  books: PlanBooks | null,
  monthlyBudget: number | null,
): number | null => {
  if (isPlanActive(books)) {
    return null;
  } else {
    return monthlyBudget;
  }
};

const getBudgetSpent = (
  selectedMonth: string,
  currentMonth: string,
  monthlyTotal: number,
): number => {
  if (selectedMonth === currentMonth) {
    return monthlyTotal;
  }

  return 0;
};
