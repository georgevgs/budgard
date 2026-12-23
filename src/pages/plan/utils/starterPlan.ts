import { toIsoDate } from '@/constants/dates';
import { toMinorUnits } from '@/constants/money';
import { billsPerMonth } from '@/constants/planBills';
import { createClientId } from '@/constants/offlineQueue';
import type { TranslateFunction } from '@/constants/translate';
import { getRecentCategoryAverages } from '@/pages/plan/utils/recentCategoryAverages';
import type { NewAllocation, PlanBooks } from '@/types/BudgetPlan';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

type StarterInput = {
  // What to put aside each month, in minor units.
  savings: number;
  recurringExpenses: RecurringExpense[];
  currency: string;
  now: Date;
  t: TranslateFunction;
};

export type StarterPlan = {
  allocations: NewAllocation[];
  billLinks: { allocationId: string; ids: string[] }[];
};

// The first plan holds what comes off the income, bills paid every month,
// bills to save up for and savings. The rest is there to spend, limits on it
// can come later.
export const buildStarterPlan = (input: StarterInput): StarterPlan => {
  const active = input.recurringExpenses.filter((bill) => bill.active);
  const regular = active.filter((bill) => false === isOccasional(bill));
  const occasional = active.filter(isOccasional);
  const bills = draft(input, {
    name: input.t('fullPlan.starter.bills'),
    icon: '🏠',
    kind: 'fixed',
    amount_minor: billsPerMonth(regular, input.currency),
    position: 0,
  });
  const reserve = draft(input, {
    name: input.t('fullPlan.starter.reserve'),
    icon: '🗓️',
    kind: 'reserve',
    amount_minor: billsPerMonth(occasional, input.currency),
    position: 1,
  });
  const saved = draft(input, {
    name: input.t('fullPlan.starter.savings'),
    icon: '💰',
    kind: 'goal',
    amount_minor: input.savings,
    position: 2,
  });

  return {
    allocations: [bills, reserve, saved].filter(
      (item) => 0 < item.amount_minor,
    ),
    billLinks: [
      { allocationId: bills.id, ids: regular.map((bill) => bill.id) },
      { allocationId: reserve.id, ids: occasional.map((bill) => bill.id) },
    ].filter((link) => 0 < link.ids.length),
  };
};

// The savings goal from the settings, never more than the bills leave.
export const suggestSavings = (
  income: number,
  afterBills: number,
  savingsPct: number | null,
): number =>
  Math.max(
    Math.min(Math.round((income * (savingsPct ?? 0)) / 100), afterBills),
    0,
  );

const EVERYDAY = 'everyday';

// What an ordinary month costs besides the bills. Filed under one name, so the average is that of the whole and not a sum of
// rounded ones. A charge of an active bill is already in the bills.
export const usualSpending = (input: {
  expenses: Expense[];
  recurringExpenses: RecurringExpense[];
  categories: Category[];
  currency: string;
  now: Date;
}): number => {
  const everydayIds = input.categories
    .filter((category) => 'income' !== category.type)
    .filter((category) => 'savings' !== category.kind)
    .map((category) => category.id);
  const billIds = input.recurringExpenses
    .filter((bill) => bill.active)
    .map((bill) => bill.id);
  const rows = input.expenses
    .filter(
      (expense) =>
        false === billIds.includes(expense.recurring_expense_id ?? ''),
    )
    .filter((expense) => everydayIds.includes(expense.category_id ?? ''))
    .map((expense) => ({ ...expense, category_id: EVERYDAY }));
  const averages = getRecentCategoryAverages(rows, input.now, input.currency);

  return toMinorUnits(averages.get(EVERYDAY) ?? 0, input.currency);
};

export const isOccasional = (bill: RecurringExpense): boolean =>
  'quarterly' === bill.frequency ||
  'yearly' === bill.frequency ||
  1 < (bill.interval_count ?? 1);

const draft = (
  input: StarterInput,
  fields: Pick<
    NewAllocation,
    'name' | 'icon' | 'kind' | 'amount_minor' | 'position'
  >,
): NewAllocation => ({
  ...fields,
  id: createClientId(),
  cadence: 'monthly',
  payment_source_id: null,
  opening_minor: 0,
  starts_on: toIsoDate(input.now),
  target_minor: null,
  target_date: null,
  is_archived: false,
});

// The plan as the server is about to store it, the defaults included.
export const starterBooks = (
  currency: string,
  starter: StarterPlan,
  userId: string,
): PlanBooks => {
  const createdAt = new Date().toISOString();

  return {
    plan: {
      id: 'temp-plan',
      user_id: userId,
      is_enabled: true,
      allowance_period: 'monthly',
      currency,
      created_at: createdAt,
      updated_at: createdAt,
    },
    sources: [],
    allocations: starter.allocations.map((allocation) => ({
      ...allocation,
      user_id: userId,
      created_at: createdAt,
    })),
    fundings: [],
    snapshots: [],
  };
};
