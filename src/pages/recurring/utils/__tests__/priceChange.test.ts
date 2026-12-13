import { describe, expect, it } from 'vitest';
import { findPriceChangeOrNull } from '@/pages/recurring/utils/priceChange';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

const recurring = (amount: number): RecurringExpense =>
  ({ id: 'rec-1', amount, frequency: 'monthly' }) as RecurringExpense;

const charge = (
  amount: number,
  date: string,
  createdAt: string = '2026-01-01T00:00:00Z',
  recurringId: string = 'rec-1',
): Expense =>
  ({
    id: `${recurringId}-${date}-${createdAt}`,
    amount,
    date,
    created_at: createdAt,
    recurring_expense_id: recurringId,
  }) as Expense;

describe('findPriceChangeOrNull', () => {
  it('returns null when no expense is linked', () => {
    expect(findPriceChangeOrNull(recurring(10), [], 'EUR')).toBeNull();
  });

  it('returns null when the last charge matches the planned amount', () => {
    const expenses = [charge(10, '2026-03-01')];

    expect(findPriceChangeOrNull(recurring(10), expenses, 'EUR')).toBeNull();
  });

  it('reports a higher charge as a positive difference', () => {
    const expenses = [charge(17.99, '2026-03-01')];

    expect(findPriceChangeOrNull(recurring(15.99), expenses, 'EUR')).toEqual({
      lastAmount: 17.99,
      difference: 2,
    });
  });

  it('reports a lower charge as a negative difference', () => {
    const expenses = [charge(8, '2026-03-01')];

    expect(findPriceChangeOrNull(recurring(10), expenses, 'EUR')).toEqual({
      lastAmount: 8,
      difference: -2,
    });
  });

  it('picks the latest charge by date', () => {
    const expenses = [
      charge(12, '2026-03-01'),
      charge(20, '2026-05-01'),
      charge(15, '2026-04-01'),
    ];

    expect(findPriceChangeOrNull(recurring(10), expenses, 'EUR')).toEqual({
      lastAmount: 20,
      difference: 10,
    });
  });

  it('breaks a date tie with created_at', () => {
    const expenses = [
      charge(12, '2026-05-01', '2026-05-01T08:00:00Z'),
      charge(14, '2026-05-01', '2026-05-01T09:00:00Z'),
    ];

    expect(findPriceChangeOrNull(recurring(10), expenses, 'EUR')).toEqual({
      lastAmount: 14,
      difference: 4,
    });
  });

  it('ignores expenses linked to another recurring item', () => {
    const expenses = [
      charge(50, '2026-06-01', '2026-06-01T00:00:00Z', 'rec-2'),
      charge(10, '2026-03-01'),
    ];

    expect(findPriceChangeOrNull(recurring(10), expenses, 'EUR')).toBeNull();
  });

  it('compares in minor units so float drift is not a change', () => {
    const expenses = [charge(0.1 + 0.2, '2026-03-01')];

    expect(findPriceChangeOrNull(recurring(0.3), expenses, 'EUR')).toBeNull();
  });
});
