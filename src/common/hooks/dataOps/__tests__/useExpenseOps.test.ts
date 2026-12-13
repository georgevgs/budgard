import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { describeAmount } from '@/constants/transactionAmount';
import type { Expense } from '@/types/Expense';
import { captureException } from '@/config/sentry';

// --- Mocks ---

const mockToast = vi.fn();
vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('@/common/contexts/AuthContext', () => ({
  useAuth: () => ({ userId: 'u1' }),
}));

const mockShowErrorToast = vi.fn();
vi.mock('@/common/hooks/dataOps/useShowErrorToast', () => ({
  useShowErrorToast: () => mockShowErrorToast,
}));

// vi.mock factories are hoisted above these declarations, so anything a
// factory reads eagerly has to be created by vi.hoisted.
const mockHaptics = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));
vi.mock('@/constants/haptics', () => ({ haptics: mockHaptics }));

vi.mock('@/config/sentry', () => ({ captureException: vi.fn() }));

const mockDataService = vi.hoisted(() => ({
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  deleteExpense: vi.fn(),
  createExpensesBulk: vi.fn(),
  createIncomesBulk: vi.fn(),
  createIncome: vi.fn(),
  updateIncome: vi.fn(),
  deleteIncome: vi.fn(),
}));
vi.mock('@/common/api/dataService', () => ({
  dataService: mockDataService,
}));

const mockUploadReceipt = vi.fn();
const mockDeleteReceipt = vi.fn();
vi.mock('@/common/api/receiptService', () => ({
  uploadReceipt: (...args: unknown[]) => mockUploadReceipt(...args),
  deleteReceipt: (...args: unknown[]) => mockDeleteReceipt(...args),
}));

const mockEnqueue = vi.fn();
vi.mock('@/constants/offlineQueue', () => ({
  offlineQueue: {
    enqueueWithReconcile: (...args: unknown[]) => mockEnqueue(...args),
  },
  createClientId: () => 'client-123',
}));

let offline = false;
vi.mock('@/constants/offlineError', () => ({
  isOfflineError: () => offline,
}));

const mockSetExpenses = vi.fn();
const mockRefreshExpenses = vi.fn();
const expensesRef = { current: [] as Expense[] };

vi.mock('@/common/contexts/DataContext', () => ({
  useDataConfig: () => ({ isInitialized: true, defaultCurrency: 'EUR' }),
  useDataActions: () => ({
    setExpenses: mockSetExpenses,
    setIncomes: mockSetExpenses,
    refreshIncomes: mockRefreshExpenses,
    refreshExpenses: mockRefreshExpenses,
    expensesRef,
  }),
}));

import { useExpenseOps } from '@/common/hooks/dataOps/useExpenseOps';
import { useIncomeOps } from '@/common/hooks/dataOps/useIncomeOps';

// --- Fixtures ---

const makeExpense = (overrides: Partial<Expense> = {}): Expense =>
  ({
    id: 'e1',
    user_id: 'u1',
    date: '2026-08-01',
    description: 'Coffee',
    amount: 3.5,
    category_id: 'c1',
    receipt_path: null,
    type: 'expense',
    created_at: '2026-08-01',
    ...overrides,
  }) as Expense;

// Runs the state updater the hook handed to setExpenses against `prev`, so the
// optimistic result can be asserted on directly.
const applyLastSetExpenses = (prev: Expense[]): Expense[] => {
  const { calls } = mockSetExpenses.mock;
  const updater = calls[calls.length - 1][0] as (p: Expense[]) => Expense[];

  return updater(prev);
};

const renderOps = () => renderHook(() => useExpenseOps()).result;

const renderIncomeOps = () => renderHook(() => useIncomeOps()).result;

beforeEach(() => {
  vi.clearAllMocks();
  offline = false;
  expensesRef.current = [];
});

// --- handleExpenseSubmit: create / update ---

describe('handleExpenseSubmit', () => {
  it('creates a new expense and prepends it to state', async () => {
    const saved = makeExpense({ id: 'new-1' });
    mockDataService.createExpense.mockResolvedValue(saved);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 3.5 } as never);
    });

    expect(mockDataService.createExpense).toHaveBeenCalled();
    expect(mockDataService.updateExpense).not.toHaveBeenCalled();
    expect(applyLastSetExpenses([makeExpense({ id: 'old' })])).toEqual([
      saved,
      makeExpense({ id: 'old' }),
    ]);
    expect(mockHaptics.success).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'success' }),
    );
  });

  it('offers an undo on the added toast that deletes the new row', async () => {
    const saved = makeExpense({
      id: 'new-1',
      amount: 12,
      description: 'Sample',
    });
    mockDataService.createExpense.mockResolvedValue(saved);
    mockDataService.deleteExpense.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 12 } as never);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'success',
        description: `${describeAmount(12, 'expense', 'EUR').text} · Sample`,
        action: expect.objectContaining({ label: 'common.undo' }),
      }),
    );

    const [{ action }] = mockToast.mock.calls[0] as [
      { action: { onClick: () => void } },
    ];
    await act(async () => {
      action.onClick();
    });

    expect(mockDataService.deleteExpense).toHaveBeenCalledWith('new-1');
  });

  it('does not offer undo when editing an existing expense', async () => {
    mockDataService.updateExpense.mockResolvedValue(
      makeExpense({ id: 'e1', description: 'Tea' }),
    );

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 1 } as never, 'e1');
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ action: undefined }),
    );
  });

  it('updates an existing expense in place', async () => {
    const saved = makeExpense({ id: 'e1', description: 'Tea' });
    mockDataService.updateExpense.mockResolvedValue(saved);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 1 } as never, 'e1');
    });

    expect(mockDataService.createExpense).not.toHaveBeenCalled();
    expect(applyLastSetExpenses([makeExpense({ id: 'e1' })])).toEqual([saved]);
  });
});

// --- handleExpenseSubmit: receipts ---

describe('handleExpenseSubmit receipts', () => {
  it('uploads a receipt, persists its path, and deletes the replaced one', async () => {
    const saved = makeExpense({ id: 'e1', receipt_path: 'old/path.jpg' });
    mockDataService.updateExpense
      .mockResolvedValueOnce(saved)
      .mockResolvedValueOnce(
        makeExpense({ id: 'e1', receipt_path: 'new/p.jpg' }),
      );
    mockUploadReceipt.mockResolvedValue('new/p.jpg');
    mockDeleteReceipt.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({} as never, 'e1', {
        receiptFile: new File(['x'], 'r.jpg'),
        shouldRemoveExistingReceipt: false,
        existingReceiptPath: 'old/path.jpg',
      });
    });

    expect(mockUploadReceipt).toHaveBeenCalled();
    // Second updateExpense call writes the new path back.
    expect(mockDataService.updateExpense).toHaveBeenCalledTimes(2);
    expect(mockDataService.updateExpense).toHaveBeenLastCalledWith(
      { receipt_path: 'new/p.jpg' },
      'e1',
    );
    expect(mockDeleteReceipt).toHaveBeenCalledWith('old/path.jpg');
  });

  it('warns but still saves the expense when the upload fails', async () => {
    mockDataService.updateExpense.mockResolvedValue(makeExpense({ id: 'e1' }));
    mockUploadReceipt.mockRejectedValue(new Error('upload down'));

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({} as never, 'e1', {
        receiptFile: new File(['x'], 'r.jpg'),
        shouldRemoveExistingReceipt: false,
        existingReceiptPath: null,
      });
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' }),
    );
    // The expense itself still landed in state.
    expect(mockSetExpenses).toHaveBeenCalled();
  });

  it('deletes the just-uploaded file when writing its path back fails', async () => {
    // Otherwise the upload orphans a file no row points at.
    mockDataService.updateExpense
      .mockResolvedValueOnce(makeExpense({ id: 'e1' }))
      .mockRejectedValueOnce(new Error('db down'));
    mockUploadReceipt.mockResolvedValue('new/p.jpg');
    mockDeleteReceipt.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await expect(
        ops.current.handleExpenseSubmit({} as never, 'e1', {
          receiptFile: new File(['x'], 'r.jpg'),
          shouldRemoveExistingReceipt: false,
          existingReceiptPath: null,
        }),
      ).rejects.toThrow('db down');
    });

    expect(mockDeleteReceipt).toHaveBeenCalledWith('new/p.jpg');
    expect(mockShowErrorToast).toHaveBeenCalled();
  });

  it('clears the path and deletes the file when the receipt is removed', async () => {
    mockDataService.updateExpense
      .mockResolvedValueOnce(
        makeExpense({ id: 'e1', receipt_path: 'old/p.jpg' }),
      )
      .mockResolvedValueOnce(makeExpense({ id: 'e1', receipt_path: null }));
    mockDeleteReceipt.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({} as never, 'e1', {
        receiptFile: null,
        shouldRemoveExistingReceipt: true,
        existingReceiptPath: 'old/p.jpg',
      });
    });

    expect(mockUploadReceipt).not.toHaveBeenCalled();
    expect(mockDataService.updateExpense).toHaveBeenLastCalledWith(
      { receipt_path: null },
      'e1',
    );
    expect(mockDeleteReceipt).toHaveBeenCalledWith('old/p.jpg');
  });
});

// --- handleExpenseSubmit: offline + errors ---

describe('handleExpenseSubmit offline', () => {
  it('queues a create and shows an optimistic row under its own id', async () => {
    offline = true;
    mockDataService.createExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({
        amount: 9,
        extra_tag_ids: ['t1'],
      } as never);
    });

    expect(mockEnqueue).toHaveBeenCalledWith(
      'createExpense',
      expect.objectContaining({
        amount: 9,
        id: 'client-123',
        __tempId: 'client-123',
      }),
    );

    const [optimistic] = applyLastSetExpenses([]);
    expect(optimistic.id).toBe('client-123');
    // extra_tag_ids is write-only: it rides the queued payload, not the row.
    expect(optimistic).not.toHaveProperty('extra_tag_ids');
  });

  it('queues an update by id and patches the existing row', async () => {
    offline = true;
    mockDataService.updateExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit(
        { description: 'Patched' } as never,
        'e1',
      );
    });

    expect(mockEnqueue).toHaveBeenCalledWith(
      'updateExpense',
      expect.objectContaining({ id: 'e1' }),
    );
    expect(
      applyLastSetExpenses([makeExpense({ id: 'e1' })])[0].description,
    ).toBe('Patched');
  });

  it('warns that the receipt was dropped when an offline create had one', async () => {
    offline = true;
    mockDataService.createExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 9 } as never, undefined, {
        receiptFile: new File(['x'], 'r.jpg'),
        shouldRemoveExistingReceipt: false,
        existingReceiptPath: null,
      });
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'offline.receiptNotSaved' }),
    );
  });

  it('warns that the removal was dropped when an offline edit removed a receipt', async () => {
    offline = true;
    mockDataService.updateExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 9 } as never, 'e1', {
        receiptFile: null,
        shouldRemoveExistingReceipt: true,
        existingReceiptPath: 'old/p.jpg',
      });
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'offline.receiptNotSaved' }),
    );
  });

  it('keeps the plain sync message when the offline save has no receipt change', async () => {
    offline = true;
    mockDataService.createExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 9 } as never);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'offline.willSync' }),
    );
  });

  it('queues a create with exactly the stored payload shape', async () => {
    offline = true;
    mockDataService.createExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({
        amount: 9,
        extra_tag_ids: ['t1'],
      } as never);
    });

    expect(mockEnqueue).toHaveBeenCalledWith('createExpense', {
      amount: 9,
      extra_tag_ids: ['t1'],
      id: 'client-123',
      user_id: 'u1',
      __tempId: 'client-123',
    });
  });

  it('treats an empty edit id as a create', async () => {
    offline = true;
    mockDataService.createExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSubmit({ amount: 9 } as never, '');
    });

    expect(mockEnqueue).toHaveBeenCalledWith(
      'createExpense',
      expect.objectContaining({ id: 'client-123', __tempId: 'client-123' }),
    );
  });

  // A create the server saved but never answered (the 15s client timeout)
  // is retried from the toast. The retry has to name the same row, so the
  // create can answer with it rather than inserting a second one.
  it('retries a create under the id the first attempt used', async () => {
    mockDataService.createExpense.mockRejectedValueOnce(new Error('timeout'));
    mockDataService.createExpense.mockResolvedValue(makeExpense({ id: 'x' }));

    const ops = renderOps();
    await act(async () => {
      await ops.current
        .handleExpenseSubmit({ amount: 5 } as never)
        .catch(() => undefined);
    });
    const calls = mockShowErrorToast.mock.calls;
    const retry = calls[calls.length - 1][1] as () => void;
    await act(async () => {
      retry();
    });

    const [first, second] = mockDataService.createExpense.mock.calls;
    expect(first[0]).toMatchObject({ id: 'client-123' });
    expect(second[0]).toMatchObject({ id: 'client-123' });
  });

  it('surfaces a isRetryable error toast and rethrows when genuinely failing', async () => {
    mockDataService.createExpense.mockRejectedValue(new Error('boom'));

    const ops = renderOps();
    await act(async () => {
      await expect(
        ops.current.handleExpenseSubmit({} as never),
      ).rejects.toThrow('boom');
    });

    expect(mockHaptics.error).toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Function),
    );
  });
});

// --- handleIncomeSubmit / handleIncomeDelete: offline ---

describe('handleIncomeSubmit offline', () => {
  it('queues a create and shows the row under its own id', async () => {
    offline = true;
    mockDataService.createIncome.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderIncomeOps();
    const saved = await act(async () =>
      ops.current.handleIncomeSubmit({ amount: 40 } as never),
    );

    expect(mockEnqueue).toHaveBeenCalledWith('createIncome', {
      amount: 40,
      id: 'client-123',
      user_id: 'u1',
      __tempId: 'client-123',
    });
    expect(applyLastSetExpenses([])).toEqual([
      {
        amount: 40,
        id: 'client-123',
        user_id: 'u1',
        created_at: expect.any(String),
      },
    ]);
    expect(mockHaptics.success).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'offline.savedOffline',
        description: 'offline.willSync',
      }),
    );
    expect(saved).toBeNull();
  });

  it('queues an edit by id and patches the existing row', async () => {
    offline = true;
    mockDataService.updateIncome.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderIncomeOps();
    await act(async () => {
      await ops.current.handleIncomeSubmit({ amount: 41 } as never, 'i1');
    });

    expect(mockEnqueue).toHaveBeenCalledWith('updateIncome', {
      amount: 41,
      user_id: 'u1',
      id: 'i1',
    });
    const rows = applyLastSetExpenses([
      makeExpense({ id: 'i1', amount: 1 }),
      makeExpense({ id: 'i2', amount: 2 }),
    ]);
    expect(rows.map((row) => row.amount)).toEqual([41, 2]);
  });

  it('queues a delete and removes the row', async () => {
    offline = true;
    mockDataService.deleteIncome.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderIncomeOps();
    await act(async () => {
      await ops.current.handleIncomeDelete('i1');
    });

    expect(mockEnqueue).toHaveBeenCalledWith('deleteIncome', { id: 'i1' });
    expect(applyLastSetExpenses([makeExpense({ id: 'i1' })])).toEqual([]);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'offline.deleteSavedOffline',
        description: 'offline.willSync',
      }),
    );
  });

  it('queues nothing when the failure is not a connectivity one', async () => {
    mockDataService.createIncome.mockRejectedValue(new Error('denied'));

    const ops = renderIncomeOps();
    await act(async () => {
      await expect(
        ops.current.handleIncomeSubmit({ amount: 40 } as never),
      ).rejects.toThrow('denied');
    });

    expect(mockEnqueue).not.toHaveBeenCalled();
    expect(mockHaptics.success).not.toHaveBeenCalled();
  });
});

// --- handleExpenseDelete ---

describe('handleExpenseDelete', () => {
  it('removes the row and cleans up its receipt', async () => {
    expensesRef.current = [makeExpense({ id: 'e1', receipt_path: 'r/p.jpg' })];
    mockDataService.deleteExpense.mockResolvedValue(undefined);
    mockDeleteReceipt.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseDelete('e1');
    });

    expect(applyLastSetExpenses([makeExpense({ id: 'e1' })])).toEqual([]);
    expect(mockDeleteReceipt).toHaveBeenCalledWith('r/p.jpg');
  });

  it('queues the delete offline and still removes the row', async () => {
    offline = true;
    expensesRef.current = [makeExpense({ id: 'e1' })];
    mockDataService.deleteExpense.mockRejectedValue(new Error('offline'));
    mockEnqueue.mockResolvedValue(undefined);

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseDelete('e1');
    });

    expect(mockEnqueue).toHaveBeenCalledWith('deleteExpense', { id: 'e1' });
    expect(applyLastSetExpenses([makeExpense({ id: 'e1' })])).toEqual([]);
  });
});

// --- handleExpenseSplit ---

describe('handleExpenseSplit', () => {
  it('writes the new parts before shrinking the original', async () => {
    const original = makeExpense({ id: 'e1', amount: 120 });
    const callOrder: string[] = [];
    mockDataService.createExpensesBulk.mockImplementation(async () => {
      callOrder.push('bulk');

      return [makeExpense({ id: 'p2', amount: 40 })];
    });
    mockDataService.updateExpense.mockImplementation(async () => {
      callOrder.push('update');

      return makeExpense({ id: 'e1', amount: 40 });
    });

    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSplit(original, [
        { amount: 40, category_id: 'c1' },
        { amount: 80, category_id: 'c2' },
      ]);
    });

    // Insert first: a failure here leaves the original intact rather than
    // shrinking it and losing the remainder.
    expect(callOrder).toEqual(['bulk', 'update']);
    // The split parts are default-currency amounts, so the original's foreign
    // pairing must be cleared.
    expect(mockDataService.updateExpense).toHaveBeenCalledWith(
      expect.objectContaining({
        original_amount: null,
        original_currency: null,
        exchange_rate: null,
      }),
      'e1',
    );
  });

  it('resyncs from the server when a split fails part-way', async () => {
    mockDataService.createExpensesBulk.mockRejectedValue(new Error('nope'));

    const ops = renderOps();
    await act(async () => {
      await expect(
        ops.current.handleExpenseSplit(makeExpense(), [
          { amount: 1, category_id: null },
          { amount: 2, category_id: null },
        ]),
      ).rejects.toThrow('nope');
    });

    expect(mockRefreshExpenses).toHaveBeenCalled();
  });

  it('ignores a split with fewer than two parts', async () => {
    const ops = renderOps();
    await act(async () => {
      await ops.current.handleExpenseSplit(makeExpense(), [
        { amount: 1, category_id: null },
      ]);
    });

    expect(mockDataService.createExpensesBulk).not.toHaveBeenCalled();
  });
});

describe('bulk import failures', () => {
  it.each(['expense', 'income'] as const)(
    'reports a failed %s insert and leaves retries to the import flow',
    async (kind) => {
      const error = new Error('insert denied');
      let importRows: ReturnType<
        typeof useExpenseOps
      >['handleBulkExpenseImport'];
      let operation = 'importExpenses';
      if (kind === 'expense') {
        mockDataService.createExpensesBulk.mockRejectedValueOnce(error);
        importRows = renderHook(() => useExpenseOps()).result.current
          .handleBulkExpenseImport;
      } else {
        mockDataService.createIncomesBulk.mockRejectedValueOnce(error);
        importRows = renderHook(() => useIncomeOps()).result.current
          .handleBulkIncomeImport;
        operation = 'importIncomes';
      }

      await act(async () => {
        await expect(
          importRows([
            {
              date: '2026-10-04',
              description: 'Coffee',
              amount: 3.5,
              category_id: null,
            },
          ]),
        ).rejects.toThrow('insert denied');
      });

      expect(captureException).toHaveBeenCalledWith(error, {
        tags: { operation },
      });
      expect(mockShowErrorToast).toHaveBeenCalledExactlyOnceWith(
        'import.importError',
      );
      expect(mockHaptics.error).toHaveBeenCalledTimes(1);
    },
  );
});
