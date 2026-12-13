import { describe, it, expect } from 'vitest';
import { computeSpendingPace } from '@/pages/today/utils/spendingPace';
import type { Expense } from '@/types/Expense';

// 15 June 2026 is day 15 of 30, so time progress is exactly 50.
const NOW = new Date(2026, 5, 15);

const row = (amount: number, overrides: Partial<Expense> = {}): Expense => ({
  id: crypto.randomUUID(),
  amount,
  date: '2026-06-10',
  description: 'Test',
  user_id: 'u1',
  created_at: '2026-06-10T09:00:00Z',
  ...overrides,
});

const pace = (
  monthExpenses: Expense[],
  overrides: Partial<Parameters<typeof computeSpendingPace>[0]> = {},
) =>
  computeSpendingPace({
    monthExpenses,
    savingsCategoryIds: new Set(),
    monthlyBudget: 1000,
    upcomingThisMonth: 0,
    now: NOW,
    ...overrides,
  });

describe('computeSpendingPace', () => {
  it.each([
    [550, 55, 'even'],
    [570, 57, 'even'],
    [580, 58, 'even'],
    [581, 58.1, 'ahead'],
    [450, 45, 'behind'],
    [451, 45.1, 'even'],
  ])(
    'spending %d is %d percent of the budget, band %s',
    (amount, progress, band) => {
      const result = pace([row(amount)]);

      expect(result.timeProgress).toBe(50);
      expect(result.everydayProgress).toBeCloseTo(progress, 10);
      expect(result.band).toBe(band);
    },
  );

  it('keeps a recurring bill out of everyday spending and out of the budget', () => {
    const result = pace([
      row(600, { recurring_expense_id: 'r1', date: '2026-06-01' }),
    ]);

    expect(result.everydayBudget).toBe(400);
    expect(result.everydaySpent).toBe(0);
  });

  it('keeps bills still due out of the everyday budget', () => {
    const result = pace([], { upcomingThisMonth: 250 });

    expect(result.everydayBudget).toBe(750);
  });

  it('leaves a savings category out of everyday spending', () => {
    const result = pace(
      [row(300, { category_id: 'savings' }), row(100, { category_id: 'food' })],
      { savingsCategoryIds: new Set(['savings']) },
    );

    expect(result.everydaySpent).toBe(100);
  });

  it('has no everyday budget and an even pace without a monthly budget', () => {
    const result = pace([row(900)], { monthlyBudget: null });

    expect(result.everydayBudget).toBeNull();
    expect(result.band).toBe('even');
  });

  it('has an even pace when fixed costs eat the whole budget', () => {
    const result = pace([
      row(1000, { recurring_expense_id: 'r1', date: '2026-06-01' }),
      row(500),
    ]);

    expect(result.everydayProgress).toBe(0);
    expect(result.band).toBe('even');
  });
});
