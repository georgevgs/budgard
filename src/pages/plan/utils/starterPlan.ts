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
  // The month's income and the simple budget, in minor units.
  income: number;
  monthlyBudget: number | null;
  savingsPct: number | null;
  expenses: Expense[];
  recurringExpenses: RecurringExpense[];
  categories: Category[];
  currency: string;
  now: Date;
  t: TranslateFunction;
};

// Where the spending money comes from: what was really spent, the simple
// budget, or what the bills and savings leave.
export type SpendingBasis = 'average' | 'budget' | 'rest';

export type StarterPlan = {
  spendingBasis: SpendingBasis;
  allocations: NewAllocation[];
  billLinks: { allocationId: string; ids: string[] }[];
  categoryLinks: { allocationId: string; ids: string[] }[];
};

// The first plan is made of what the app already knows, so nobody starts from
// an empty form: bills paid every month, bills to save up for, everyday money
// and savings. Savings never push the plan over the income.
export const buildStarterPlan = (input: StarterInput): StarterPlan => {
  const active = input.recurringExpenses.filter((bill) => bill.active);
  const regular = active.filter((bill) => false === isOccasional(bill));
  const occasional = active.filter(isOccasional);
  const billShare = billsPerMonth(regular, input.currency);
  const reserveShare = billsPerMonth(occasional, input.currency);
  const categories = input.categories.filter(
    (category) => 'savings' !== category.kind,
  );
  const afterBills = input.income - billShare - reserveShare;
  const savingsGoal = Math.round(
    (input.income * (input.savingsPct ?? 0)) / 100,
  );
  const spending = decideSpending(input, categories, {
    bills: billShare + reserveShare,
    rest: afterBills - savingsGoal,
  });
  const savings = Math.max(
    Math.min(savingsGoal, afterBills - spending.amount),
    0,
  );
  const everyday = draft(input, {
    name: input.t('fullPlan.starter.everyday'),
    icon: '🛒',
    kind: 'flexible',
    amount_minor: spending.amount,
    position: 0,
  });
  const bills = draft(input, {
    name: input.t('fullPlan.starter.bills'),
    icon: '🏠',
    kind: 'fixed',
    amount_minor: billShare,
    position: 1,
  });
  const reserve = draft(input, {
    name: input.t('fullPlan.starter.reserve'),
    icon: '🗓️',
    kind: 'reserve',
    amount_minor: reserveShare,
    position: 2,
  });
  const saved = draft(input, {
    name: input.t('fullPlan.starter.savings'),
    icon: '💰',
    kind: 'goal',
    amount_minor: savings,
    position: 3,
  });

  return {
    spendingBasis: spending.basis,
    allocations: [everyday, bills, reserve, saved].filter(
      (item) => everyday === item || 0 < item.amount_minor,
    ),
    billLinks: [
      { allocationId: bills.id, ids: regular.map((bill) => bill.id) },
      { allocationId: reserve.id, ids: occasional.map((bill) => bill.id) },
    ].filter((link) => 0 < link.ids.length),
    categoryLinks: [
      {
        allocationId: everyday.id,
        ids: categories.map((category) => category.id),
      },
    ],
  };
};

const decideSpending = (
  input: StarterInput,
  categories: Category[],
  month: { bills: number; rest: number },
): { basis: SpendingBasis; amount: number } => {
  const average = usualSpending(input, categories);
  if (0 < average) {
    return { basis: 'average', amount: average };
  } else if (null !== input.monthlyBudget) {
    return {
      basis: 'budget',
      amount: Math.max(input.monthlyBudget - month.bills, 0),
    };
  } else {
    return { basis: 'rest', amount: Math.max(month.rest, 0) };
  }
};

const EVERYDAY = 'everyday';

// Filed under one name, so the average is that of the whole and not a sum of
// rounded ones. A charge of an active bill is already in the bills.
const usualSpending = (input: StarterInput, categories: Category[]): number => {
  const everydayIds = categories.map((category) => category.id);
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
