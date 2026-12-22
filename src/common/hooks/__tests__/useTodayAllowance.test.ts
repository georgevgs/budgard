import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useTodayAllowanceOrNull } from '@/common/hooks/useTodayAllowance';
import type { Expense } from '@/types/Expense';

const position = vi.hoisted(() => ({ available: 300 as number | null }));

vi.mock('@/common/hooks/useMonthlyPosition', () => ({
  useMonthlyPosition: () => ({ position }),
}));

vi.mock('@/common/contexts/DataContext', () => ({
  usePlanBooksOrNull: () => null,
  useIncomesData: () => [],
  useRecurringData: () => ({ recurringExpenses: [], recurringIncomes: [] }),
  useCategoriesData: () => ({
    expenseCategories: [{ id: 'savings', kind: 'savings' }],
  }),
}));

// The 21st of a 30-day month: ten days left, today included.
const NOW = new Date(2026, 10, 21, 12);

const expense = (overrides: Partial<Expense>): Expense =>
  ({
    id: 'e',
    amount: 10,
    date: '2026-11-21',
    type: 'expense',
    category_id: 'food',
    ...overrides,
  }) as Expense;

describe('useTodayAllowanceOrNull', () => {
  it('spreads what is left plus today over the days left, today included', () => {
    position.available = 300;
    const { result } = renderHook(() =>
      useTodayAllowanceOrNull([expense({ amount: 20 })], NOW),
    );

    expect(result.current).toEqual({ allowance: 32, spentToday: 20 });
  });

  it('counts only today, and only everyday spending', () => {
    position.available = 300;
    const { result } = renderHook(() =>
      useTodayAllowanceOrNull(
        [
          expense({ amount: 20 }),
          expense({ id: 'y', amount: 50, date: '2026-11-20' }),
          expense({ id: 's', amount: 40, category_id: 'savings' }),
          expense({ id: 'r', amount: 60, recurring_expense_id: 'rent' }),
        ],
        NOW,
      ),
    );

    expect(result.current).toEqual({ allowance: 32, spentToday: 20 });
  });

  it('is null without a budget', () => {
    position.available = null;
    const { result } = renderHook(() => useTodayAllowanceOrNull([], NOW));

    expect(result.current).toBeNull();
  });
});
