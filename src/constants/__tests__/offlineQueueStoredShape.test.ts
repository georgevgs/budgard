import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { offlineQueue, readPendingWrites } from '@/constants/offlineQueue';

// Entries already sitting in users' IndexedDB were written by this exact
// shape, so these tests read the raw records instead of going through the
// queue's own reader.

const auth = vi.hoisted(() => ({ userId: 'user-a' as string | null }));

vi.mock('@/constants/authStore', () => ({
  getCurrentUserId: () => auth.userId,
}));

const DB_NAME = 'budgard-offline';
const STORE_NAME = 'mutations';
const OLDER_BUILD_ID = 'temp-1760000000000-ab12cd';

const readRawRecords = (): Promise<Record<string, unknown>[]> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const readRequest = db
        .transaction(STORE_NAME, 'readonly')
        .objectStore(STORE_NAME)
        .getAll();
      readRequest.onsuccess = () => {
        db.close();
        resolve(readRequest.result as Record<string, unknown>[]);
      };
      readRequest.onerror = () => {
        db.close();
        reject(readRequest.error);
      };
    };
  });
};

// Seeds a version 2 database the way the build before client ids wrote it.
const seedOlderBuildDatabase = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);

    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, {
        keyPath: 'id',
        autoIncrement: true,
      });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).add({
        type: 'createExpense',
        userId: 'user-a',
        payload: { amount: 12, user_id: 'user-a', __tempId: OLDER_BUILD_ID },
        createdAt: '2026-09-20T10:00:00.000Z',
      });
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
};

// Runs first: the database has to be seeded before anything opens it.
describe('an entry queued by an older build', () => {
  beforeAll(async () => {
    await seedOlderBuildDatabase();
  });

  it('is reported by readPendingWrites under its temp id', async () => {
    const pending = await readPendingWrites();

    expect([...pending.kept]).toEqual([OLDER_BUILD_ID]);
  });

  it('still coalesces an edit and a delete', async () => {
    await offlineQueue.enqueueWithReconcile('updateExpense', {
      id: OLDER_BUILD_ID,
      amount: 30,
    });

    const [merged, ...rest] = await readRawRecords();
    expect(rest).toEqual([]);
    expect(merged.payload).toEqual({
      amount: 30,
      user_id: 'user-a',
      __tempId: OLDER_BUILD_ID,
    });

    await offlineQueue.enqueueWithReconcile('deleteExpense', {
      id: OLDER_BUILD_ID,
    });

    expect(await readRawRecords()).toEqual([]);
  });
});

describe('the stored record', () => {
  beforeEach(async () => {
    auth.userId = 'user-a';
    await offlineQueue.clear();
  });

  it('stores exactly type, userId, payload, createdAt and the generated id', async () => {
    await offlineQueue.enqueueWithReconcile('createExpense', {
      id: 'u-1',
      user_id: 'user-a',
      amount: 5,
    });

    const [record] = await readRawRecords();
    expect(Object.keys(record).sort()).toEqual([
      'createdAt',
      'id',
      'payload',
      'type',
      'userId',
    ]);

    await offlineQueue.update(record.id as number, { retries: 2 });

    const [retried] = await readRawRecords();
    expect(Object.keys(retried).sort()).toEqual([
      'createdAt',
      'id',
      'payload',
      'retries',
      'type',
      'userId',
    ]);
  });

  it('stores a create under its client id', async () => {
    const payload = {
      id: 'u-1',
      user_id: 'user-a',
      __tempId: 'u-1',
      amount: 5,
    };

    await offlineQueue.enqueueWithReconcile('createExpense', payload);

    const [record] = await readRawRecords();
    expect(record.payload).toEqual(payload);
  });
});
