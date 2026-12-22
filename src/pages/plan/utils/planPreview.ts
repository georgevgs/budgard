import {
  buildPlanMonth,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import { toIsoDate } from '@/constants/dates';
import { toMinorUnits } from '@/constants/money';
import type { TranslateFunction } from '@/constants/translate';
import {
  buildStarterPlan,
  starterBooks,
  type StarterPlan,
} from '@/pages/plan/utils/starterPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

type PreviewInput = {
  // The rows the app holds, everything of a ledger but the plan itself.
  rows: Pick<
    PlanLedger,
    | 'expenses'
    | 'incomes'
    | 'recurringExpenses'
    | 'recurringIncomes'
    | 'categories'
  >;
  monthlyBudget: number | null;
  savingsPct: number | null;
  currency: string;
  now: Date;
  t: TranslateFunction;
};

export type PlanPreview = { starter: StarterPlan; month: PlanMonth };

// The month as Plan will show it once the plan is used, through the same
// engine, so the preview and the screen after it cannot disagree.
export const buildPlanPreview = (input: PreviewInput): PlanPreview => {
  const { rows, currency, now, t } = input;
  const monthOf = (starter: StarterPlan) =>
    buildPlanMonth({ ...starterBooks(currency, starter, ''), ...rows }, now);
  const empty = monthOf(NO_STARTER);
  const starter = buildStarterPlan({
    income: empty.incomeReceived + empty.incomeExpected,
    monthlyBudget: toMinorOrNull(input.monthlyBudget, currency),
    savingsPct: input.savingsPct,
    expenses: rows.expenses,
    recurringExpenses: rows.recurringExpenses,
    categories: rows.categories.filter(
      (category) => 'income' !== category.type,
    ),
    currency,
    now,
    t,
  });

  return { starter, month: monthOf(starter) };
};

const NO_STARTER: StarterPlan = {
  spendingBasis: 'rest',
  allocations: [],
  billLinks: [],
  categoryLinks: [],
};

// The schedule a typed income becomes. It starts today, so it counts this
// month and Payday can confirm it.
export const salaryDraft = (
  amount: number,
  now: Date,
  t: TranslateFunction,
): Pick<
  RecurringExpense,
  'amount' | 'description' | 'frequency' | 'start_date' | 'active'
> => ({
  amount,
  description: t('fullPlan.start.salary'),
  frequency: 'monthly',
  start_date: toIsoDate(now),
  active: true,
});

const toMinorOrNull = (
  amount: number | null,
  currency: string,
): number | null => {
  if (null === amount) {
    return null;
  } else {
    return toMinorUnits(amount, currency);
  }
};
