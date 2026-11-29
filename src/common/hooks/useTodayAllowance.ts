import { useMemo } from 'react';
import { getDaysInMonth } from 'date-fns';
import { useCategoriesData } from '@/common/contexts/DataContext';
import { useMonthlyPosition } from '@/common/hooks/useMonthlyPosition';
import {
  buildSavingsCategoryIds,
  countsAsEverydaySpending,
} from '@/constants/spending';
import { sumAmounts } from '@/constants/money';
import { toIsoDate } from '@/constants/dates';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';

export type TodayAllowance = {
  /** Today's share of what is safe to spend, as it stood when the day began. */
  allowance: number;
  /** What today's everyday spending has already taken from it. */
  spentToday: number;
};

/**
 * Today's allowance and what has gone from it, the yardstick Today's "Left
 * for today" tile reads (`paceAllowance` in useTodayGuidance). Null without a
 * budget, when there is no allowance to be inside.
 */
export const useTodayAllowanceOrNull = (
  expenses: Expense[],
  now: Date,
): TodayAllowance | null => {
  const { position } = useMonthlyPosition(expenses, now);
  const { expenseCategories } = useCategoriesData();

  return useMemo(
    () =>
      computeTodayAllowanceOrNull(
        position.available,
        expenses,
        expenseCategories,
        now,
      ),
    [position.available, expenses, expenseCategories, now],
  );
};

// Bills and money set aside are not a day running hot, so only everyday
// spending counts against the allowance, the same rule the pace chart uses.
const computeTodayAllowanceOrNull = (
  available: number | null,
  expenses: Expense[],
  categories: Category[],
  now: Date,
): TodayAllowance | null => {
  if (null === available) {
    return null;
  }

  const savingsCategoryIds = buildSavingsCategoryIds(categories);
  const today = toIsoDate(now);
  const spentToday = sumAmounts(
    expenses
      .filter((expense) => today === expense.date)
      .filter((expense) =>
        countsAsEverydaySpending(expense, savingsCategoryIds),
      )
      .map((expense) => expense.amount),
  );
  const daysRemaining = getDaysInMonth(now) - now.getDate() + 1;

  return {
    allowance: (available + spentToday) / daysRemaining,
    spentToday,
  };
};
