import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { TranslateFunction } from '@/constants/translate';
import type { Expense } from '@/types/Expense';

const mockEnqueue = vi.hoisted(() => vi.fn());
vi.mock('@/constants/offlineQueue', () => ({
  offlineQueue: { enqueueWithReconcile: mockEnqueue },
  createClientId: () => 'client-123',
}));

const mockHaptics = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('@/constants/haptics', () => ({ haptics: mockHaptics }));

import {
  announceOfflineDelete,
  announceOfflineSave,
  applyOfflineSave,
  queueDeleteOffline,
  queueSaveOffline,
  withClientId,
  type OfflineSave,
} from '@/common/hooks/dataOps/offlineWrites';

const makeRow = (overrides: Partial<Expense> = {}): Expense =>
  ({ id: 'e1', user_id: 'u1', amount: 1, ...overrides }) as Expense;

const makeSave = (overrides: Partial<OfflineSave> = {}): OfflineSave => ({
  entity: 'expense',
  fields: { amount: 9 },
  editedId: undefined,
  ownerId: 'u1',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('withClientId', () => {
  const makeFields = (): Partial<Expense> => ({ amount: 1 });

  it('returns the same object for an edit', () => {
    const fields = makeFields();

    expect(withClientId(fields, 'e1')).toBe(fields);
  });

  it('adds a client id to a create and keeps the other fields', () => {
    expect(withClientId(makeFields(), undefined)).toEqual({
      amount: 1,
      id: 'client-123',
    });
  });

  it('treats an empty string as a create', () => {
    expect(withClientId(makeFields(), '')).toEqual({
      amount: 1,
      id: 'client-123',
    });
  });
});

describe('queueSaveOffline', () => {
  it.each([
    ['expense', 'createExpense'],
    ['income', 'createIncome'],
  ] as const)(
    'queues a %s create under its client id',
    async (entity, type) => {
      await queueSaveOffline(
        makeSave({ entity, fields: { amount: 9, id: 'c-1' } }),
      );

      expect(mockEnqueue).toHaveBeenCalledExactlyOnceWith(type, {
        amount: 9,
        id: 'c-1',
        user_id: 'u1',
        __tempId: 'c-1',
      });
    },
  );

  it.each([
    ['expense', 'updateExpense'],
    ['income', 'updateIncome'],
  ] as const)('queues a %s edit by its row id', async (entity, type) => {
    await queueSaveOffline(
      makeSave({ entity, fields: { amount: 9 }, editedId: 'e1' }),
    );

    expect(mockEnqueue).toHaveBeenCalledExactlyOnceWith(type, {
      amount: 9,
      user_id: 'u1',
      id: 'e1',
    });
  });

  it('keeps extra_tag_ids in the queued payload', async () => {
    await queueSaveOffline(
      makeSave({ fields: { amount: 9, id: 'c-1', extra_tag_ids: ['t1'] } }),
    );

    expect(mockEnqueue).toHaveBeenCalledExactlyOnceWith('createExpense', {
      amount: 9,
      id: 'c-1',
      extra_tag_ids: ['t1'],
      user_id: 'u1',
      __tempId: 'c-1',
    });
  });
});

describe('queueDeleteOffline', () => {
  it.each([
    ['expense', 'deleteExpense'],
    ['income', 'deleteIncome'],
  ] as const)('queues a %s delete by id', async (entity, type) => {
    await queueDeleteOffline(entity, 'e1');

    expect(mockEnqueue).toHaveBeenCalledExactlyOnceWith(type, { id: 'e1' });
  });
});

describe('applyOfflineSave', () => {
  it('prepends a create with a created_at and without extra_tag_ids', () => {
    const existing = makeRow({ id: 'old' });

    const rows = applyOfflineSave(
      [existing],
      makeSave({ fields: { amount: 9, id: 'c-1', extra_tag_ids: ['t1'] } }),
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      amount: 9,
      id: 'c-1',
      user_id: 'u1',
      created_at: expect.any(String),
    });
    expect(rows[0]).not.toHaveProperty('extra_tag_ids');
    expect(rows[1]).toBe(existing);
  });

  it('patches only the edited row', () => {
    const untouched = makeRow({ id: 'e2' });

    const rows = applyOfflineSave(
      [makeRow({ id: 'e1' }), untouched],
      makeSave({ fields: { amount: 7 }, editedId: 'e1' }),
    );

    expect(rows[0]).toEqual(makeRow({ id: 'e1', amount: 7 }));
    expect(rows[1]).toBe(untouched);
  });
});

describe('announce functions', () => {
  const t: TranslateFunction = (key) => key;
  const feedback = { toast: vi.fn(), t };

  it('announces a save with the given description', () => {
    announceOfflineSave(feedback, 'offline.receiptNotSaved');

    expect(mockHaptics.success).toHaveBeenCalledTimes(1);
    expect(feedback.toast).toHaveBeenCalledExactlyOnceWith({
      variant: 'success',
      title: 'offline.savedOffline',
      description: 'offline.receiptNotSaved',
    });
  });

  it('announces a delete with the sync message', () => {
    announceOfflineDelete(feedback);

    expect(mockHaptics.success).toHaveBeenCalledTimes(1);
    expect(feedback.toast).toHaveBeenCalledExactlyOnceWith({
      variant: 'success',
      title: 'offline.deleteSavedOffline',
      description: 'offline.willSync',
    });
  });
});
