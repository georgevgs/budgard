import {
  useDataConfig,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { useBudgetAlerts } from '@/pages/today/hooks/useBudgetAlerts';
import { isPlanActive } from '@/constants/planLinks';
import type { PlanBooks } from '@/types/BudgetPlan';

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
  const { monthlyBudget, defaultCurrency } = useDataConfig();
  const books = usePlanBooksOrNull();

  useBudgetAlerts({
    monthlyBudget: alertBudgetOrNull(books, monthlyBudget),
    monthlySpent: getBudgetSpent(selectedMonth, currentMonth, monthlyTotal),
    defaultCurrency,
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
