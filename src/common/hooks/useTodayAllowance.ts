import { useMemo } from 'react';
import { differenceInCalendarDays, getDaysInMonth } from 'date-fns';
import {
  usePlanMonthOrNull,
  type ActivePlan,
} from '@/common/hooks/usePlanMonth';
import { resolveAllocationIdOrNull } from '@/constants/budgetPlan';
import { useCategoriesData } from '@/common/contexts/DataContext';
import { useMonthlyPosition } from '@/common/hooks/useMonthlyPosition';
import {
  buildSavingsCategoryIds,
  countsAsEverydaySpending,
  countsAsSpending,
} from '@/constants/spending';
import { fromMinorUnits, sumAmounts } from '@/constants/money';
import { parseIsoDate, toIsoDate } from '@/constants/dates';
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
  const active = usePlanMonthOrNull(expenses, now);

  return useMemo(() => {
    if (null !== active) {
      return planAllowance(active, now);
    } else {
      return computeTodayAllowanceOrNull(
        position.available,
        expenses,
        expenseCategories,
        now,
      );
    }
  }, [active, position.available, expenses, expenseCategories, now]);
};

// The plan's week or month, shared over the days it has left. Only rows paid
// from spending money count as spent today.
const planAllowance = (active: ActivePlan, now: Date): TodayAllowance => {
  const { ledger, month } = active;
  const { currency } = ledger.plan;
  const today = toIsoDate(now);
  const saved = month.allocations
    .filter((item) => 'flexible' !== item.allocation.kind)
    .map((item) => item.allocation.id);
  const spentToday = sumAmounts(
    ledger.expenses
      .filter((expense) => today === expense.date && countsAsSpending(expense))
      .filter((expense) => {
        const id = resolveAllocationIdOrNull(
          expense,
          ledger.recurringExpenses,
          ledger.categories,
        );

        return null === id || false === saved.includes(id);
      })
      .map((expense) => expense.amount),
    currency,
  );
  const daysLeft =
    differenceInCalendarDays(parseIsoDate(month.allowance.range.to), now) + 1;

  return {
    allowance:
      (fromMinorUnits(month.allowance.left, currency) + spentToday) / daysLeft,
    spentToday,
  };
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
