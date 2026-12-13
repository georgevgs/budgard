import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { format, subMonths } from 'date-fns';

const mockToast = vi.hoisted(() => vi.fn());

const mockT = vi.hoisted(() => vi.fn((key: string) => key));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mockT, i18n: { language: 'en' } }),
}));
vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

const ops = vi.hoisted(() => ({
  handleCategoryBudgetUpsert: vi.fn(),
  handleCategoryBudgetDelete: vi.fn(),
}));
vi.mock('@/common/hooks/dataOps/useBudgetOps', () => ({
  useBudgetOps: () => ops,
}));

const data = vi.hoisted(() => ({
  expenseCategories: [] as unknown[],
  categoryBudgets: [] as unknown[],
  expenses: [] as unknown[],
}));

vi.mock('@/common/contexts/DataContext', () => ({
  useCategoriesData: () => ({ expenseCategories: data.expenseCategories }),
  useCategoryBudgetsData: () => data.categoryBudgets,
  useExpensesData: () => data.expenses,
  useDataConfig: () => ({ defaultCurrency: 'EUR', monthlyBudget: 2000 }),
}));

import { useCategoryBudgetDrafts } from '@/pages/plan/hooks/useCategoryBudgetDrafts';

// --- Fixtures ---

const cat = (id: string, name: string) => ({ id, name, type: 'expense' });
const budget = (categoryId: string, amount: number) => ({
  id: `b-${categoryId}`,
  category_id: categoryId,
  monthly_amount: amount,
});

const onClose = vi.fn();
const render = (isOpen = true) =>
  renderHook(() => useCategoryBudgetDrafts(isOpen, onClose)).result;

beforeEach(() => {
  vi.clearAllMocks();
  data.expenseCategories = [cat('c1', 'Zebra'), cat('c2', 'Apple')];
  data.categoryBudgets = [];
  data.expenses = [];
  ops.handleCategoryBudgetUpsert.mockResolvedValue(undefined);
  ops.handleCategoryBudgetDelete.mockResolvedValue(undefined);
});

describe('opening the sheet', () => {
  it('seeds drafts from the saved caps', () => {
    data.categoryBudgets = [budget('c1', 150)];
    const r = render();

    expect(r.current.drafts.c1).toContain('150');
    expect(r.current.drafts.c2).toBe('');
  });

  it('sorts categories by name, not by id order', () => {
    expect(render().current.sortedCategories.map((c) => c.name)).toEqual([
      'Apple',
      'Zebra',
    ]);
  });

  it('seeds even when it mounts already open, so Save cannot wipe the caps', () => {
    // The manager is currently always mounted and starts closed, so the
    // false->true transition seeds. If it ever becomes `{isOpen && <Manager/>}`
    // the hook mounts open — and an unseeded draft against an existing cap
    // reads as "cleared", which would delete every cap on Save.
    data.categoryBudgets = [budget('c1', 150), budget('c2', 80)];

    const r = render(true);

    expect(r.current.drafts.c1).toContain('150');
    expect(r.current.drafts.c2).toContain('80');
  });

  it('seeds nothing while closed', () => {
    expect(render(false).current.drafts).toEqual({});
  });
});

describe('totals', () => {
  it('counts only categories with a positive cap', () => {
    const r = render();

    act(() => r.current.updateDraft('c1', '100'));
    act(() => r.current.updateDraft('c2', '50'));

    expect(r.current.totals).toEqual({ allocated: 150, withCap: 2, total: 2 });
  });

  it('ignores a cleared cap', () => {
    data.categoryBudgets = [budget('c1', 150)];
    const r = render();

    act(() => r.current.clearDraft('c1'));

    expect(r.current.totals.allocated).toBe(0);
    expect(r.current.totals.withCap).toBe(0);
    // `total` stays the number of categories, capped or not.
    expect(r.current.totals.total).toBe(2);
  });
});

describe('saving', () => {
  it('writes only what actually changed', async () => {
    data.categoryBudgets = [budget('c1', 150), budget('c2', 80)];
    const r = render();

    act(() => r.current.updateDraft('c1', '200'));

    await act(async () => {
      await r.current.handleSave();
    });

    // c2 was untouched, so it is not rewritten.
    expect(ops.handleCategoryBudgetUpsert).toHaveBeenCalledTimes(1);
    expect(ops.handleCategoryBudgetUpsert).toHaveBeenCalledWith('c1', 200);
    expect(onClose).toHaveBeenCalled();
  });

  it('deletes a cap that was cleared', async () => {
    data.categoryBudgets = [budget('c1', 150)];
    const r = render();

    act(() => r.current.clearDraft('c1'));
    await act(async () => {
      await r.current.handleSave();
    });

    expect(ops.handleCategoryBudgetDelete).toHaveBeenCalledWith('c1');
    expect(ops.handleCategoryBudgetUpsert).not.toHaveBeenCalled();
  });

  it('does not delete a category that never had a cap', async () => {
    const r = render();

    act(() => r.current.clearDraft('c2'));
    await act(async () => {
      await r.current.handleSave();
    });

    expect(ops.handleCategoryBudgetDelete).not.toHaveBeenCalled();
  });

  it('closes without writing when nothing changed', async () => {
    data.categoryBudgets = [budget('c1', 150)];
    const r = render();

    await act(async () => {
      await r.current.handleSave();
    });

    expect(ops.handleCategoryBudgetUpsert).not.toHaveBeenCalled();
    expect(ops.handleCategoryBudgetDelete).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('blocks the whole batch on one bad amount rather than half-applying it', async () => {
    const r = render();

    act(() => r.current.updateDraft('c1', '100'));
    act(() => r.current.updateDraft('c2', '0'));

    await act(async () => {
      await r.current.handleSave();
    });

    // The valid c1 cap must not be written while c2 is rejected.
    expect(ops.handleCategoryBudgetUpsert).not.toHaveBeenCalled();
    expect(r.current.error).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('names the offending categories in the error', async () => {
    const r = render();

    act(() => r.current.updateDraft('c1', '0'));
    act(() => r.current.updateDraft('c2', '0'));
    await act(async () => {
      await r.current.handleSave();
    });

    // The global i18n mock returns the bare key, so assert on what the hook
    // passes for interpolation rather than on rendered copy.
    expect(r.current.error).toBe('budget.categoryBudgets.invalidAmountFor');
    expect(mockT).toHaveBeenCalledWith(
      'budget.categoryBudgets.invalidAmountFor',
      { names: 'Zebra, Apple' },
    );
  });

  it('rejects an implausibly large cap', async () => {
    const r = render();

    act(() => r.current.updateDraft('c1', '99999999'));
    await act(async () => {
      await r.current.handleSave();
    });

    expect(r.current.error).toBeTruthy();
    expect(ops.handleCategoryBudgetUpsert).not.toHaveBeenCalled();
  });

  it('saves a cap of exactly 10 million and rejects one over', async () => {
    const drafts = render();

    act(() => drafts.current.updateDraft('c1', '10000000'));
    await act(async () => {
      await drafts.current.handleSave();
    });

    expect(ops.handleCategoryBudgetUpsert).toHaveBeenCalledWith('c1', 10000000);
    expect(drafts.current.error).toBeNull();

    ops.handleCategoryBudgetUpsert.mockClear();
    act(() => drafts.current.updateDraft('c1', '10000001'));
    await act(async () => {
      await drafts.current.handleSave();
    });

    expect(ops.handleCategoryBudgetUpsert).not.toHaveBeenCalled();
    expect(drafts.current.error).toBe(
      'budget.categoryBudgets.invalidAmountFor',
    );
  });

  it('clears the error as soon as the amount is edited', async () => {
    const r = render();

    act(() => r.current.updateDraft('c1', '0'));
    await act(async () => {
      await r.current.handleSave();
    });
    expect(r.current.error).toBeTruthy();

    act(() => r.current.updateDraft('c1', '50'));
    expect(r.current.error).toBeNull();
  });

  it('stays open when a write fails, so the drafts are not lost', async () => {
    // useBudgetOps raises its own error toast; this hook must not also close.
    ops.handleCategoryBudgetUpsert.mockRejectedValue(new Error('down'));
    const r = render();

    act(() => r.current.updateDraft('c1', '100'));
    await act(async () => {
      await r.current.handleSave();
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(r.current.isSaving).toBe(false);
    expect(r.current.drafts.c1).toContain('100');
  });
});

describe('while the sheet is open', () => {
  const renderOpen = (isOpen: boolean) =>
    renderHook(
      (props: { isOpen: boolean }) =>
        useCategoryBudgetDrafts(props.isOpen, onClose),
      { initialProps: { isOpen } },
    );

  it('keeps a typed draft when the data arrives as new equal arrays', () => {
    data.categoryBudgets = [budget('c1', 150)];
    const { result, rerender } = renderOpen(true);

    act(() => result.current.updateDraft('c1', '200'));
    data.categoryBudgets = [...data.categoryBudgets];
    data.expenseCategories = [...data.expenseCategories];
    rerender({ isOpen: true });

    expect(result.current.drafts.c1).toContain('200');
  });

  it('re-seeds from the saved caps each time it opens', () => {
    data.categoryBudgets = [budget('c1', 150)];
    const { result, rerender } = renderOpen(false);

    rerender({ isOpen: true });
    expect(result.current.drafts.c1).toContain('150');

    act(() => result.current.updateDraft('c1', '999'));
    rerender({ isOpen: false });
    rerender({ isOpen: true });

    expect(result.current.drafts.c1).toContain('150');
    expect(result.current.drafts.c1).not.toContain('999');
  });

  it('does not delete a cap that appeared for a category mid-edit', async () => {
    const { result, rerender } = renderOpen(true);

    data.expenseCategories = [...data.expenseCategories, cat('c3', 'Mango')];
    data.categoryBudgets = [budget('c3', 90)];
    rerender({ isOpen: true });
    act(() => result.current.updateDraft('c1', '100'));
    await act(async () => {
      await result.current.handleSave();
    });

    expect(ops.handleCategoryBudgetUpsert).toHaveBeenCalledWith('c1', 100);
    expect(ops.handleCategoryBudgetDelete).not.toHaveBeenCalled();
  });
});

describe('filling from recent spending', () => {
  const monthsAgo = (months: number) =>
    `${format(subMonths(new Date(), months), 'yyyy-MM')}-05`;
  const spent = (
    id: string,
    categoryId: string,
    months: number,
    amount: number,
  ) => ({
    id,
    category_id: categoryId,
    date: monthsAgo(months),
    amount,
  });

  beforeEach(() => {
    data.expenses = [
      spent('old', 'c2', 6, 1),
      spent('a', 'c1', 1, 60),
      spent('b', 'c1', 2, 60),
      spent('c', 'c1', 3, 30.5),
    ];
  });

  it('fills the rounded up average over an existing cap, nothing is saved', () => {
    data.categoryBudgets = [budget('c1', 10)];
    const result = render();

    act(() => result.current.fillFromRecentSpending());

    expect(result.current.drafts.c1).toContain('51');
    expect(ops.handleCategoryBudgetUpsert).not.toHaveBeenCalled();
  });

  it('keeps the draft of a category with no recent spending', () => {
    data.categoryBudgets = [budget('c2', 80)];
    const result = render();

    act(() => result.current.fillFromRecentSpending());

    expect(result.current.drafts.c2).toContain('80');
  });

  it('can fill only when an expense category has an average', () => {
    expect(render().current.canFillFromRecentSpending).toBe(true);

    data.expenses = [];

    expect(render().current.canFillFromRecentSpending).toBe(false);
  });
});
