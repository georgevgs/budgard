import { useMemo } from 'react';
import { format } from 'date-fns';
import {
  useCategoriesData,
  useDataConfig,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { computeUpcomingRecurringThisMonth } from '@/constants/forecast';
import { buildMonthlyPosition } from '@/constants/monthlyPosition';
import {
  buildSavingsCategoryIds,
  countsAsSpending,
  sumSpending,
} from '@/constants/spending';
import type { Expense } from '@/types/Expense';

export const useMonthlyPosition = (
  expenses: Expense[],
  now: Date = new Date(),
) => {
  const { monthlyBudget, defaultSavingsPct } = useDataConfig();
  const { recurringExpenses } = useRecurringData();
  const { expenseCategories } = useCategoriesData();
  const monthKey = format(now, 'yyyy-MM');

  const { position, upcomingBills } = useMemo(() => {
    const monthRows = expenses.filter(
      (expense) => expense.date.slice(0, 7) === monthKey,
    );
    const savingsCategoryIds = buildSavingsCategoryIds(expenseCategories);
    const savedRows = monthRows.filter((expense) =>
      savingsCategoryIds.has(expense.category_id ?? ''),
    );
    // A savings transfer written with is_excluded is left out of spending
    // totals, but the money still left the budget, so it counts as outflow.
    const savedOutsideSpending = sumAmountsOf(
      savedRows.filter((expense) => false === countsAsSpending(expense)),
    );
    const upcomingBills = computeUpcomingRecurringThisMonth(
      recurringExpenses,
      now,
      monthRows,
    );

    return {
      upcomingBills,
      position: buildMonthlyPosition({
        monthlyBudget,
        spent: sumSpending(monthRows) + savedOutsideSpending,
        committed: upcomingBills,
        savingsTargetPct: defaultSavingsPct,
        saved: sumAmountsOf(savedRows),
      }),
    };
  }, [
    defaultSavingsPct,
    expenseCategories,
    expenses,
    monthKey,
    monthlyBudget,
    now,
    recurringExpenses,
  ]);

  return { position, upcomingBills, monthKey };
};

const sumAmountsOf = (rows: Expense[]): number =>
  rows.reduce((sum, expense) => sum + expense.amount, 0);
