import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useExpenseAlerts } from '@/pages/today/hooks/useExpenseAlerts';

const mocks = vi.hoisted(() => ({
  useBudgetAlerts: vi.fn(),
  books: null as unknown,
}));

vi.mock('@/pages/today/hooks/useBudgetAlerts', () => ({
  useBudgetAlerts: mocks.useBudgetAlerts,
}));

vi.mock('@/common/contexts/DataContext', () => ({
  useDataConfig: () => ({ monthlyBudget: 1000, defaultCurrency: 'EUR' }),
  usePlanBooksOrNull: () => mocks.books,
}));

const alertsFor = (selectedMonth: string) => {
  renderHook(() =>
    useExpenseAlerts({
      selectedMonth,
      currentMonth: '2026-12',
      monthlyTotal: 900,
    }),
  );
};

describe('useExpenseAlerts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.books = null;
  });

  it('checks the month so far against the simple budget', () => {
    alertsFor('2026-12');

    expect(mocks.useBudgetAlerts).toHaveBeenCalledWith({
      monthlyBudget: 1000,
      monthlySpent: 900,
      defaultCurrency: 'EUR',
    });
  });

  it('stays silent about another month', () => {
    alertsFor('2026-11');

    expect(mocks.useBudgetAlerts).toHaveBeenCalledWith(
      expect.objectContaining({ monthlySpent: 0 }),
    );
  });

  it('passes no budget while the full plan is on', () => {
    mocks.books = { plan: { is_enabled: true } };

    alertsFor('2026-12');

    expect(mocks.useBudgetAlerts).toHaveBeenCalledWith(
      expect.objectContaining({ monthlyBudget: null }),
    );
  });
});
