import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BudgetProgress } from '@/pages/plan/components/BudgetProgress';

vi.mock('@/pages/plan/components/BudgetForm', () => ({
  BudgetForm: ({ isOpen }: { isOpen: boolean }) => {
    if (!isOpen) return null;

    return <div data-testid="budget-form" />;
  },
}));

vi.mock('@/pages/plan/components/CategoryBudgetsManager', () => ({
  CategoryBudgetsManager: ({ isOpen }: { isOpen: boolean }) => {
    if (!isOpen) return null;

    return <div data-testid="category-budgets-manager" />;
  },
}));

vi.mock('@/common/contexts/DataContext', () => ({
  useExpensesData: () => [],
  useCategoriesData: () => ({
    categories: [],
    expenseCategories: [],
    incomeCategories: [],
  }),
  useCategoryBudgetsData: () => [],
}));

vi.mock('@/common/contexts/SubscriptionContext', () => ({
  useSubscription: () => ({ isPro: true }),
}));

vi.mock('@/common/contexts/UpgradeDialogContext', () => ({
  useUpgradeDialog: () => ({
    isUpgradeOpen: false,
    openUpgrade: vi.fn(),
    closeUpgrade: vi.fn(),
  }),
}));

vi.mock('@/common/hooks/useCurrentMonthSpendingByCategory', () => ({
  useCurrentMonthSpendingByCategory: () => new Map<string, number>(),
}));

describe('BudgetProgress', () => {
  it('shows the set-budget CTA when no budget exists', () => {
    render(
      <BudgetProgress
        monthlyBudget={null}
        monthlySpent={0}
        monthlyLeft={null}
        onBudgetUpdate={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: /setBudget/ }),
    ).toBeInTheDocument();
  });

  it('opens the form from the CTA', () => {
    render(
      <BudgetProgress
        monthlyBudget={null}
        monthlySpent={0}
        monthlyLeft={null}
        onBudgetUpdate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /setBudget/ }));
    expect(screen.getByTestId('budget-form')).toBeInTheDocument();
  });

  it('renders progress and remaining when under budget', () => {
    render(
      <BudgetProgress
        monthlyBudget={1000}
        monthlySpent={500}
        monthlyLeft={500}
        onBudgetUpdate={vi.fn()}
      />,
    );

    expect(screen.getByText(/budget\.budgetProgress/)).toBeInTheDocument();
    expect(screen.getByText(/budget\.remaining/)).toBeInTheDocument();
  });

  it('keeps the bar in ink when the budget is nearly spent', () => {
    const { container } = render(
      <BudgetProgress
        monthlyBudget={1000}
        monthlySpent={850}
        monthlyLeft={150}
        onBudgetUpdate={vi.fn()}
      />,
    );

    expect(container.querySelector('.bg-foreground')).not.toBeNull();
    expect(container.querySelector('.bg-warning')).toBeNull();
  });

  it('says over budget in words and keeps the bar in ink when overspent', () => {
    const { container } = render(
      <BudgetProgress
        monthlyBudget={1000}
        monthlySpent={1200}
        monthlyLeft={-200}
        onBudgetUpdate={vi.fn()}
      />,
    );

    expect(screen.getByText('budget.overBudget')).toBeInTheDocument();
    expect(container.querySelector('.bg-foreground')).not.toBeNull();
    expect(container.querySelector('.bg-destructive')).toBeNull();
  });

  it('says over plan, not money left, when bills due tip the month over', () => {
    render(
      <BudgetProgress
        monthlyBudget={1000}
        monthlySpent={900}
        monthlyLeft={-50}
        onBudgetUpdate={vi.fn()}
      />,
    );

    expect(screen.getByText('budget.overBudget')).toBeInTheDocument();
    expect(screen.queryByText(/budget\.remaining/)).not.toBeInTheDocument();
  });

  it('opens the form via the edit button', () => {
    render(
      <BudgetProgress
        monthlyBudget={1000}
        monthlySpent={500}
        monthlyLeft={500}
        onBudgetUpdate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /editBudget/ }));
    expect(screen.getByTestId('budget-form')).toBeInTheDocument();
  });

  it('caps progress percentage at 100', () => {
    const { container } = render(
      <BudgetProgress
        monthlyBudget={1000}
        monthlySpent={5000}
        monthlyLeft={-4000}
        onBudgetUpdate={vi.fn()}
      />,
    );

    const transform = container
      .querySelector('[style*="translateX"]')
      ?.getAttribute('style');
    expect(transform).toContain('translateX(0%)');
  });
});
