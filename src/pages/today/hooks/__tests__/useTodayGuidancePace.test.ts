import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTodayGuidance } from '@/pages/today/hooks/useTodayGuidance';
import type { Expense } from '@/types/Expense';

vi.mock('@/common/contexts/DataContext', () => ({
  usePlanBooksOrNull: () => null,
  useIncomesData: () => [],
  useCategoriesData: () => ({ expenseCategories: [] }),
  useRecurringData: () => ({ recurringExpenses: [] }),
  useDataConfig: () => ({
    monthlyBudget: 1000,
    defaultCurrency: 'EUR',
    defaultSavingsPct: 0,
  }),
}));

vi.mock('react-i18next', () => {
  const t = (...parts: unknown[]) => JSON.stringify(parts);

  return { useTranslation: () => ({ t }) };
});

const spend = (amount: number): Expense =>
  ({
    id: `spend-${amount}`,
    amount,
    date: '2026-06-10',
    description: 'Spend',
    created_at: '2026-06-10T09:00:00Z',
    recurring_expense_id: null,
  }) as unknown as Expense;

// Day 15 of 30, so half the month is gone and the budget is 1000.
const render = (amount: number) => {
  const expenses = [spend(amount)];

  return renderHook(() => useTodayGuidance(expenses, new Date())).result
    .current;
};

describe('useTodayGuidance pace agreement', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('says on track and shows no pace insight 6 points ahead', () => {
    const guidance = render(560);

    expect(guidance.status).toBe('comfortable');
    expect(
      guidance.insights.find((insight) => 'spendingPace' === insight.id),
    ).toBeUndefined();
  });

  it('says on track and shows no pace insight exactly 8 points ahead', () => {
    const guidance = render(580);

    expect(guidance.status).toBe('comfortable');
    expect(
      guidance.insights.find((insight) => 'spendingPace' === insight.id),
    ).toBeUndefined();
  });

  it('says watch the pace and warns 9 points ahead', () => {
    const guidance = render(590);

    expect(guidance.status).toBe('watchful');
    expect(
      guidance.insights.find((insight) => 'spendingPace' === insight.id),
    ).toMatchObject({ variant: 'warning' });
  });
});
