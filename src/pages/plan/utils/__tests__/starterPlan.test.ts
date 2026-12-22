import { describe, expect, it } from 'vitest';
import { buildStarterPlan } from '@/pages/plan/utils/starterPlan';
import type { TranslateFunction } from '@/constants/translate';
import type { Category } from '@/types/Category';
import type { RecurringExpense } from '@/types/RecurringExpense';

const bill = (fields: Partial<RecurringExpense>): RecurringExpense => ({
  id: 'rent',
  user_id: 'u',
  amount: 600,
  description: 'Rent',
  frequency: 'monthly',
  start_date: '2026-01-01',
  created_at: '',
  active: true,
  ...fields,
});

const translate = (key: string) => key;

const start = (monthlyTotal: number, savingsPct: number | null = null) =>
  buildStarterPlan({
    monthlyTotal,
    savingsPct,
    recurringExpenses: [
      bill({}),
      bill({ id: 'car', frequency: 'yearly', amount: 240 }),
      bill({ id: 'old', active: false }),
    ],
    categories: [
      { id: 'food', kind: 'spending' },
      { id: 'pot', kind: 'savings' },
    ] as unknown as Category[],
    currency: 'EUR',
    startsOn: '2026-12-22',
    t: translate as TranslateFunction,
  });

describe('buildStarterPlan', () => {
  it('assigns the whole month and keeps yearly bills apart', () => {
    // 1.500 a month: 600 rent, 20 for the car, 150 saved, the rest is free.
    expect(
      start(150_000, 10).allocations.map((item) => item.amount_minor),
    ).toEqual([73_000, 60_000, 2000, 15_000]);
    // Bills above the income leave nothing free, never a negative amount.
    expect(start(1500).allocations[0].amount_minor).toBe(0);
  });

  it('links active bills and everyday categories, never the savings ones', () => {
    const starter = start(150_000);

    expect(starter.billLinks.map((link) => link.ids)).toEqual([
      ['rent'],
      ['car'],
    ]);
    expect(starter.categoryLinks[0].ids).toEqual(['food']);
  });

  it('leaves out allocations with nothing in them', () => {
    const kinds = start(150_000).allocations.map((item) => item.kind);

    expect(kinds).toEqual(['flexible', 'fixed', 'reserve']);
  });
});
