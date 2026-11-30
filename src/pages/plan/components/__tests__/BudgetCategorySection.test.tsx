import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  BudgetCategorySection,
  type BudgetCategoryRow,
} from '@/pages/plan/components/BudgetCategorySection';

const row = (
  overrides: Partial<BudgetCategoryRow> = {},
): BudgetCategoryRow => ({
  id: 'c1',
  name: 'Food',
  icon: null,
  cap: 100,
  spent: 50,
  percent: 50,
  remaining: 50,
  isOver: false,
  isWarning: false,
  ...overrides,
});

describe('BudgetCategorySection', () => {
  it('renders nothing when there are no expense categories', () => {
    const { container } = render(
      <BudgetCategorySection
        totalCategoryCount={0}
        rows={[]}
        currency="EUR"
        onManage={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('renders the empty hint when categories exist but no caps are set', () => {
    const onManage = vi.fn();
    render(
      <BudgetCategorySection
        totalCategoryCount={3}
        rows={[]}
        currency="EUR"
        onManage={onManage}
      />,
    );

    fireEvent.click(screen.getByText('budget.categoryBudgets.emptyHint'));
    expect(onManage).toHaveBeenCalledOnce();
  });

  it('renders category names and automatic icons for saved caps', () => {
    const { container } = render(
      <BudgetCategorySection
        totalCategoryCount={2}
        rows={[
          row({ id: 'c1', name: 'Food' }),
          row({ id: 'c2', name: 'Transport' }),
        ]}
        currency="EUR"
        onManage={vi.fn()}
      />,
    );

    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('Transport')).toBeInTheDocument();
    expect(
      container.querySelector('img[src*="hamburger"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('img[src*="automobile"]'),
    ).toBeInTheDocument();
  });

  // Budget status is ink and words, never orange or red: design/glass
  // README, Plan.
  it('states an overspend as an ink chip and an ink bar, never red', () => {
    const { container } = render(
      <BudgetCategorySection
        totalCategoryCount={1}
        rows={[row({ isOver: true, percent: 120 })]}
        currency="EUR"
        onManage={vi.fn()}
      />,
    );

    expect(screen.getByText(/budget\.categoryBudgets\.overBy/)).toHaveClass(
      'bg-foreground',
    );
    expect(
      container.querySelector('[role="progressbar"] .bg-foreground'),
    ).not.toBeNull();
    expect(container.querySelector('.bg-destructive')).toBeNull();
    expect(container.querySelector('.bg-primary')).toBeNull();
  });

  it('says what is left near the limit, in a grey chip, never gold', () => {
    const { container } = render(
      <BudgetCategorySection
        totalCategoryCount={1}
        rows={[row({ isWarning: true, percent: 85 })]}
        currency="EUR"
        onManage={vi.fn()}
      />,
    );

    expect(screen.getByText(/budget\.categoryBudgets\.leftOver/)).toHaveClass(
      'bg-muted',
    );
    expect(container.querySelector('.bg-warning')).toBeNull();
  });

  it('draws a quiet grey bar and no chip inside the limit', () => {
    const { container } = render(
      <BudgetCategorySection
        totalCategoryCount={1}
        rows={[row({ percent: 40 })]}
        currency="EUR"
        onManage={vi.fn()}
      />,
    );

    expect(
      container.querySelector('[role="progressbar"] .bg-foreground\\/30'),
    ).not.toBeNull();
    expect(screen.queryByText(/budget\.categoryBudgets\.overBy/)).toBeNull();
  });

  it('opens manager via the header button', () => {
    const onManage = vi.fn();
    render(
      <BudgetCategorySection
        totalCategoryCount={1}
        rows={[row()]}
        currency="EUR"
        onManage={onManage}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /budget\.categoryBudgets\.manage/ }),
    );
    expect(onManage).toHaveBeenCalledOnce();
  });
});
