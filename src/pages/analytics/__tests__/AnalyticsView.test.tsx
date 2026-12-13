import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { HistoryStatus } from '@/common/hooks/data/dataReducer';
import type { Expense } from '@/types/Expense';

const plan = vi.hoisted(() => ({ isPro: true }));
vi.mock('@/common/contexts/SubscriptionContext', () => ({
  useSubscription: () => ({ isPro: plan.isPro }),
}));

const data = vi.hoisted(() => ({
  expenses: [] as unknown[],
  historyStatus: 'idle' as HistoryStatus,
  loadHistory: vi.fn(async () => undefined),
}));
vi.mock('@/common/contexts/DataContext', () => ({
  useExpensesData: () => data.expenses,
  useCategoriesData: () => ({ expenseCategories: [] }),
  useDataConfig: () => ({
    monthlyBudget: null,
    isInitialized: true,
    historyStatus: data.historyStatus,
  }),
  useDataActions: () => ({ loadHistory: data.loadHistory }),
}));

vi.mock('@/common/hooks/useDateLocale', () => ({
  useDateLocale: () => undefined,
}));
vi.mock('@/common/hooks/useCurrentDate', () => ({
  useCurrentDate: () => new Date(2026, 7, 15),
}));
vi.mock('@/common/hooks/useDelayedLoading', () => ({
  useDelayedLoading: (isLoading: boolean) => isLoading,
}));
vi.mock('@/common/components/common/PageHeader', () => ({
  PageHeader: () => null,
}));
vi.mock('@/common/components/common/YearPill', () => ({
  YearPill: () => null,
}));
vi.mock('@/pages/analytics/components/AnalyticsLoading', () => ({
  AnalyticsLoading: () => <p>loading</p>,
}));
vi.mock('@/pages/analytics/components/AnalyticsDrillDownDialogs', () => ({
  AnalyticsDrillDownDialogs: () => null,
}));
vi.mock('@/pages/analytics/components/TrendsOverview', () => ({
  TrendsOverview: ({
    analytics,
  }: {
    analytics: { availableYears: number[] };
  }) => <p>{`years ${[...analytics.availableYears].sort().join(',')}`}</p>,
}));

import AnalyticsView from '@/pages/analytics/AnalyticsView';

const expense = (id: string, date: string): Expense =>
  ({
    id,
    date,
    amount: 10,
    category_id: null,
    type: 'expense',
    is_excluded: false,
    description: 'x',
  }) as Expense;

const recent = expense('recent', '2026-08-01');
const older = expense('older', '2025-03-01');

beforeEach(() => {
  plan.isPro = true;
  data.expenses = [recent];
  data.historyStatus = 'idle';
});

describe('AnalyticsView history readiness', () => {
  it('shows a retry instead of charts when Pro history failed, then the full history after it loads', () => {
    data.historyStatus = 'error';
    const { rerender } = render(<AnalyticsView />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'analytics.historyLoadFailed',
    );
    expect(screen.queryByText(/^years/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'common.tryAgain' }));
    expect(data.loadHistory).toHaveBeenCalledOnce();

    data.historyStatus = 'loading';
    rerender(<AnalyticsView />);
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    data.historyStatus = 'ready';
    data.expenses = [recent, older];
    rerender(<AnalyticsView />);
    expect(screen.getByText('years 2025,2026')).toBeInTheDocument();
  });

  it('keeps the recent window for Free even when history failed', () => {
    plan.isPro = false;
    data.historyStatus = 'error';
    render(<AnalyticsView />);

    expect(screen.getByText('years 2026')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
