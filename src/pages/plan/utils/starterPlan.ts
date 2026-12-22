import { billsPerMonth } from '@/constants/planBills';
import { createClientId } from '@/constants/offlineQueue';
import type { TranslateFunction } from '@/constants/translate';
import type { NewAllocation } from '@/types/BudgetPlan';
import type { Category } from '@/types/Category';
import type { RecurringExpense } from '@/types/RecurringExpense';

type StarterInput = {
  // What the month has to cover: the simple budget, or the expected income.
  monthlyTotal: number;
  savingsPct: number | null;
  recurringExpenses: RecurringExpense[];
  categories: Category[];
  currency: string;
  startsOn: string;
  t: TranslateFunction;
};

export type StarterPlan = {
  allocations: NewAllocation[];
  billLinks: { allocationId: string; ids: string[] }[];
  categoryLinks: { allocationId: string; ids: string[] }[];
};

// The first plan is made of what the app already knows, so nobody starts from
// an empty form: bills paid every month, bills to save up for, savings, and
// the rest as everyday money.
export const buildStarterPlan = (input: StarterInput): StarterPlan => {
  const active = input.recurringExpenses.filter((bill) => bill.active);
  const regular = active.filter((bill) => false === isOccasional(bill));
  const occasional = active.filter(isOccasional);
  const savings = Math.round(
    (input.monthlyTotal * (input.savingsPct ?? 0)) / 100,
  );
  const billShare = billsPerMonth(regular, input.currency);
  const reserveShare = billsPerMonth(occasional, input.currency);
  const everyday = draft(input, {
    name: input.t('fullPlan.starter.everyday'),
    icon: '🛒',
    kind: 'flexible',
    amount_minor: Math.max(
      input.monthlyTotal - billShare - reserveShare - savings,
      0,
    ),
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
        ids: input.categories
          .filter((category) => 'savings' !== category.kind)
          .map((category) => category.id),
      },
    ],
  };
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
  starts_on: input.startsOn,
  target_minor: null,
  target_date: null,
  is_archived: false,
});
