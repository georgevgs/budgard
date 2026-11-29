import { useMemo } from 'react';
import { format } from 'date-fns';
import type { Expense } from '@/types/Expense';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { countsAsSpending } from '@/constants/spending';
import { sumAmounts } from '@/constants/money';

// Sums expenses for the current calendar month, grouped by category_id.
// Returns a Map keyed by category_id; categories with no expenses are absent.
// Uncategorised expenses (category_id === null/undefined) are dropped — they
// can't roll up against a per-category budget.
export const useCurrentMonthSpendingByCategory = (
  expenses: Expense[],
): Map<string, number> => {
  // monthKey must be a memo dep, and the shared clock re-renders at midnight,
  // otherwise an app left open across the 1st keeps reporting the previous
  // month's totals until something else re-renders. expense.date is
  // YYYY-MM-DD, so a prefix match avoids parseISO.
  const now = useCurrentDate();
  const monthKey = format(now, 'yyyy-MM');

  return useMemo(() => {
    const totals = new Map<string, number>();

    for (const expense of expenses) {
      if (!countsAsSpending(expense)) {
        continue;
      }
      if (!expense.category_id) {
        continue;
      }
      if (!expense.date.startsWith(monthKey)) {
        continue;
      }
      totals.set(
        expense.category_id,
        sumAmounts([totals.get(expense.category_id) ?? 0, expense.amount]),
      );
    }

    return totals;
  }, [expenses, monthKey]);
};
