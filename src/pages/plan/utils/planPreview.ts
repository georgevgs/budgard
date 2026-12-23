import {
  buildPlanMonth,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import { toIsoDate } from '@/constants/dates';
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
  // What to put aside each month, in minor units.
  savings: number;
  currency: string;
  now: Date;
  t: TranslateFunction;
};

export type PlanPreview = { starter: StarterPlan; month: PlanMonth };

// The month as Plan will show it once the plan is used, through the same
// engine, so the setup and the screen after it cannot disagree.
export const buildPlanPreview = ({
  rows,
  savings,
  currency,
  now,
  t,
}: PreviewInput): PlanPreview => {
  const starter = buildStarterPlan({
    savings,
    recurringExpenses: rows.recurringExpenses,
    currency,
    now,
    t,
  });

  return {
    starter,
    month: buildPlanMonth(
      { ...starterBooks(currency, starter, ''), ...rows },
      now,
    ),
  };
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
