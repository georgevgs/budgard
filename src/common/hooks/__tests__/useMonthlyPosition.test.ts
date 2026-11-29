import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useMonthlyPosition } from '@/common/hooks/useMonthlyPosition';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';

const SAVINGS_CATEGORY = {
  id: 'savings-cat',
  name: 'Savings',
  kind: 'savings',
  type: 'expense',
} as Category;

vi.mock('@/common/contexts/DataContext', () => ({
  useRecurringData: () => ({ recurringExpenses: [] }),
  useCategoriesData: () => ({ expenseCategories: [SAVINGS_CATEGORY] }),
  // A 2000 plan with a 10% savings target: 200 to set aside this month.
  useDataConfig: () => ({
    monthlyBudget: 2000,
    defaultSavingsPct: 10,
    defaultCurrency: 'EUR',
  }),
}));

const row = (amount: number, overrides: Partial<Expense> = {}): Expense =>
  ({
    id: `${amount}-${overrides.category_id ?? 'x'}-${(overrides.is_excluded ?? false).toString()}`,
    amount,
    date: '2026-08-05',
    description: 'x',
    created_at: '2026-08-05T09:00:00Z',
    recurring_expense_id: null,
    ...overrides,
  }) as unknown as Expense;

const groceries = row(300);

// A transfer into savings kept out of spending totals.
const excludedTransfer = (amount: number) =>
  row(amount, { category_id: SAVINGS_CATEGORY.id, is_excluded: true });

const availableWith = (expenses: Expense[]) => {
  const { result } = renderHook(() => useMonthlyPosition(expenses));

  return result.current.position.available;
};

describe('useMonthlyPosition set-asides', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-10T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reserves the savings target before anything is set aside', () => {
    expect(availableWith([groceries])).toBe(2000 - 300 - 200);
  });

  // Moving reserved money to savings is not new spending room. An excluded
  // transfer left out of `spent` while still shrinking the reserve would raise
  // the headline by the amount saved.
  it('does not grow when part of the target is set aside', () => {
    expect(availableWith([groceries, excludedTransfer(100)])).toBe(1500);
  });

  it('matches a counted savings transfer of the same amount', () => {
    const viaCategory = availableWith([
      groceries,
      row(100, { category_id: SAVINGS_CATEGORY.id }),
    ]);

    expect(availableWith([groceries, excludedTransfer(100)])).toBe(viaCategory);
  });

  it('comes out of the budget once more than the target is set aside', () => {
    expect(availableWith([groceries, excludedTransfer(500)])).toBe(
      2000 - 300 - 500,
    );
  });
});
