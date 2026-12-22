import { useMemo } from 'react';
import {
  useCategoriesData,
  useIncomesData,
  usePlanBooksOrNull,
  useRecurringData,
} from '@/common/contexts/DataContext';
import {
  buildPlanMonth,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import type { Expense } from '@/types/Expense';

export type ActivePlan = { ledger: PlanLedger; month: PlanMonth };

// The full plan's figures, null while the user keeps the simple budget.
export const usePlanMonthOrNull = (
  expenses: Expense[],
  now: Date,
): ActivePlan | null => {
  const books = usePlanBooksOrNull();
  const incomes = useIncomesData();
  const { recurringExpenses, recurringIncomes } = useRecurringData();
  const { categories } = useCategoriesData();

  return useMemo(() => {
    if (null !== books && books.plan.is_enabled) {
      const ledger = {
        ...books,
        expenses,
        incomes,
        recurringExpenses,
        recurringIncomes,
        categories,
      };

      return { ledger, month: buildPlanMonth(ledger, now) };
    } else {
      return null;
    }
  }, [
    books,
    categories,
    expenses,
    incomes,
    now,
    recurringExpenses,
    recurringIncomes,
  ]);
};
