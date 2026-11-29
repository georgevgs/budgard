import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import QuickAddImpact from '@/pages/expenses/components/QuickAddImpact/QuickAddImpact';

const today = vi.hoisted(() => ({
  value: { allowance: 46, spentToday: 7.8 } as {
    allowance: number;
    spentToday: number;
  } | null,
}));

vi.mock('@/common/contexts/QuickAddContext', () => ({
  useQuickAdd: () => ({ optimisticExpenses: [] }),
}));

vi.mock('@/common/hooks/useTodayAllowance', () => ({
  useTodayAllowanceOrNull: () => today.value,
}));

describe('QuickAddImpact', () => {
  it('says what is left of today after the amount being typed', () => {
    today.value = { allowance: 46, spentToday: 7.8 };
    render(<QuickAddImpact amount={12.4} currency="EUR" />);

    expect(screen.getByText(/expenses\.quickAdd\.impactLeft/)).toBeVisible();
  });

  it('states the size of an overspend, in words on a grey chip', () => {
    today.value = { allowance: 46, spentToday: 40 };
    render(<QuickAddImpact amount={12} currency="EUR" />);
    const chip = screen.getByText(/expenses\.quickAdd\.impactOver/);

    expect(chip.parentElement).toHaveClass('bg-secondary');
    expect(chip.parentElement).not.toHaveClass('bg-destructive');
  });

  it('says nothing is left once the month is past its budget', () => {
    today.value = { allowance: -3.95, spentToday: 0 };
    render(<QuickAddImpact amount={0} currency="EUR" />);

    expect(screen.getByText('expenses.quickAdd.impactNoneLeft')).toBeVisible();
    expect(
      screen.queryByText(/expenses\.quickAdd\.impactOver/),
    ).not.toBeInTheDocument();
  });

  it('shows nothing without a budget', () => {
    today.value = null;
    const { container } = render(<QuickAddImpact amount={5} currency="EUR" />);

    expect(container).toBeEmptyDOMElement();
  });
});
