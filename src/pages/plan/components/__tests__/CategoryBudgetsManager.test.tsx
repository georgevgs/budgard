import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryBudgetsManager } from '@/pages/plan/components/CategoryBudgetsManager';
import { formatCurrency } from '@/constants/utils';
import type { Category } from '@/types/Category';

const updateDraft = vi.fn();
const clearDraft = vi.fn();
const handleSave = vi.fn();

const makeCategory = (id: string, name: string): Category => ({
  id,
  name,
  color: '#000000',
  icon: null,
  user_id: 'u1',
  created_at: '2026-08-01T10:00:00Z',
});

const emptyManager = () => ({
  sortedCategories: [] as Category[],
  drafts: {} as Record<string, string>,
  totals: { allocated: 0, withCap: 0, total: 0 },
  monthlyBudget: null as number | null,
  defaultCurrency: 'EUR',
  isSaving: false,
  error: null as string | null,
  updateDraft,
  clearDraft,
  handleSave,
});

const state = { manager: emptyManager() };

vi.mock('@/pages/plan/hooks/useCategoryBudgetDrafts', () => ({
  useCategoryBudgetDrafts: () => state.manager,
}));

vi.mock('@/common/components/common/CategoryIcon/CategoryIcon', () => ({
  default: () => <span data-testid="category-icon" />,
}));

const renderManager = () => {
  const onClose = vi.fn();

  render(<CategoryBudgetsManager isOpen onClose={onClose} />);

  return { onClose };
};

describe('CategoryBudgetsManager', () => {
  beforeEach(() => {
    state.manager = emptyManager();
  });

  it('shows the empty state and no rows without categories', () => {
    renderManager();

    expect(
      screen.getByText('budget.categoryBudgets.noCategories'),
    ).toBeInTheDocument();
    expect(
      screen.queryAllByLabelText('budget.categoryBudgets.amountAriaLabel'),
    ).toHaveLength(0);
  });

  it('renders one amount input per category and reports typing', () => {
    state.manager.sortedCategories = [
      makeCategory('c1', 'Food'),
      makeCategory('c2', 'Rent'),
    ];
    renderManager();

    const inputs = screen.getAllByLabelText(
      'budget.categoryBudgets.amountAriaLabel',
    );
    expect(inputs).toHaveLength(2);

    fireEvent.change(inputs[0], { target: { value: '12' } });
    expect(updateDraft).toHaveBeenCalledWith('c1', '12');
  });

  it('offers Clear only for a category that has a draft', () => {
    state.manager.sortedCategories = [
      makeCategory('c1', 'Food'),
      makeCategory('c2', 'Rent'),
    ];
    state.manager.drafts = { c1: '5', c2: '' };
    renderManager();

    const clearButtons = screen.getAllByRole('button', {
      name: 'budget.categoryBudgets.clearAriaLabel',
    });
    expect(clearButtons).toHaveLength(1);

    fireEvent.click(clearButtons[0]);
    expect(clearDraft).toHaveBeenCalledWith('c1');
  });

  it('hides the totals bar when there are no categories', () => {
    renderManager();

    expect(screen.queryByText('budget.categoryBudgets.allocated')).toBeNull();
  });

  it('shows the totals bar with the allocated amount otherwise', () => {
    state.manager.sortedCategories = [makeCategory('c1', 'Food')];
    state.manager.totals = { allocated: 40, withCap: 1, total: 2 };
    renderManager();

    expect(
      screen.getByText('budget.categoryBudgets.allocated'),
    ).toBeInTheDocument();
    expect(screen.getByText(formatCurrency(40, 'EUR'))).toBeInTheDocument();
  });

  it('shows neither the reference nor the warning without a monthly budget', () => {
    state.manager.sortedCategories = [makeCategory('c1', 'Food')];
    state.manager.totals = { allocated: 150, withCap: 1, total: 1 };
    renderManager();

    expect(screen.queryByText(`/ ${formatCurrency(100, 'EUR')}`)).toBeNull();
    expect(screen.queryByText('budget.categoryBudgets.overGlobal')).toBeNull();
  });

  it('shows the reference and the over warning when allocated exceeds the monthly budget', () => {
    state.manager.sortedCategories = [makeCategory('c1', 'Food')];
    state.manager.totals = { allocated: 150, withCap: 1, total: 1 };
    state.manager.monthlyBudget = 100;
    renderManager();

    expect(
      screen.getByText(`/ ${formatCurrency(100, 'EUR')}`),
    ).toBeInTheDocument();
    expect(
      screen.getByText('budget.categoryBudgets.overGlobal'),
    ).toBeInTheDocument();
  });

  it('shows the reference only when allocated is within the monthly budget', () => {
    state.manager.sortedCategories = [makeCategory('c1', 'Food')];
    state.manager.totals = { allocated: 50, withCap: 1, total: 1 };
    state.manager.monthlyBudget = 100;
    renderManager();

    expect(
      screen.getByText(`/ ${formatCurrency(100, 'EUR')}`),
    ).toBeInTheDocument();
    expect(screen.queryByText('budget.categoryBudgets.overGlobal')).toBeNull();
  });

  it('shows the error only when it has text', () => {
    state.manager.error = 'Bad';
    const { unmount } = render(
      <CategoryBudgetsManager isOpen onClose={vi.fn()} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Bad');
    unmount();

    state.manager.error = '';
    const second = render(<CategoryBudgetsManager isOpen onClose={vi.fn()} />);
    expect(screen.queryByRole('alert')).toBeNull();
    second.unmount();

    state.manager.error = null;
    render(<CategoryBudgetsManager isOpen onClose={vi.fn()} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('locks the buttons and says saving while saving', () => {
    state.manager.isSaving = true;
    renderManager();

    expect(
      screen.getByRole('button', { name: 'common.cancel' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'common.saving' }),
    ).toBeDisabled();
    expect(screen.queryByText('common.save')).toBeNull();
  });

  it('saves and cancels from the footer buttons', () => {
    const { onClose } = renderManager();

    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
    expect(handleSave).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes through the dialog's own dismiss", () => {
    const { onClose } = renderManager();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
