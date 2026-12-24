import type { ExpenseWritePayload } from '@/common/api/dataAccess';
import { getCurrentUserId } from '@/constants/authStore';
import type { Expense } from '@/types/Expense';

/**
 * Queue of writes made while offline, replayed once the server is reachable.
 *
 * Every entry records the user who made it. IndexedDB is per-device, not
 * per-account, and the queue outlives a sign-out — so without an owner stamp
 * the entries are simply "whatever is pending on this device", and the next
 * person to sign in drains them. `expenses.user_id` defaults to `auth.uid()`,
 * so a replayed create lands in whoever is signed in *now*, not whoever wrote
 * it: user A's groceries would appear in user B's ledger, and A would lose
 * them. Reads are scoped to the current user so that cannot happen.
 *
 * Scoping rather than clearing on sign-out is deliberate. A queued row is the
 * only copy that exists — the server has never seen it — so dropping it at
 * sign-out would destroy user data to solve a problem that ownership already
 * solves. Signing back in replays exactly what you left behind.
 */

const DB_NAME = 'budgard-offline';
// v2 added the userId stamp. See onupgradeneeded for what happens to entries
// written before it.
const DB_VERSION = 2;
const STORE_NAME = 'mutations';

// Fired on the window after the queue gains or loses entries so UI (e.g. the
// "pending sync" pill) can re-read the count without polling.
export const OFFLINE_QUEUE_CHANGED_EVENT = 'budgard-offline-queue-changed';

type CreatePayload<Fields> = Fields & { user_id: string; __tempId?: string };
type UpdatePayload<Fields> = Fields & { id: string };
type DeletePayload = { id: string };

// One entry per queued write. Adding a type here fails the build in
// useOfflineSync's switch and in MUTATION_KINDS until both handle it.
type MutationPayloads = {
  createExpense: CreatePayload<ExpenseWritePayload>;
  updateExpense: UpdatePayload<ExpenseWritePayload>;
  deleteExpense: DeletePayload;
  createIncome: CreatePayload<Partial<Expense>>;
  updateIncome: UpdatePayload<Partial<Expense>>;
  deleteIncome: DeletePayload;
};

type MutationType = keyof MutationPayloads;

type QueuedWrite = {
  [Type in MutationType]: { type: Type; payload: MutationPayloads[Type] };
}[MutationType];

export type QueuedMutation = QueuedWrite & {
  id: number;
  // Who wrote this. Null only for an entry queued with no session, which
  // cannot be attributed and is therefore never replayed for anyone.
  userId: string | null;
  createdAt: string;
  // Number of failed sync attempts due to a *permanent* (non-connectivity)
  // error. Lets useOfflineSync drop a poison message instead of deadlocking.
  retries?: number;
};

const MUTATION_KINDS = {
  createExpense: { op: 'create', entity: 'expense' },
  updateExpense: { op: 'update', entity: 'expense' },
  deleteExpense: { op: 'delete', entity: 'expense' },
  createIncome: { op: 'create', entity: 'income' },
  updateIncome: { op: 'update', entity: 'income' },
  deleteIncome: { op: 'delete', entity: 'income' },
} satisfies Record<
  MutationType,
  { op: 'create' | 'update' | 'delete'; entity: 'expense' | 'income' }
>;

type PendingCreate = Extract<
  QueuedMutation,
  { type: 'createExpense' | 'createIncome' }
>;

const isQueuedCreate = (
  mutation: QueuedMutation,
): mutation is PendingCreate => {
  return 'create' === MUTATION_KINDS[mutation.type].op;
};

// The id an offline-created row is written with — a real UUID, not a
// placeholder. The row keeps it on the server: the queued create sends it, so
// a replay of a create that already landed is recognised instead of inserted
// twice, and an edit queued after the create synced targets a row that exists.
// (The payload key is still `__tempId`: entries queued by older builds carry
// "temp-…" ids under it and must keep coalescing.)
export const createClientId = (): string => crypto.randomUUID();

const openDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });

        return;
      }

      // Entries written before v2 carry no owner. Stamping them with whoever
      // happens to trigger the upgrade would recreate the exact bug the stamp
      // exists to prevent — on a shared device that is the *next* person to
      // sign in, not the author. They cannot be attributed, so they go. The
      // window is small (a queue is only non-empty while a write is waiting
      // on the network) and losing a pending row beats filing it under a
      // stranger's account.
      if (event.oldVersion < 2) {
        request.transaction?.objectStore(STORE_NAME).clear();
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// Opens the database for one transaction and closes it when the transaction
// settles. `run` queues the requests and returns how to read the result.
const withStore = async <Result>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => () => Result,
): Promise<Result> => {
  const db = await openDb();
  const transaction = db.transaction(STORE_NAME, mode);
  const readResult = run(transaction.objectStore(STORE_NAME));

  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      db.close();
      resolve(readResult());
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
};

export const offlineQueue = {
  async enqueue<Type extends MutationType>(
    type: Type,
    payload: MutationPayloads[Type],
  ): Promise<void> {
    await withStore('readwrite', (store) => {
      store.add({
        type,
        userId: getCurrentUserId(),
        payload,
        createdAt: new Date().toISOString(),
      });

      return () => undefined;
    });
    notifyChanged();
  },

  // Keeps a copy of the write on the device while `run` sends it. The entry is
  // hidden from the sync pass and the pending count for as long as this page
  // lives, a relaunch no longer hides it and sends it again.
  async withWriteAhead<Type extends MutationType, Result>(
    type: Type,
    payload: MutationPayloads[Type],
    run: () => Promise<Result>,
  ): Promise<Result> {
    const entryId = await enqueueInFlightOrNull(type, payload);
    try {
      return await run();
    } finally {
      if (null !== entryId) {
        await offlineQueue.remove(entryId).catch(() => undefined);
        inFlightIds.delete(entryId);
      }
    }
  },

  // Enqueue, but first collapse chains that act on a not-yet-synced offline
  // create (identified by its temp id). An edit folds into the pending create;
  // a delete cancels it out entirely — so the server never sees an op for an id
  // it was never told about.
  async enqueueWithReconcile<Type extends MutationType>(
    type: Type,
    payload: MutationPayloads[Type],
  ): Promise<void> {
    return serialized(() => reconcileThenEnqueue(type, payload));
  },

  // Only the signed-in user's own entries. Every other read — the sync pass,
  // the create/edit coalescing, the pending count — is built on this, so the
  // ownership check has exactly one home.
  async getAll(): Promise<QueuedMutation[]> {
    const all = await offlineQueue.getAllForAnyUser();
    const currentUserId = getCurrentUserId();
    if (currentUserId === null) {
      return [];
    }

    return all.filter(
      (mutation) =>
        mutation.userId === currentUserId &&
        false === inFlightIds.has(mutation.id),
    );
  },

  // Ownership-blind read. Only for maintenance that must see the whole store
  // (tests, diagnostics) — never for replay.
  async getAllForAnyUser(): Promise<QueuedMutation[]> {
    return withStore('readonly', (store) => {
      const request = store.getAll();

      return () => request.result as QueuedMutation[];
    });
  },

  // Read-modify-write a single queued mutation (payload merge / retry count).
  async update(
    id: number,
    patch: { payload?: QueuedMutation['payload']; retries?: number },
  ): Promise<void> {
    await withStore('readwrite', (store) => {
      const getRequest = store.get(id);

      getRequest.onsuccess = () => {
        const existing = getRequest.result as QueuedMutation | undefined;
        if (undefined !== existing) {
          store.put({ ...existing, ...patch });
        }
      };

      return () => undefined;
    });
  },

  async remove(id: number): Promise<void> {
    await withStore('readwrite', (store) => {
      store.delete(id);

      return () => undefined;
    });
    notifyChanged();
  },

  async clear(): Promise<void> {
    await withStore('readwrite', (store) => {
      store.clear();

      return () => undefined;
    });
    notifyChanged();
  },

  // Drives the "pending sync" pill, so it counts what this user would actually
  // sync — a store-wide count() would show them someone else's backlog.
  async count(): Promise<number> {
    const mine = await offlineQueue.getAll();

    return mine.length;
  },
};

// Entries whose request this page is still sending.
const inFlightIds = new Set<number>();

const enqueueInFlightOrNull = async <Type extends MutationType>(
  type: Type,
  payload: MutationPayloads[Type],
): Promise<number | null> => {
  try {
    const entryId = await withStore('readwrite', (store) => {
      const request = store.add({
        type,
        userId: getCurrentUserId(),
        payload,
        createdAt: new Date().toISOString(),
      });
      request.onsuccess = () => inFlightIds.add(request.result as number);

      return () => request.result as number;
    });

    return entryId;
  } catch {
    return null;
  }
};

// Reconciling is a read-modify-write spread across several IndexedDB
// transactions, and IndexedDB gives no atomicity across them. Two edits to the
// same pending create that overlap at an await both read the pre-merge state,
// and whichever writes second silently discards the other's field. Running
// them through one chain is what makes the whole read-merge-write indivisible.
//
// Only the compound operation needs this. enqueue/update/remove/clear are each
// a single transaction, which IndexedDB already serialises.
let reconcileChain: Promise<unknown> = Promise.resolve();

const serialized = <T>(operation: () => Promise<T>): Promise<T> => {
  // Same callback on both branches: a rejected predecessor must not stop the
  // next caller from running.
  const result = reconcileChain.then(operation, operation);
  // The chain only sequences — it must not retain results, and a rejection
  // here is the caller's to handle, not an unhandled one.
  reconcileChain = result.catch(() => undefined);

  return result;
};

// Collapses a chain acting on a not-yet-synced offline create (identified by
// the id it was queued under): an edit folds into the pending create, a delete cancels it out
// entirely — so the server never sees an op for an id it was never told about.
const reconcileThenEnqueue = async <Type extends MutationType>(
  type: Type,
  payload: MutationPayloads[Type],
): Promise<void> => {
  const pendingCreate = await findPendingCreate(type, payload);

  if (undefined !== pendingCreate) {
    if ('delete' === MUTATION_KINDS[type].op) {
      await offlineQueue.remove(pendingCreate.id);
    } else {
      // Merge the edit into the queued create. The edit's `id` is dropped: the
      // queued create already carries the row's id (or, from an older build,
      // a "temp-…" one that must never reach the server as a column).
      const { id: _omitId, ...edit } = payload;
      await offlineQueue.update(pendingCreate.id, {
        payload: { ...pendingCreate.payload, ...edit },
      });
    }
  } else {
    // No pending create (it already synced): a normal enqueue.
    await offlineQueue.enqueue(type, payload);
  }
};

const findPendingCreate = async <Type extends MutationType>(
  type: Type,
  payload: MutationPayloads[Type],
): Promise<PendingCreate | undefined> => {
  const { op, entity } = MUTATION_KINDS[type];
  const targetId = payload.id;

  if (('update' === op || 'delete' === op) && 'string' === typeof targetId) {
    const all = await offlineQueue.getAll();

    return all.find(
      (mutation): mutation is PendingCreate =>
        isQueuedCreate(mutation) &&
        entity === MUTATION_KINDS[mutation.type].entity &&
        targetId === mutation.payload.__tempId,
    );
  } else {
    return undefined;
  }
};

/**
 * The rows the queue still owes the server, by id.
 *
 * A refetch that lands before the queue drains knows nothing about them: it
 * replaced an offline-saved row's window with server rows that did not have it
 * yet, so the expense vanished until the sync caught up, an offline edit
 * reverted, and an offline delete came back. The data layer lays these back
 * over whatever the server returned.
 */
export type PendingWrites = {
  // Created or edited here and not yet synced: the local row is the truth.
  kept: ReadonlySet<string>;
  // Deleted here and not yet synced: the row must stay gone.
  deleted: ReadonlySet<string>;
};

const NO_PENDING_WRITES: PendingWrites = {
  kept: new Set(),
  deleted: new Set(),
};

export const readPendingWrites = async (): Promise<PendingWrites> => {
  let mutations: QueuedMutation[];
  try {
    mutations = await offlineQueue.getAll();
  } catch {
    // No IndexedDB (private mode, an old engine): nothing can be queued, so
    // there is nothing to lay back over the server's rows.
    return NO_PENDING_WRITES;
  }

  const kept = new Set<string>();
  const deleted = new Set<string>();
  for (const mutation of mutations) {
    const id = readRowIdOrNull(mutation);
    if ('string' === typeof id) {
      if ('delete' === MUTATION_KINDS[mutation.type].op) {
        deleted.add(id);
      } else {
        kept.add(id);
      }
    }
  }

  return { kept, deleted };
};

const notifyChanged = (): void => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OFFLINE_QUEUE_CHANGED_EVENT));
  }
};

const readRowIdOrNull = (mutation: QueuedMutation): string | null => {
  if (isQueuedCreate(mutation)) {
    return mutation.payload.id ?? mutation.payload.__tempId ?? null;
  } else {
    return mutation.payload.id;
  }
};
