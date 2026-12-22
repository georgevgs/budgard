import { E2E_USER_ID } from './test';

type Dataset = Record<string, Record<string, unknown>[]>;

export const PRO_SUBSCRIPTION = {
  id: 'sub-1',
  status: 'active',
  current_period_end: new Date(Date.now() + 86_400_000 * 30).toISOString(),
  cancel_at_period_end: false,
};

// A month that uses every kind of allocation, with last month closed.
export const seedPlan = (data: Dataset, period: 'weekly' | 'monthly') => {
  data.subscriptions.push(PRO_SUBSCRIPTION);
  data.budget_plans.push(
    owned({
      id: 'plan-1',
      is_enabled: true,
      allowance_period: period,
      currency: 'EUR',
      created_at: `${monthsFromNow(-1)}T09:00:00Z`,
      updated_at: `${monthsFromNow(-1)}T09:00:00Z`,
    }),
  );
  data.payment_sources.push(
    owned({ id: 'src-1', name: 'Household account' }),
    owned({ id: 'src-2', name: 'Savings account' }),
  );
  data.plan_allocations.push(
    allocation('al-food', 'Everyday', '🛒', 'flexible', 12_000, 0, {
      cadence: 'weekly',
    }),
    allocation('al-fun', 'Going out', '🍔', 'flexible', 20_000, 1),
    allocation('al-bills', 'Monthly bills', '🏠', 'fixed', 12_290, 2, {
      payment_source_id: 'src-1',
    }),
    allocation('al-car', 'Car insurance', '🚗', 'reserve', 4000, 3, {
      payment_source_id: 'src-2',
      opening_minor: 12_000,
    }),
    allocation('al-fund', 'Index fund', '📈', 'investment', 25_000, 4),
    allocation('al-trip', 'Summer trip', '✈️', 'goal', 15_000, 5, {
      payment_source_id: 'src-2',
      opening_minor: 30_000,
      target_minor: 150_000,
      target_date: monthsFromNow(6),
    }),
  );
  data.plan_fundings.push(
    funding('al-car', -1, 4000),
    funding('al-fund', -1, 25_000),
    funding('al-trip', -1, 15_000),
    funding('al-trip', 0, 15_000),
  );
  data.recurring_expenses.push(
    owned({
      id: 'rec-car',
      type: 'expense',
      description: 'Car insurance',
      amount: 480,
      frequency: 'yearly',
      interval_count: 1,
      start_date: monthsFromNow(4),
      active: true,
      category_id: 'cat-transport',
      allocation_id: 'al-car',
    }),
  );
  link(data.recurring_expenses, ['rec-1', 'rec-2', 'rec-3'], 'al-bills');
  link(data.categories, ['cat-groceries'], 'al-food');
  link(data.categories, ['cat-transport'], 'al-fun');
};

const link = (
  rows: Record<string, unknown>[],
  ids: string[],
  allocationId: string,
) => {
  rows
    .filter((row) => ids.includes(row.id as string))
    .forEach((row) => Object.assign(row, { allocation_id: allocationId }));
};

const owned = (fields: Record<string, unknown>) => ({
  user_id: E2E_USER_ID,
  created_at: new Date().toISOString(),
  ...fields,
});

const allocation = (
  id: string,
  name: string,
  icon: string,
  kind: string,
  amount: number,
  position: number,
  fields: Record<string, unknown> = {},
) =>
  owned({
    id,
    name,
    icon,
    kind,
    amount_minor: amount,
    position,
    cadence: 'monthly',
    payment_source_id: null,
    opening_minor: 0,
    starts_on: monthsFromNow(-1),
    target_minor: null,
    target_date: null,
    is_archived: false,
    ...fields,
  });

const funding = (allocationId: string, months: number, amount: number) =>
  owned({
    id: `fund-${allocationId}-${months}`,
    allocation_id: allocationId,
    month: monthsFromNow(months),
    amount_minor: amount,
  });

const monthsFromNow = (months: number): string => {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + months, 1);

  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-01`;
};
