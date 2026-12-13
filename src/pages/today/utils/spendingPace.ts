import { getDaysInMonth } from 'date-fns';
import { sumAmounts } from '@/constants/money';
import { countsAsEverydaySpending, sumSpending } from '@/constants/spending';
import type { Expense } from '@/types/Expense';

// Points of the everyday budget used beyond the share of the month gone.
const PACE_AHEAD_POINTS = 8;
const PACE_BEHIND_POINTS = 5;

type PaceBand = 'ahead' | 'even' | 'behind';

export type SpendingPace = {
  everydaySpent: number;
  everydayBudget: number | null;
  everydayProgress: number;
  timeProgress: number;
  band: PaceBand;
};

type PaceInput = {
  monthExpenses: Expense[];
  savingsCategoryIds: ReadonlySet<string>;
  monthlyBudget: number | null;
  upcomingThisMonth: number;
  now: Date;
};

// Pace is measured on everyday spending only. Recurring bills land as real
// expenses on their due date, so rent hitting on the 1st used to read as
// "60% of the budget gone on day 1" and the hero cried "watch the pace"
// for a fortnight while the user spent nothing. Fixed costs were always
// planned; they say nothing about how fast you are going.
//
// Money moved into a savings category is left out for the same reason: it
// is not consumed, and setting some aside must not read as a fast month.
export const computeSpendingPace = (input: PaceInput): SpendingPace => {
  const { monthExpenses, savingsCategoryIds, monthlyBudget, now } = input;
  const everydaySpent = sumAmounts(
    monthExpenses
      .filter((expense) =>
        countsAsEverydaySpending(expense, savingsCategoryIds),
      )
      .map((expense) => expense.amount),
  );
  const recurringSpent = sumSpending(
    monthExpenses.filter(
      (expense) =>
        null !== expense.recurring_expense_id &&
        undefined !== expense.recurring_expense_id,
    ),
  );
  const everydayBudget = computeEverydayBudgetOrNull(
    monthlyBudget,
    recurringSpent + input.upcomingThisMonth,
  );
  const timeProgress = (now.getDate() * 100) / getDaysInMonth(now);
  const everydayProgress = computeEverydayProgress(
    everydaySpent,
    everydayBudget,
  );

  return {
    everydaySpent,
    everydayBudget,
    everydayProgress,
    timeProgress,
    band: decideBand(everydayBudget, everydayProgress - timeProgress),
  };
};

// What is left to spend freely once every bill due this month is set aside.
// Can be zero or less when fixed costs eat the whole budget.
const computeEverydayBudgetOrNull = (
  monthlyBudget: number | null,
  fixedCosts: number,
): number | null => {
  if (null === monthlyBudget) {
    return null;
  } else {
    return monthlyBudget - fixedCosts;
  }
};

const hasEverydayBudget = (everydayBudget: number | null): boolean =>
  null !== everydayBudget && 0 < everydayBudget;

const computeEverydayProgress = (
  everydaySpent: number,
  everydayBudget: number | null,
): number => {
  if (null !== everydayBudget && 0 < everydayBudget) {
    return (everydaySpent * 100) / everydayBudget;
  } else {
    return 0;
  }
};

const decideBand = (
  everydayBudget: number | null,
  difference: number,
): PaceBand => {
  if (hasEverydayBudget(everydayBudget)) {
    return classifyDifference(difference);
  } else {
    // Fixed costs eat the budget, there is no everyday pace to run ahead.
    return 'even';
  }
};

const classifyDifference = (difference: number): PaceBand => {
  if (PACE_AHEAD_POINTS < difference) {
    return 'ahead';
  } else if (difference <= -PACE_BEHIND_POINTS) {
    return 'behind';
  } else {
    return 'even';
  }
};
