import { describe, expect, it } from 'vitest';
import { buildStarterPlan } from '@/pages/plan/utils/starterPlan';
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

const start = (
  income: number,
  savingsPct: number | null = null,
  known: { monthlyBudget?: number; expenses?: Expense[] } = {},
) =>
  buildStarterPlan({
    income,
    monthlyBudget: known.monthlyBudget ?? null,
    savingsPct,
    expenses: known.expenses ?? [],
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
    now: new Date(2026, 11, 22),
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

  it('takes everyday money from what was really spent, bills and savings aside', () => {
    const expenses = [
      ...spent(300.5, { category_id: 'food' }),
      ...spent(600, { category_id: 'food', recurring_expense_id: 'rent' }),
      ...spent(50, { category_id: 'food', recurring_expense_id: 'old' }),
      ...spent(80, { category_id: 'pot' }),
    ];
    const starter = start(150_000, null, { expenses, monthlyBudget: 90_000 });

    expect(starter.spendingBasis).toBe('average');
    expect(starter.allocations[0].amount_minor).toBe(35_100);
  });

  it('falls back to the simple budget without the bills', () => {
    const starter = start(150_000, null, { monthlyBudget: 90_000 });

    expect(starter.spendingBasis).toBe('budget');
    expect(starter.allocations[0].amount_minor).toBe(28_000);
  });

  it('saves only what is left, never more than the income', () => {
    const expenses = spent(800, { category_id: 'food' });
    const savingsOf = (income: number) =>
      start(income, 10, { expenses })
        .allocations.filter((item) => 'goal' === item.kind)
        .map((item) => item.amount_minor);

    expect(savingsOf(150_000)).toEqual([8000]);
    expect(savingsOf(140_000)).toEqual([]);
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
