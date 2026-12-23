import { describe, expect, it } from 'vitest';
import type { PlanLedger } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import { buildPlanReview, isUnchanged } from '@/pages/plan/utils/planReview';
import type { PlanAllocation } from '@/types/BudgetPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

const translate = (key: string) => key;

const NOW = new Date(2026, 11, 22);

const allocation = (fields: Partial<PlanAllocation>): PlanAllocation => ({
  id: 'bills',
  user_id: 'u',
  name: 'Home',
  icon: null,
  kind: 'fixed',
  cadence: 'monthly',
  amount_minor: 60_000,
  payment_source_id: null,
  opening_minor: 0,
  starts_on: '2026-12-01',
  target_minor: null,
  target_date: null,
  position: 0,
  is_archived: false,
  created_at: '',
  ...fields,
});

const TRIP = allocation({
  id: 'trip',
  kind: 'goal',
  amount_minor: 15_000,
  position: 1,
});

const bill = (fields: Partial<RecurringExpense>): RecurringExpense => ({
  id: 'rent',
  user_id: 'u',
  amount: 600,
  description: 'Rent',
  frequency: 'monthly',
  start_date: '2026-01-01',
  created_at: '',
  active: true,
  allocation_id: 'bills',
  ...fields,
});

const PHONE = bill({ id: 'phone', amount: 20, allocation_id: null });

const review = (
  allocations: PlanAllocation[],
  recurringExpenses: RecurringExpense[],
  amounts: Record<string, number> = {},
  firstSavings = 0,
) =>
  buildPlanReview({
    ledger: {
      plan: { currency: 'EUR', allowance_period: 'monthly' },
      sources: [],
      allocations,
      fundings: [],
      snapshots: [],
      expenses: [],
      incomes: [],
      recurringExpenses,
      recurringIncomes: [bill({ id: 'pay', amount: 2000 })],
      categories: [],
    } as unknown as PlanLedger,
    amounts,
    firstSavings,
    now: NOW,
    t: translate as TranslateFunction,
  });

describe('buildPlanReview', () => {
  it('changes nothing when every answer stays the same', () => {
    const { change, month } = review([allocation({}), TRIP], [bill({})], {
      trip: 15_000,
    });

    expect(isUnchanged(change)).toBe(true);
    expect(month.toSpend.total).toBe(125_000);
  });

  it('adds a loose bill to the monthly bills and links it', () => {
    const { change, month } = review(
      [allocation({}), TRIP],
      [
        bill({}),
        PHONE,
        bill({ id: 'old', active: false, allocation_id: null }),
      ],
    );

    expect(change).toEqual({
      updated: [{ id: 'bills', amount_minor: 62_000 }],
      created: [],
      billLinks: [{ allocationId: 'bills', ids: ['phone'] }],
    });
    expect(month.toSpend.total).toBe(123_000);
  });

  it('gives a yearly bill its own place, not another bill it saves for', () => {
    const car = allocation({ id: 'car', name: 'Car', kind: 'reserve' });
    const { change } = review(
      [allocation({}), car],
      [bill({}), { ...PHONE, frequency: 'yearly', amount: 120 }],
    );

    expect(change.updated).toEqual([]);
    expect(change.created).toMatchObject([
      { kind: 'reserve', amount_minor: 1000 },
    ]);
    expect(change.billLinks).toEqual([
      { allocationId: change.created[0].id, ids: ['phone'] },
    ]);
  });

  it('takes a bill whose allocation was removed', () => {
    const { change } = review(
      [allocation({}), allocation({ id: 'gone', is_archived: true })],
      [{ ...PHONE, allocation_id: 'gone' }],
    );

    expect(change.billLinks).toEqual([
      { allocationId: 'bills', ids: ['phone'] },
    ]);
  });

  it('writes only the saving that changed', () => {
    const fund = { ...TRIP, id: 'fund' };
    const { change } = review([allocation({}), TRIP, fund], [bill({})], {
      trip: 0,
      fund: 15_000,
    });

    expect(change.updated).toEqual([{ id: 'trip', amount_minor: 0 }]);
  });

  it('starts the first saving after what the plan already has', () => {
    const { change } = review(
      [allocation({ position: 4 })],
      [bill({})],
      {},
      5000,
    );

    expect(change.created).toMatchObject([
      { kind: 'goal', amount_minor: 5000 },
    ]);
    expect(change.created[0].position).toBeGreaterThan(4);
  });
});
