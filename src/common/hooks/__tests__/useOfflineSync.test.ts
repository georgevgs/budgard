import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useOfflineSync } from '@/common/hooks/useOfflineSync';
import { expensesApi } from '@/pages/expenses/expensesApi';

// Mock dependencies
const mockRefreshExpenses = vi.fn().mockResolvedValue(undefined);
const mockRefreshIncomes = vi.fn().mockResolvedValue(undefined);
vi.mock('@/common/contexts/DataContext', () => ({
  useDataActions: () => ({
    refreshExpenses: mockRefreshExpenses,
    refreshIncomes: mockRefreshIncomes,
  }),
}));

vi.mock('@/common/contexts/AuthContext', () => ({
  useAuth: () => ({ accessToken: 'token' }),
}));

const mockToast = vi.fn();
vi.mock('@/common/hooks/useToast', () => ({
  toast: (...args: unknown[]) => mockToast(...args),
}));

const mockGetAll = vi.fn();
const mockRemove = vi.fn().mockResolvedValue(undefined);
const mockUpdate = vi.fn().mockResolvedValue(undefined);
const mockCount = vi.fn().mockResolvedValue(0);
vi.mock('@/constants/offlineQueue', () => ({
  offlineQueue: {
    getAll: () => mockGetAll(),
    remove: (...args: unknown[]) => mockRemove(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    count: () => mockCount(),
  },
}));

const mockCreateExpense = vi.fn();
const mockUpdateExpense = vi.fn();
const mockDeleteExpense = vi.fn();
const mockCreateIncome = vi.fn();
const mockUpdateIncome = vi.fn();
const mockDeleteIncome = vi.fn();
vi.mock('@/common/api/dataService', () => ({
  dataService: {
    createExpense: (...args: unknown[]) => mockCreateExpense(...args),
    updateExpense: (...args: unknown[]) => mockUpdateExpense(...args),
    deleteExpense: (...args: unknown[]) => mockDeleteExpense(...args),
    createIncome: (...args: unknown[]) => mockCreateIncome(...args),
    updateIncome: (...args: unknown[]) => mockUpdateIncome(...args),
    deleteIncome: (...args: unknown[]) => mockDeleteIncome(...args),
  },
}));

// Answers an insert the way PostgREST does, a row with a column the table does
// not have is refused.
const insertRow = vi.hoisted(() => {
  const answerFor = (row: Record<string, unknown>) => {
    if ('extra_tag_ids' in row || 'extra_tags' in row) {
      return { data: null, error: { code: 'PGRST204' } };
    } else {
      return { data: row, error: null };
    }
  };

  return vi.fn((row: Record<string, unknown>) => ({
    select: () => ({ single: async () => answerFor(row) }),
  }));
});
vi.mock('@/config/supabase', () => ({
  supabase: { from: () => ({ insert: insertRow }) },
}));

describe('useOfflineSync', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true,
    });
  });

  it('does nothing when offline', async () => {
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
    });
    mockGetAll.mockResolvedValue([]);

    renderHook(() => useOfflineSync());
    // Give effect time to run
    await act(async () => {});

    expect(mockGetAll).not.toHaveBeenCalled();
  });

  it('does nothing when queue is empty', async () => {
    mockGetAll.mockResolvedValue([]);

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockCreateExpense).not.toHaveBeenCalled();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('processes createExpense mutations from queue', async () => {
    const mutations = [
      {
        id: 1,
        type: 'createExpense',
        payload: { amount: 10, user_id: 'owner-1' },
        createdAt: '',
      },
    ];
    mockGetAll.mockResolvedValue(mutations);
    mockCreateExpense.mockResolvedValue({});

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockCreateExpense).toHaveBeenCalledWith(
      { amount: 10, user_id: 'owner-1' },
      'owner-1',
    );
    expect(mockRemove).toHaveBeenCalledWith(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'success' }),
    );
    expect(mockRefreshExpenses).toHaveBeenCalled();
  });

  it('replays a create queued by an earlier release and drops it from the queue', async () => {
    mockGetAll.mockResolvedValue([
      {
        id: 7,
        type: 'createExpense',
        payload: {
          amount: 10,
          tag_id: 't1',
          extra_tag_ids: ['t2'],
          user_id: 'owner-1',
        },
        createdAt: '',
      },
    ]);
    mockCreateExpense.mockImplementation((fields, ownerId) =>
      expensesApi.createExpense(fields, ownerId),
    );

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(insertRow).toHaveBeenCalledWith({
      amount: 10,
      tag_id: 't1',
      user_id: 'owner-1',
    });
    expect(mockRemove).toHaveBeenCalledWith(7);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('processes updateExpense mutations', async () => {
    const mutations = [
      {
        id: 2,
        type: 'updateExpense',
        payload: { id: 'e1', amount: 20 },
        createdAt: '',
      },
    ];
    mockGetAll.mockResolvedValue(mutations);
    mockUpdateExpense.mockResolvedValue({});

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockUpdateExpense).toHaveBeenCalledWith(
      { id: 'e1', amount: 20 },
      'e1',
    );
  });

  it('processes deleteExpense mutations', async () => {
    const mutations = [
      { id: 3, type: 'deleteExpense', payload: { id: 'e2' }, createdAt: '' },
    ];
    mockGetAll.mockResolvedValue(mutations);
    mockDeleteExpense.mockResolvedValue(undefined);

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockDeleteExpense).toHaveBeenCalledWith('e2');
  });

  it('stops processing on first failure', async () => {
    const mutations = [
      {
        id: 1,
        type: 'createExpense',
        payload: { amount: 10, user_id: 'owner-1' },
        createdAt: '',
      },
      {
        id: 2,
        type: 'createExpense',
        payload: { amount: 20, user_id: 'owner-1' },
        createdAt: '',
      },
    ];
    mockGetAll.mockResolvedValue(mutations);
    mockCreateExpense.mockRejectedValueOnce(new Error('fail'));

    renderHook(() => useOfflineSync());
    await act(async () => {});

    // First mutation attempted and failed
    expect(mockCreateExpense).toHaveBeenCalledTimes(1);
    // Failure toast shown
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' }),
    );
  });

  it('syncs when online event fires', async () => {
    mockGetAll.mockResolvedValue([]);

    renderHook(() => useOfflineSync());
    await act(async () => {});

    mockGetAll.mockClear();
    mockGetAll.mockResolvedValue([
      {
        id: 5,
        type: 'createExpense',
        payload: { amount: 5, user_id: 'owner-1' },
        createdAt: '',
      },
    ]);
    mockCreateExpense.mockResolvedValue({});

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    expect(mockGetAll).toHaveBeenCalled();
  });

  it('leaves the queue intact when sync fails due to connectivity', async () => {
    mockGetAll.mockResolvedValue([
      {
        id: 7,
        type: 'createExpense',
        payload: { amount: 1, user_id: 'owner-1' },
        createdAt: '',
      },
    ]);
    // Online, but the request fails at the network layer (server unreachable).
    mockCreateExpense.mockRejectedValue(new TypeError('Failed to fetch'));

    renderHook(() => useOfflineSync());
    await act(async () => {});

    // Transient → keep it, don't drop, don't count a retry, don't toast.
    expect(mockRemove).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('drops a poison mutation after the retry cap', async () => {
    mockGetAll.mockResolvedValue([
      {
        id: 9,
        type: 'createExpense',
        payload: { amount: 1, user_id: 'owner-1' },
        createdAt: '',
        retries: 4,
      },
    ]);
    // A permanent (non-connectivity) failure that has already been retried.
    mockCreateExpense.mockRejectedValue(new Error('permanent rejection'));

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockRemove).toHaveBeenCalledWith(9);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' }),
    );
  });

  it('replays a queued create once when two triggers overlap', async () => {
    // Coming back online and foregrounding the app fire together. The mount
    // pass is still reading the queue when the 'online' pass starts; both
    // reading the same entries replayed the create twice.
    const pendingReads: Array<() => void> = [];
    const queued = [
      {
        id: 11,
        type: 'createExpense',
        payload: { amount: 3, user_id: 'owner-1' },
        createdAt: '',
      },
    ];
    mockGetAll.mockImplementation(
      () =>
        new Promise((resolve) => {
          pendingReads.push(() => resolve(queued));
        }),
    );
    mockCreateExpense.mockReset();
    mockCreateExpense.mockResolvedValue({});

    renderHook(() => useOfflineSync());
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await act(async () => {
      pendingReads.forEach((release) => release());
    });

    expect(mockCreateExpense).toHaveBeenCalledTimes(1);
  });

  it('syncs again after a pass whose queue bookkeeping failed', async () => {
    // A permanent failure, and then IndexedDB refusing to record the retry.
    // The pass must still release its claim, or nothing syncs until reload.
    mockGetAll.mockResolvedValue([
      {
        id: 12,
        type: 'createExpense',
        payload: { amount: 4, user_id: 'owner-1' },
        createdAt: '',
      },
    ]);
    mockCreateExpense.mockReset();
    mockCreateExpense.mockRejectedValueOnce(new Error('permanent rejection'));
    mockCreateExpense.mockResolvedValue({});
    mockUpdate.mockRejectedValueOnce(new Error('IndexedDB unavailable'));

    renderHook(() => useOfflineSync());
    await act(async () => {});

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    expect(mockCreateExpense).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a client id', { id: 'u-1', __tempId: 'u-1' }],
    ['an older temp id', { __tempId: 'temp-1760000000000-ab12cd' }],
  ])(
    'strips __tempId from a create queued with %s',
    async (_label, idFields) => {
      mockGetAll.mockResolvedValue([
        {
          id: 20,
          type: 'createExpense',
          payload: { amount: 10, user_id: 'owner-1', ...idFields },
          createdAt: '',
        },
      ]);
      mockCreateExpense.mockReset();
      mockCreateExpense.mockResolvedValue({});

      renderHook(() => useOfflineSync());
      await act(async () => {});

      const { __tempId: _tempId, ...sent } = idFields as Record<string, string>;
      expect(mockCreateExpense).toHaveBeenCalledExactlyOnceWith(
        { amount: 10, user_id: 'owner-1', ...sent },
        'owner-1',
      );
    },
  );

  it('replays createIncome with its owner', async () => {
    mockGetAll.mockResolvedValue([
      {
        id: 21,
        type: 'createIncome',
        payload: { amount: 5, user_id: 'owner-1', id: 'i0', __tempId: 'i0' },
        createdAt: '',
      },
    ]);
    mockCreateIncome.mockResolvedValue({});

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockCreateIncome).toHaveBeenCalledExactlyOnceWith(
      { amount: 5, user_id: 'owner-1', id: 'i0' },
      'owner-1',
    );
  });

  it('replays updateIncome by id', async () => {
    mockGetAll.mockResolvedValue([
      {
        id: 22,
        type: 'updateIncome',
        payload: { id: 'i1', amount: 5, user_id: 'owner-1' },
        createdAt: '',
      },
    ]);
    mockUpdateIncome.mockResolvedValue({});

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockUpdateIncome).toHaveBeenCalledExactlyOnceWith(
      { id: 'i1', amount: 5, user_id: 'owner-1' },
      'i1',
    );
  });

  it('replays deleteIncome by id', async () => {
    mockGetAll.mockResolvedValue([
      { id: 23, type: 'deleteIncome', payload: { id: 'i2' }, createdAt: '' },
    ]);
    mockDeleteIncome.mockResolvedValue(undefined);

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockDeleteIncome).toHaveBeenCalledExactlyOnceWith('i2');
  });

  it('counts a create with no owner as a failed attempt', async () => {
    mockGetAll.mockResolvedValue([
      {
        id: 24,
        type: 'createExpense',
        payload: { amount: 10, id: 'u-2', __tempId: 'u-2' },
        createdAt: '',
      },
    ]);
    mockCreateExpense.mockReset();
    mockToast.mockClear();
    mockUpdate.mockClear();

    renderHook(() => useOfflineSync());
    await act(async () => {});

    expect(mockCreateExpense).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' }),
    );
    expect(mockUpdate).toHaveBeenCalledWith(24, { retries: 1 });
  });
});
