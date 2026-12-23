import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { Expense } from '@/types/Expense';

const data = vi.hoisted(() => ({
  expenses: [] as unknown[],
  categories: [] as unknown[],
  tags: [] as unknown[],
}));
vi.mock('@/common/contexts/DataContext', () => ({
  useExpensesData: () => data.expenses,
  useCategoriesData: () => ({ expenseCategories: data.categories }),
  useTagsData: () => data.tags,
}));

const ops = vi.hoisted(() => ({
  handleExpenseDelete: vi.fn(),
  handleExpenseSubmit: vi.fn(),
}));
vi.mock('@/common/hooks/dataOps/useExpenseOps', () => ({
  useExpenseOps: () => ops,
}));

import { useOptimisticExpenseActions } from '@/pages/expenses/hooks/useOptimisticExpenseActions';

// --- Fixtures ---

const expense = (over: Partial<Expense> = {}): Expense =>
  ({
    id: 'e1',
    user_id: 'u1',
    amount: 10,
    description: 'Coffee',
    date: '2026-08-01',
    category_id: 'c1',
    ...over,
  }) as Expense;

const render = () => renderHook(() => useOptimisticExpenseActions()).result;

beforeEach(() => {
  vi.clearAllMocks();
  data.expenses = [];
  data.categories = [{ id: 'c1', name: 'Food', type: 'expense' }];
  data.tags = [
    { id: 't1', name: 'Work', color: '#111' },
    { id: 't2', name: 'Trip', color: '#222' },
  ];
  ops.handleExpenseDelete.mockResolvedValue(undefined);
  ops.handleExpenseSubmit.mockResolvedValue(undefined);
});

describe('delete', () => {
  it('ignores a row that only exists optimistically', async () => {
    // A temp- id was never sent to the server; deleting it would 404.
    const r = render();

    await act(async () => {
      r.current.handleExpenseDelete('temp-123');
    });

    expect(ops.handleExpenseDelete).not.toHaveBeenCalled();
  });

  it('deletes a real row', async () => {
    data.expenses = [expense({ id: 'e1' })];
    const r = render();

    await act(async () => {
      r.current.handleExpenseDelete('e1');
    });

    expect(ops.handleExpenseDelete).toHaveBeenCalledWith('e1');
  });

  it('does not blow up the app when the delete fails', async () => {
    // The ops hook owns the retry toast; letting the error escape the
    // transition would swap the app for the route error boundary.
    data.expenses = [expense({ id: 'e1' })];
    ops.handleExpenseDelete.mockRejectedValue(new Error('down'));
    const r = render();

    await act(async () => {
      r.current.handleExpenseDelete('e1');
    });

    await waitFor(() => expect(ops.handleExpenseDelete).toHaveBeenCalled());
    // The canonical list is restored rather than left mid-delete.
    expect(r.current.optimisticExpenses.map((e) => e.id)).toEqual(['e1']);
  });
});

describe('form submit', () => {
  it('shows the new row at once with its category and tag resolved', async () => {
    const saves: Array<() => void> = [];
    ops.handleExpenseSubmit.mockReturnValue(
      new Promise<void>((resolve) => {
        saves.push(resolve);
      }),
    );
    const r = render();
    const payload = {
      amount: 5,
      description: 'Tea',
      date: '2026-08-02',
      user_id: 'u1',
      category_id: 'c1',
      tag_id: 't1',
    };

    await act(async () => {
      r.current.handleExpenseFormSubmit(payload as never);
    });

    expect(r.current.optimisticExpenses).toEqual([
      expect.objectContaining({
        ...payload,
        category: data.categories[0],
        tag: data.tags[0],
      }),
    ]);
    expect(ops.handleExpenseSubmit).toHaveBeenCalledWith(
      payload,
      undefined,
      undefined,
    );
    await act(async () => saves.forEach((finish) => finish()));
  });

  it('forwards the id and receipt options on an edit', async () => {
    data.expenses = [expense({ id: 'e1' })];
    const r = render();
    const receiptOptions = {
      receiptFile: null,
      shouldRemoveExistingReceipt: true,
      existingReceiptPath: 'r/p.jpg',
    };

    await act(async () => {
      r.current.handleExpenseFormSubmit(
        { amount: 9 } as never,
        'e1',
        receiptOptions,
      );
    });

    expect(ops.handleExpenseSubmit).toHaveBeenCalledWith(
      expect.anything(),
      'e1',
      receiptOptions,
    );
  });

  it('survives a failed submit without escaping the transition', async () => {
    ops.handleExpenseSubmit.mockRejectedValue(new Error('down'));
    const r = render();

    await act(async () => {
      r.current.handleExpenseFormSubmit({
        amount: 5,
        description: 'Tea',
        date: '2026-08-02',
        user_id: 'u1',
      } as never);
    });

    await waitFor(() => expect(ops.handleExpenseSubmit).toHaveBeenCalled());
    expect(r.current.optimisticExpenses).toEqual([]);
  });
});

describe('optimistic list', () => {
  it('starts as the canonical list', () => {
    data.expenses = [expense({ id: 'a' }), expense({ id: 'b' })];

    expect(render().current.optimisticExpenses.map((e) => e.id)).toEqual([
      'a',
      'b',
    ]);
  });
});
