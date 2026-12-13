import { useMemo } from 'react';
import { format, getDaysInMonth, subDays } from 'date-fns';
import {
  useCategoriesData,
  useDataConfig,
  useIncomesData,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { useSpendingInsights } from '@/pages/today/hooks/useSpendingInsights';
import { useMonthlyPosition } from '@/common/hooks/useMonthlyPosition';
import { computeUpcomingRecurringThisMonth } from '@/constants/forecast';
import { buildUpcomingBills } from '@/pages/today/utils/upcomingBills';
import {
  computeSpendingPace,
  type SpendingPace,
} from '@/pages/today/utils/spendingPace';
import type { Expense } from '@/types/Expense';
import {
  buildSavingsCategoryIds,
  countsAsEverydaySpending,
  sumSpending,
} from '@/constants/spending';
import { buildBaseline } from '@/constants/baseline';

export type TodayStatus = 'comfortable' | 'watchful' | 'tight' | 'noBudget';

export type RecentActivityItem = {
  transaction: Expense;
  kind: 'expense' | 'income';
};

export const useTodayGuidance = (
  expenses: Expense[],
  now: Date = new Date(),
) => {
  const incomes = useIncomesData();
  const { expenseCategories } = useCategoriesData();
  const { recurringExpenses } = useRecurringData();
  const { monthlyBudget, defaultCurrency } = useDataConfig();
  const { position } = useMonthlyPosition(expenses, now);
  const monthKey = format(now, 'yyyy-MM');

  const model = useMemo(() => {
    const monthExpenses = expenses.filter(
      (expense) => expense.date.slice(0, 7) === monthKey,
    );
    const spentThisMonth = sumTransactions(monthExpenses);
    const upcomingThisMonth = computeUpcomingRecurringThisMonth(
      recurringExpenses,
      now,
      monthExpenses,
    );
    const safeToSpend = position.available;
    const daysRemaining = getDaysInMonth(now) - now.getDate() + 1;
    const savingsCategoryIds = buildSavingsCategoryIds(expenseCategories);
    const typicalDay = computeTypicalDayOrNull(
      expenses,
      savingsCategoryIds,
      now,
    );
    const pace = computeSpendingPace({
      monthExpenses,
      savingsCategoryIds,
      monthlyBudget,
      upcomingThisMonth,
      now,
    });
    const status = resolveStatus({ monthlyBudget, safeToSpend, pace });

    return {
      spentThisMonth,
      // What the budget ring reads: the same outflow Plan's decision card
      // splits into Spent / Due / Save, never below zero. `spentThisMonth` is
      // spending alone, for month-on-month comparison, and a refund-heavy
      // month could take it negative — which drew a ring of negative length.
      budgetSpent: position.spent,
      upcomingThisMonth,
      safeToSpend,
      typicalDay,
      daysRemaining,
      timeProgress: pace.timeProgress,
      pace,
      status,
      upcomingWeek: buildUpcomingBills(recurringExpenses, now, {
        withinDays: 7,
        limit: 3,
      }),
      recentActivity: buildRecentActivity(expenses, incomes),
    };
  }, [
    expenseCategories,
    expenses,
    incomes,
    monthKey,
    monthlyBudget,
    now,
    position.available,
    position.spent,
    recurringExpenses,
  ]);

  const { upcomingThisMonth, pace, ...today } = model;
  const insights = useSpendingInsights({
    expenses,
    pace,
    safeToSpend: model.safeToSpend,
    monthComparison: {
      thisMonthAmount: model.spentThisMonth,
    },
    upcomingThisMonth,
    categories: expenseCategories,
    defaultCurrency,
  });

  return {
    ...today,
    insights: insights.slice(0, 2),
    greeting: resolveGreeting(now.getHours()),
    currency: defaultCurrency,
  };
};

const sumTransactions = (transactions: Expense[]): number =>
  sumSpending(transactions);

const TYPICAL_DAY_WINDOW = 60;

// What an ordinary day actually costs this person, from their own recent
// history. Over plan there is no allowance left to quote, and a screen that
// only says "you are past your plan" delivers a verdict and no way forward,
// this is the way forward.
//
// The median of the days money actually left the account. Days with no
// spending are left out on purpose: including them would halve the figure and
// describe an average day nobody has, rather than the shape of a normal one.
// Everyday spending only, like the pace beside it: rent day and a savings
// transfer are not an ordinary day.
const computeTypicalDayOrNull = (
  expenses: Expense[],
  savingsCategoryIds: ReadonlySet<string>,
  now: Date,
): number | null => {
  const cutoff = format(subDays(now, TYPICAL_DAY_WINDOW), 'yyyy-MM-dd');
  const byDay = new Map<string, number>();

  for (const expense of expenses) {
    if (
      expense.date < cutoff ||
      false === countsAsEverydaySpending(expense, savingsCategoryIds)
    ) {
      continue;
    }
    byDay.set(expense.date, (byDay.get(expense.date) ?? 0) + expense.amount);
  }

  const days = [...byDay.values()].filter((total) => total > 0);
  const baseline = buildBaseline(days);
  if (baseline.count < 5) {
    return null;
  }

  return baseline.median;
};

type StatusInput = {
  monthlyBudget: number | null;
  safeToSpend: number | null;
  pace: SpendingPace;
};

const resolveStatus = (input: StatusInput): TodayStatus => {
  if (null === input.monthlyBudget) {
    return 'noBudget';
  }
  if (null !== input.safeToSpend && input.safeToSpend < 0) {
    return 'tight';
  }
  if ('ahead' === input.pace.band) {
    return 'watchful';
  }

  return 'comfortable';
};

const buildRecentActivity = (
  expenses: Expense[],
  incomes: Expense[],
): RecentActivityItem[] => {
  const expenseItems = expenses.map((transaction) => ({
    transaction,
    kind: 'expense' as const,
  }));
  const incomeItems = incomes.map((transaction) => ({
    transaction,
    kind: 'income' as const,
  }));

  return [...expenseItems, ...incomeItems]
    .sort((a, b) => {
      const dateCompare = b.transaction.date.localeCompare(a.transaction.date);
      if (dateCompare !== 0) {
        return dateCompare;
      }

      return b.transaction.created_at.localeCompare(a.transaction.created_at);
    })
    .slice(0, 4);
};

const resolveGreeting = (hour: number): 'morning' | 'afternoon' | 'evening' => {
  if (hour < 12) {
    return 'morning';
  }
  if (hour < 18) {
    return 'afternoon';
  }

  return 'evening';
};
