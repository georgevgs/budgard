import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import {
  offlineQueue,
  OFFLINE_QUEUE_CHANGED_EVENT,
  readPendingWrites,
} from '@/constants/offlineQueue';

// Who the queue believes is signed in. Hoisted so the mock factory below can
// close over it — vi.mock runs before the module body.
const auth = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock('@/constants/authStore', () => ({
  getCurrentUserId: () => auth.userId,
}));

const createFields = <Fields extends object>(fields: Fields) => ({
  user_id: 'user-a',
  ...fields,
});

describe('offlineQueue', () => {
  beforeEach(async () => {
    auth.userId = 'user-a';
    await offlineQueue.clear();
  });

  it('starts empty', async () => {
    const count = await offlineQueue.count();
    expect(count).toBe(0);
  });

  it('enqueues a mutation and retrieves it', async () => {
    await offlineQueue.enqueue(
      'createExpense',
      createFields({
        amount: 10,
        description: 'Test',
      }),
    );

    const all = await offlineQueue.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].type).toBe('createExpense');
    expect(all[0].payload).toEqual({
      user_id: 'user-a',
      amount: 10,
      description: 'Test',
    });
    expect(all[0].createdAt).toBeDefined();
  });

  it('enqueues multiple mutations in order', async () => {
    await offlineQueue.enqueue('createExpense', createFields({ id: '1' }));
    await offlineQueue.enqueue('updateExpense', { id: '2' });
    await offlineQueue.enqueue('deleteExpense', { id: '3' });

    const all = await offlineQueue.getAll();
    expect(all).toHaveLength(3);
    expect(all[0].type).toBe('createExpense');
    expect(all[1].type).toBe('updateExpense');
    expect(all[2].type).toBe('deleteExpense');
  });

  it('removes a specific mutation by id', async () => {
    await offlineQueue.enqueue('createExpense', createFields({ id: '1' }));
    await offlineQueue.enqueue('updateExpense', { id: '2' });

    const all = await offlineQueue.getAll();
    await offlineQueue.remove(all[0].id);

    const remaining = await offlineQueue.getAll();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].type).toBe('updateExpense');
  });

  it('clears all mutations', async () => {
    await offlineQueue.enqueue('createExpense', createFields({ id: '1' }));
    await offlineQueue.enqueue('deleteExpense', { id: '2' });

    await offlineQueue.clear();

    expect(await offlineQueue.count()).toBe(0);
    expect(await offlineQueue.getAll()).toEqual([]);
  });

  it('counts mutations correctly', async () => {
    await offlineQueue.enqueue('createExpense', createFields({}));
    await offlineQueue.enqueue('createExpense', createFields({}));
    await offlineQueue.enqueue('createExpense', createFields({}));

    expect(await offlineQueue.count()).toBe(3);
  });

  it('update() patches retries while preserving other fields', async () => {
    await offlineQueue.enqueue('deleteExpense', { id: 'x' });
    const [m] = await offlineQueue.getAll();

    await offlineQueue.update(m.id, { retries: 3 });

    const [updated] = await offlineQueue.getAll();
    expect(updated.retries).toBe(3);
    expect(updated.type).toBe('deleteExpense');
    expect(updated.payload).toEqual({ id: 'x' });
  });

  describe('enqueueWithReconcile', () => {
    it('folds an offline edit into a not-yet-synced create', async () => {
      await offlineQueue.enqueue(
        'createExpense',
        createFields({
          __tempId: 'temp-1',
          amount: 10,
          description: 'A',
        }),
      );

      await offlineQueue.enqueueWithReconcile('updateExpense', {
        id: 'temp-1',
        amount: 25,
      });

      const all = await offlineQueue.getAll();
      expect(all).toHaveLength(1);
      expect(all[0].type).toBe('createExpense');
      expect(all[0].payload).toMatchObject({
        __tempId: 'temp-1',
        amount: 25,
        description: 'A',
      });
      // The temp id must never be persisted as a real column.
      expect(all[0].payload.id).toBeUndefined();
    });

    // Offline creates now carry a real UUID rather than a "temp-" id, so the
    // row keeps its id on the server. Coalescing must not depend on a prefix.
    it('folds an edit into a pending create filed under a real UUID', async () => {
      const id = '6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
      await offlineQueue.enqueueWithReconcile(
        'createExpense',
        createFields({
          id,
          __tempId: id,
          amount: 5,
        }),
      );
      await offlineQueue.enqueueWithReconcile('updateExpense', {
        id,
        amount: 6,
      });

      const all = await offlineQueue.getAll();
      expect(all).toHaveLength(1);
      expect(all[0].payload).toEqual({
        user_id: 'user-a',
        id,
        __tempId: id,
        amount: 6,
      });
    });

    it('cancels out a create+delete done entirely offline', async () => {
      await offlineQueue.enqueue(
        'createIncome',
        createFields({
          __tempId: 'temp-2',
          amount: 5,
        }),
      );

      await offlineQueue.enqueueWithReconcile('deleteIncome', { id: 'temp-2' });

      expect(await offlineQueue.count()).toBe(0);
    });

    it('enqueues normally when the target is a real (synced) id', async () => {
      await offlineQueue.enqueueWithReconcile('updateExpense', {
        id: 'real-123',
        amount: 9,
      });

      const all = await offlineQueue.getAll();
      expect(all).toHaveLength(1);
      expect(all[0].type).toBe('updateExpense');
      expect(all[0].payload).toEqual({ id: 'real-123', amount: 9 });
    });

    // Reconciling is a read-modify-write across separate IndexedDB
    // transactions. Two edits that overlap at the await both read the same
    // pending create, and the second write lands on top of the first.
    it('does not lose an edit when two land at once', async () => {
      await offlineQueue.enqueue(
        'createExpense',
        createFields({
          __tempId: 'temp-race',
          amount: 10,
          description: 'A',
        }),
      );

      await Promise.all([
        offlineQueue.enqueueWithReconcile('updateExpense', {
          id: 'temp-race',
          amount: 25,
        }),
        offlineQueue.enqueueWithReconcile('updateExpense', {
          id: 'temp-race',
          description: 'B',
        }),
      ]);

      const all = await offlineQueue.getAll();
      expect(all).toHaveLength(1);
      expect(all[0].payload).toMatchObject({ amount: 25, description: 'B' });
    });

    it('does not cross expense/income when reconciling temp ids', async () => {
      await offlineQueue.enqueue(
        'createExpense',
        createFields({
          __tempId: 'temp-3',
          amount: 1,
        }),
      );

      await offlineQueue.enqueueWithReconcile('deleteIncome', { id: 'temp-3' });

      const types = (await offlineQueue.getAll()).map((m) => m.type).sort();
      expect(types).toEqual(['createExpense', 'deleteIncome']);
    });
  });

  // IndexedDB is per-device, not per-account, and the queue survives a sign
  // out. Replay attributes rows to whoever is signed in at the time, so an
  // unscoped queue files one user's spending under the next user's account.
  describe('user scoping', () => {
    it('keeps another user’s queued writes out of this user’s sync set', async () => {
      await offlineQueue.enqueue(
        'createExpense',
        createFields({
          amount: 42,
          description: 'A groceries',
        }),
      );

      auth.userId = 'user-b';

      expect(await offlineQueue.getAll()).toEqual([]);
    });

    it('hides another user’s backlog from the pending count', async () => {
      await offlineQueue.enqueue('createExpense', createFields({ amount: 1 }));
      await offlineQueue.enqueue('createExpense', createFields({ amount: 2 }));

      auth.userId = 'user-b';
      expect(await offlineQueue.count()).toBe(0);

      await offlineQueue.enqueue('createExpense', createFields({ amount: 3 }));
      expect(await offlineQueue.count()).toBe(1);
    });

    it('surfaces nothing at all while signed out', async () => {
      await offlineQueue.enqueue('createExpense', createFields({ amount: 7 }));

      auth.userId = null;

      expect(await offlineQueue.getAll()).toEqual([]);
      expect(await offlineQueue.count()).toBe(0);
    });

    it('preserves the author’s writes for when they sign back in', async () => {
      await offlineQueue.enqueue('createExpense', createFields({ amount: 15 }));

      auth.userId = 'user-b';
      expect(await offlineQueue.count()).toBe(0);

      auth.userId = 'user-a';
      const mine = await offlineQueue.getAll();
      expect(mine).toHaveLength(1);
      expect(mine[0].payload).toEqual({ user_id: 'user-a', amount: 15 });
    });

    it('stamps the author on every entry', async () => {
      await offlineQueue.enqueue('createExpense', createFields({ amount: 1 }));
      auth.userId = 'user-b';
      await offlineQueue.enqueue('createIncome', createFields({ amount: 2 }));

      const everyone = await offlineQueue.getAllForAnyUser();
      expect(everyone.map((m) => m.userId)).toEqual(['user-a', 'user-b']);
    });

    it('does not coalesce a temp id across users', async () => {
      await offlineQueue.enqueue(
        'createExpense',
        createFields({
          __tempId: 'temp-9',
          amount: 10,
        }),
      );

      // Same temp id, different account: this must not fold into — or delete —
      // the other user's pending create.
      auth.userId = 'user-b';
      await offlineQueue.enqueueWithReconcile('deleteExpense', {
        id: 'temp-9',
      });

      auth.userId = 'user-a';
      const mine = await offlineQueue.getAll();
      expect(mine).toHaveLength(1);
      expect(mine[0].type).toBe('createExpense');
    });
  });

  describe('change events', () => {
    it('dispatches on enqueue and remove', async () => {
      const handler = vi.fn();
      window.addEventListener(OFFLINE_QUEUE_CHANGED_EVENT, handler);

      await offlineQueue.enqueue('createExpense', createFields({}));
      const [m] = await offlineQueue.getAll();
      await offlineQueue.remove(m.id);

      window.removeEventListener(OFFLINE_QUEUE_CHANGED_EVENT, handler);
      expect(handler).toHaveBeenCalledTimes(2);
    });
  });

  it('reports which rows are still owed to the server', async () => {
    await offlineQueue.enqueue(
      'createExpense',
      createFields({ id: 'new', __tempId: 'new' }),
    );
    await offlineQueue.enqueue('updateIncome', { id: 'edited' });
    await offlineQueue.enqueue('deleteExpense', { id: 'gone' });

    const pending = await readPendingWrites();

    expect([...pending.kept].sort()).toEqual(['edited', 'new']);
    expect([...pending.deleted]).toEqual(['gone']);
  });

  it('keeps a write on the device while it is sent, then removes it', async () => {
    const readStored = () => offlineQueue.getAllForAnyUser();

    const result = await offlineQueue.withWriteAhead(
      'createExpense',
      createFields({ id: 'e1', __tempId: 'e1' }),
      async () => {
        expect(await readStored()).toHaveLength(1);
        expect(await offlineQueue.getAll()).toHaveLength(0);

        return 'saved';
      },
    );

    expect(result).toBe('saved');
    expect(await readStored()).toHaveLength(0);
  });

  it('offers a write whose app was closed mid-request to the next launch', async () => {
    void offlineQueue.withWriteAhead(
      'createExpense',
      createFields({ id: 'e1', __tempId: 'e1' }),
      () => new Promise(() => {}),
    );
    await vi.waitFor(async () => {
      expect(await offlineQueue.getAllForAnyUser()).toHaveLength(1);
    });

    vi.resetModules();
    const relaunched = await import('@/constants/offlineQueue');

    expect(await relaunched.offlineQueue.getAll()).toHaveLength(1);
  });
});
