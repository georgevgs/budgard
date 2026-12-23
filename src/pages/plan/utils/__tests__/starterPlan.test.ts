import { describe, expect, it } from 'vitest';
import {
  buildStarterPlan,
  suggestSavings,
  usualSpending,
} from '@/pages/plan/utils/starterPlan';
import type { TranslateFunction } from '@/constants/translate';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';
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

const NOW = new Date(2026, 11, 22);

const translate = (key: string) => key;

const spent = (amount: number, fields: Partial<Expense>): Expense[] =>
  ['09', '10', '11'].map(
    (month) =>
      ({
        id: `${month}-${amount.toString()}`,
        amount,
        type: 'expense',
        date: `2026-${month}-10`,
        ...fields,
      }) as Expense,
  );

const start = (savings: number, bills?: RecurringExpense[]) =>
  buildStarterPlan({
    savings,
    recurringExpenses: bills ?? [
      bill({}),
      bill({ id: 'car', frequency: 'yearly', amount: 240 }),
      bill({ id: 'old', active: false }),
    ],
    currency: 'EUR',
    now: NOW,
    t: translate as TranslateFunction,
  });

describe('buildStarterPlan', () => {
  it('holds bills, yearly bills apart, and savings, never a limit', () => {
    expect(
      start(15_000).allocations.map((item) => [item.kind, item.amount_minor]),
    ).toEqual([
      ['fixed', 60_000],
      ['reserve', 2000],
      ['goal', 15_000],
    ]);
  });

  it('leaves out what has nothing in it', () => {
    expect(start(0, [])).toEqual({ allocations: [], billLinks: [] });
  });

  it('links the active bills', () => {
    expect(start(0).billLinks.map((link) => link.ids)).toEqual([
      ['rent'],
      ['car'],
    ]);
  });
});

describe('suggestSavings', () => {
  it('follows the savings goal, never past what the bills leave', () => {
    expect(suggestSavings(150_000, 88_000, 10)).toBe(15_000);
    expect(suggestSavings(150_000, 8000, 10)).toBe(8000);
    expect(suggestSavings(150_000, -500, 10)).toBe(0);
    expect(suggestSavings(150_000, 88_000, null)).toBe(0);
  });
});

describe('usualSpending', () => {
  it('leaves out active bills and savings', () => {
    const usual = usualSpending({
      expenses: [
        ...spent(300.5, { category_id: 'food' }),
        ...spent(600, { category_id: 'food', recurring_expense_id: 'rent' }),
        ...spent(50, { category_id: 'food', recurring_expense_id: 'old' }),
        ...spent(80, { category_id: 'pot' }),
      ],
      recurringExpenses: [bill({}), bill({ id: 'old', active: false })],
      categories: [
        { id: 'food', kind: 'spending' },
        { id: 'pot', kind: 'savings' },
      ] as unknown as Category[],
      currency: 'EUR',
      now: NOW,
    });

    expect(usual).toBe(35_100);
  });
});
