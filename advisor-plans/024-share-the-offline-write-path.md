# Plan 024: One offline write path for expenses and incomes, and a typed queue

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/constants/offlineQueue.ts src/common/hooks/useOfflineSync.ts src/common/hooks/dataOps/useExpenseOps.ts src/common/hooks/dataOps/useIncomeOps.ts src/common/hooks/dataOps/helpers.ts src/constants/__tests__ src/common/hooks/__tests__/useOfflineSync.test.ts src/common/hooks/dataOps/__tests__/useExpenseOps.test.ts`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition. Exception: plan 020 may have reworded the error message in `readOwnerId`
> (`useOfflineSync.ts`, it names a removed "financial space"). Keep whatever text is there, it is not a mismatch.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none. Soft overlap with plan 020 (see the drift check). Land this BEFORE the roadmap packet "Offline
  claim and replay" (see Maintenance notes).
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

The offline save path exists twice: `useExpenseOps.ts:521-576` and `useIncomeOps.ts:158-223` each carry their own
`withClientId`, their own queue-and-apply-locally function and their own offline delete. They are line for line the
same except for two intentional differences (listed below), so every future fix has to be made twice and the income
copy has no unit test at all. The queue itself is untyped: `QueuedMutation.payload` is `Record<string, unknown>`
(`offlineQueue.ts:47`), so the writer builds payloads with a cast and the replayer (`useOfflineSync.ts:144-190`) casts
them back with `as ExpenseWritePayload`, `as string` and so on, and `offlineQueue.ts` repeats the open-database and
transaction boilerplate five times. After this plan there is one shared offline path, a discriminated union keyed by
`MutationType` that makes the compiler enforce the lock-step CLAUDE.md asks for ("`MutationType` and
`useOfflineSync`'s cases stay in lock-step", queueing covers expenses and incomes only), and one `withStore` wrapper.
Nothing the user or the IndexedDB data can observe changes.

## Current state

Files:

- `src/constants/offlineQueue.ts`: the IndexedDB queue, 377 lines. Types at 28-48, five transaction blocks
  (`enqueue` 95, `getAllForAnyUser` 149, `update` 168, `remove` 196, `clear` 215), `reconcileThenEnqueue` 267,
  `readPendingWrites` 327, `mutationOp`/`mutationEntity` 360-376.
- `src/common/hooks/useOfflineSync.ts`: replays the queue. `applyMutation` 144, `readOwnerId` 193.
- `src/common/hooks/dataOps/useExpenseOps.ts`: expense ops. Offline copy: `saveExpenseOffline` 185, `deleteExpenseOffline`
  320, `queueExpenseOffline` 523, `withClientId` 567.
- `src/common/hooks/dataOps/useIncomeOps.ts`: income ops. Offline copy: inline delete fallback 103-120,
  `OfflineDeps` 158, `queueIncomeOffline` 167, `withClientId` 214.
- `src/common/hooks/dataOps/helpers.ts`: `pickByEdit`, `patchById`, `replaceById`. Reused, not edited.
- `src/common/hooks/data/dataFetch.ts` and `dataRefresh.ts` consume `readPendingWrites`. Not edited.

### The stored record (must stay byte-compatible)

IndexedDB database `budgard-offline`, version 2, object store `mutations`, `keyPath: 'id'`, `autoIncrement: true`.
`enqueue` stores exactly `{ type, userId, payload, createdAt }`, IndexedDB adds `id`, `update` may add `retries`.
Do not change `DB_NAME`, `DB_VERSION`, `STORE_NAME`, the upgrade handler or these keys. Every entry in a user's
IndexedDB today was written by that code.

Payload shapes in the wild, from the writers and from git history (`git show 0c6ccc3^:src/common/hooks/dataOps/useExpenseOps.ts`):

- Create since 2026-09-30 (`0c6ccc3`): `{ ...fields, id: <uuid>, user_id: <ownerId>, __tempId: <same uuid> }`.
- Create queued by builds before that commit (version 2 queue, so after 2026-08-22): no `id`, `user_id` set,
  `__tempId: 'temp-<timestamp>-<random>'`. These may still sit in a device that has not synced since. Edits and deletes
  queued against them use `id: 'temp-...'` and coalesce through `__tempId`. They must keep working.
- Update: `{ ...fields, user_id: <ownerId>, id: <rowId> }`. Delete: `{ id: <rowId> }`.
- Expense create/update payloads can also carry `extra_tag_ids: string[]` (`ExpenseWritePayload`,
  `src/common/api/dataAccess.ts:32`), the replay sends it through.

### The two copies, side by side, and every difference

The shared sequence in both: build the payload `{ ...fields, user_id, ...(id for an edit | __tempId for a create) }`,
`offlineQueue.enqueueWithReconcile`, update the list (patch on edit, prepend `{ ...row, created_at: now }` on create),
`haptics.success()`, success toast with `offline.savedOffline`. Delete: `enqueueWithReconcile('delete…', { id })`,
filter the row out, `haptics.success()`, toast `offline.deleteSavedOffline` with `offline.willSync`. Both guard on
`isOfflineError(error)` and return `true` to the mutation runner when they handled it. Both `withClientId` return the
data untouched for an edit and add `id: createClientId()` for a new row.

Differences found, with the decision for each:

| # | Difference | Decision |
| --- | --- | --- |
| 1 | Expense strips write-only `extra_tag_ids` from the local row (`useExpenseOps.ts:546`), income does not strip anything. | Share the strip. It is a no-op for income because `Partial<Expense>` has no such field. |
| 2 | Expense toast description is `offline.receiptNotSaved` when a receipt change is dropped, else `offline.willSync` (`describeOfflineSave`, line 212). Income always says `offline.willSync`. | Intentional, incomes have no receipts. The caller passes the description string, the shared code does not know about receipts. |
| 3 | State setter types differ (`Dispatch<SetStateAction<Expense[]>>` vs `(updater) => void`). | Irrelevant. House rules forbid passing a `setX` into a helper, so the shared code returns a pure list function and each hook applies it. |
| 4 | Expense wraps the offline steps in `deps`, income in `OfflineDeps`, income delete is inline. | Structure only. The sequence is identical. |
| 5 | Edit detection is truthiness (`if (expenseId)`, `pickByEdit`), so an empty-string id counts as a create. | Keep exactly that behaviour in one named predicate. |

No difference is a behaviour bug between the two copies. One real defect exists next to them and is NOT fixed here
(it is a separate decision, report it): an expense deleted while offline never has its receipt file removed. The online
path deletes it in `commitExpenseDelete` (`useExpenseOps.ts:341`), the queued delete and its replay
(`useOfflineSync.ts`, `dataService.deleteExpense`) do not, so the file stays in storage. Account deletion (plan 012)
sweeps receipts, so it is bounded. Also not a drift but worth knowing: `handleIncomeSubmit` returns `null` after an
offline save and `handleExpenseSubmit` returns nothing, that is the callers' contract, leave it.

### Today's queue types and replay

```ts
// src/constants/offlineQueue.ts:28-48
export type MutationType = | 'createExpense' | 'updateExpense' | 'deleteExpense'
  | 'createIncome' | 'updateIncome' | 'deleteIncome';

export type QueuedMutation = {
  id: number;
  type: MutationType;
  userId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
  retries?: number;
};
```

```ts
// src/common/hooks/useOfflineSync.ts:144-190 (shape)
const applyMutation = async (mutation: QueuedMutation): Promise<void> => {
  const { __tempId: _tempId, ...payload } = mutation.payload as Record<string, unknown>;
  switch (mutation.type) {
    case 'createExpense':
      await dataService.createExpense(payload as ExpenseWritePayload, readOwnerId(payload));
      break;
    case 'updateExpense':
      await dataService.updateExpense(payload as ExpenseWritePayload, payload.id as string);
      break;
    case 'deleteExpense':
      await dataService.deleteExpense(payload.id as string);
      break;
    /* the three income cases mirror these with Partial<Expense> */
    default: {
      const unknownType: never = mutation.type;
      throw new Error(`Unknown offline mutation type: ${String(unknownType)}`);
    }
  }
};
```

`mutationOp` and `mutationEntity` (`offlineQueue.ts:360-376`) parse the type string with `startsWith`/`endsWith` and
fall through to `'delete'` and `'expense'`, so a seventh type added to the union would be silently classified instead
of failing to compile.

### Existing tests (names, what they pin)

- `src/constants/__tests__/offlineQueue.test.ts`: enqueue/getAll order, remove, clear, count, `update`, coalescing
  (`enqueueWithReconcile` folds an edit into a pending create, also under a real UUID, cancels create+delete, does not
  cross expense/income, serializes concurrent edits), user scoping, change events, `readPendingWrites`. It enqueues
  loose payloads such as `{ id: 1 }` and `{}`, which a typed queue rejects, so its fixtures need updating.
- `src/constants/__tests__/offlineQueueUpgrade.test.ts`: v1 to v2 upgrade drops unowned entries. Seeds a raw database,
  a model for the new shape test.
- `src/common/hooks/__tests__/useOfflineSync.test.ts`: replay of `createExpense` (with `user_id`), `updateExpense`,
  `deleteExpense`, stop on first failure, online event, connectivity failure keeps the entry, poison drop after the
  retry cap, no double replay, claim released after a bookkeeping failure. It mocks `offlineQueue` and `dataService`
  and has NO income case and NO `__tempId` case.
- `src/common/hooks/dataOps/__tests__/useExpenseOps.test.ts`: `describe('handleExpenseSubmit offline')` (queued
  create under `client-123`, optimistic row without `extra_tag_ids`, queued update by id, receipt warnings, plain sync
  message), `describe('handleExpenseDelete')` including the queued delete. Income offline is not tested anywhere.
- `e2e/offline.spec.ts`: relaunch offline from the snapshot, and an expense saved with no server that syncs on
  reconnect.
- `src/common/hooks/__tests__/useOfflineQueueCount.test.ts`: the pending pill count. Not affected.

### Conventions to match

- Union keyed by a literal already exists in this codebase: `SetAction` in `src/common/hooks/data/dataReducer.ts:83-89`
  (`{ [K in keyof DataState]: {...} }[keyof DataState]`), and `satisfies Record<…>` in `src/constants/proGates.ts:38`.
  Use both.
- Shared op helpers live in `src/common/hooks/dataOps/` beside `helpers.ts`, imported with the `@/` alias, no barrel.

## House rules for this change

- No ternaries, no `?.`, no `let`, no `&&` in JSX, no abbreviations. Use `const` and small arrow helpers.
- Yoda conditions on non-booleans (`undefined !== id`, `'' !== id`), explicit null and empty checks, no truthy checks on
  strings or nullable values (so `if (expenseId)` becomes an explicit predicate, see Step 3).
- Positive checks and `if/else` for real branches. The only negative early return is a top-of-function null guard.
  Blank line before `return` when other statements precede it.
- Never pass a `setX` into a hook or helper: the shared offline code returns a pure list function and the hook calls its
  own setter. Hooks return values.
- Default exports for components only. These are plain modules with named exports, matching `helpers.ts`. Direct
  imports with the `@/` alias, no barrel file. Export a type or function only if another file imports it, knip checks.
- Comments only for a library quirk or a domain-format rule: short plain sentences, no dashes, no emojis. Do not copy
  the old long history comments into new code.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` (it is `tsc -b`, never `tsc --noEmit`) | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/constants/__tests__ src/common/hooks/__tests__/useOfflineSync.test.ts src/common/hooks/dataOps/__tests__/useExpenseOps.test.ts src/common/hooks/data` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743/1,743 plus this plan's new cases) |
| Offline journey | `bun run test:e2e -- e2e/offline.spec.ts` | 2 passed (run in the background) |
| Format | `bun run format:check` | exit 0 (format only files you changed: `bunx prettier --write <files>`) |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |
| Build | `bun run build` | exit 0, `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html`, `netlify.toml` |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify or create):
- `src/constants/offlineQueue.ts`
- `src/common/hooks/useOfflineSync.ts`
- `src/common/hooks/dataOps/offlineWrites.ts` (create)
- `src/common/hooks/dataOps/useExpenseOps.ts`
- `src/common/hooks/dataOps/useIncomeOps.ts`
- `src/constants/__tests__/offlineQueue.test.ts` (fixtures only, so they satisfy the typed queue)
- `src/constants/__tests__/offlineQueueStoredShape.test.ts` (create)
- `src/common/hooks/__tests__/useOfflineSync.test.ts` (add cases)
- `src/common/hooks/dataOps/__tests__/useExpenseOps.test.ts` (add cases)
- `src/common/hooks/dataOps/__tests__/offlineWrites.test.ts` (create)

**Out of scope** (do not touch, even though they look related):
- `src/common/hooks/dataOps/helpers.ts`: plan 020 edits a comment there. Import from it, do not edit it.
- `docs/architecture.md` ("Offline writes"): plan 022 edits that file and the paragraph stays true. `CLAUDE.md`,
  `AGENTS.md`: the owner has uncommitted edits.
- Replay semantics in `useOfflineSync.ts`: the `isSyncing` claim, `drainQueue` order and stop-on-first-failure,
  `MAX_RETRIES`, remove-after-apply, the retry/poison handling. Also `serialized`, the per-user `getAll` filter, the
  `DB_VERSION` and upgrade handler, `notifyChanged`, `createClientId`. That is the roadmap's "Offline claim and replay"
  packet, a separate decision.
- The orphaned receipt file after an offline expense delete, `handleIncomeSubmit`'s `null` return, the online save and
  delete paths, `dataFetch.ts`, `dataRefresh.ts`, `useOfflineQueueCount.ts`.
- Style fixes in old code next to your change. House rules apply to the lines you write.

## Steps

### Step 1: Pin today's behaviour with tests that pass on the unchanged code

Write these first and run them against the current source. Every case must pass now. If one fails, your reading of
the code is wrong: STOP.

1a. Create `src/constants/__tests__/offlineQueueStoredShape.test.ts`. Mock `@/constants/authStore` like
`offlineQueue.test.ts` does (`vi.hoisted` user id, `getCurrentUserId`), `import 'fake-indexeddb/auto'`. Add a helper
`readRawRecords()` that opens `budgard-offline` without a version, reads every record of store `mutations` with
`getAll()`, closes the database and returns them. Cases:
- `stores exactly type, userId, payload, createdAt and the generated id`: enqueue a create, read raw, expect
  `Object.keys(record).sort()` to equal `['createdAt', 'id', 'payload', 'type', 'userId']` and no `retries` key, then
  after `offlineQueue.update(id, { retries: 2 })` the keys also include `retries`.
- `stores a create under its client id`: `enqueueWithReconcile('createExpense', { id: 'u-1', user_id: 'user-a', __tempId: 'u-1', amount: 5 })`,
  raw payload `toEqual` that exact object.
- `still coalesces entries queued by an older build`: seed the database BEFORE the module opens it, like
  `offlineQueueUpgrade.test.ts` does, but at version 2 (`indexedDB.open('budgard-offline', 2)`, create store
  `mutations` with `keyPath: 'id'`, `autoIncrement: true`, add one record
  `{ type: 'createExpense', userId: 'user-a', payload: { amount: 12, user_id: 'user-a', __tempId: 'temp-1760000000000-ab12cd' }, createdAt: '2026-09-20T10:00:00.000Z' }`).
  Then `readPendingWrites()` must list `temp-1760000000000-ab12cd` in `kept`; `enqueueWithReconcile('updateExpense', { id: 'temp-1760000000000-ab12cd', amount: 30 })`
  must fold into it (one record left, payload `amount` 30, `__tempId` kept, no `id` key); a following
  `enqueueWithReconcile('deleteExpense', { id: 'temp-1760000000000-ab12cd' })` must leave the queue empty.
  Because the module opens lazily, put this case in its own `describe` with a `beforeAll` seed, and keep it ahead of
  anything that enqueues. If other cases in the file must run first, split this into a second new file instead.

1b. In `useOfflineSync.test.ts` add cases (extend the `dataService` mock with `createIncome`, `updateIncome`,
`deleteIncome`):
- `createExpense` with `payload: { amount: 10, user_id: 'owner-1', id: 'u-1', __tempId: 'u-1' }` calls
  `createExpense` with `{ amount: 10, user_id: 'owner-1', id: 'u-1' }` and `'owner-1'` (the `__tempId` key is stripped).
- the same for an older entry `{ amount: 10, user_id: 'owner-1', __tempId: 'temp-1760000000000-ab12cd' }`, called with
  `{ amount: 10, user_id: 'owner-1' }`.
- `createIncome`, `updateIncome` (`{ id: 'i1', amount: 5, user_id: 'owner-1' }` replays as `(payload, 'i1')`) and
  `deleteIncome` (`{ id: 'i2' }` replays as `'i2'`).
- a `createExpense` entry with no `user_id` does not call `createExpense`, shows the failure toast and calls
  `mockUpdate` with `{ retries: 1 }` (pins `readOwnerId`).

1c. In `useExpenseOps.test.ts` add cases (that file already mocks everything and renders `useIncomeOps` in
`describe('bulk import failures')`; add a `renderIncomeOps = () => renderHook(() => useIncomeOps()).result` and
`describe('handleIncomeSubmit offline')`, reuse `offline`, `mockEnqueue`, `applyLastSetExpenses`, `mockToast`,
`mockHaptics`; `setIncomes` is the same `mockSetExpenses`; add `createIncome`, `updateIncome`, `deleteIncome` to the
hoisted `mockDataService`):
- offline create: `handleIncomeSubmit({ amount: 40 } as never)` calls `mockEnqueue` with
  `('createIncome', { amount: 40, id: 'client-123', user_id: 'u1', __tempId: 'client-123' })` (exact object, use
  `toHaveBeenCalledWith` without `objectContaining`), the list updater turns `[]` into one row
  `{ amount: 40, id: 'client-123', user_id: 'u1', created_at: <string> }`, `mockHaptics.success` ran once, the toast got
  `title: 'offline.savedOffline'` and `description: 'offline.willSync'`, the call resolved to `null`.
- offline edit: `handleIncomeSubmit({ amount: 41 } as never, 'i1')` enqueues `('updateIncome', { amount: 41, user_id: 'u1', id: 'i1' })`
  and the updater patches the row with id `i1`.
- offline delete: `handleIncomeDelete('i1')` enqueues `('deleteIncome', { id: 'i1' })`, the updater removes the row,
  toast `title: 'offline.deleteSavedOffline'`, `description: 'offline.willSync'`.
- not an offline error (`offline = false`, `createIncome` rejects): nothing is enqueued, `mockHaptics.success` is not
  called.
- an exact expense payload case: `handleExpenseSubmit({ amount: 9, extra_tag_ids: ['t1'] } as never)` offline enqueues
  `('createExpense', { amount: 9, extra_tag_ids: ['t1'], id: 'client-123', user_id: 'u1', __tempId: 'client-123' })`.
- an empty-string edit id is treated as a create: `handleExpenseSubmit({ amount: 9 } as never, '')` enqueues
  `createExpense` (pins difference 5).

Break-check each new group once: temporarily change the line it covers (for 1b drop the `__tempId` strip, for 1c swap
`user_id: ownerId` for `user_id: 'x'` in `queueIncomeOffline`), watch the case fail, edit it back.

**Verify**: `bun run test -- src/constants/__tests__ src/common/hooks/__tests__/useOfflineSync.test.ts src/common/hooks/dataOps/__tests__/useExpenseOps.test.ts` → all pass on unchanged source.

### Step 2: Create the shared offline helpers and switch both hooks

Create `src/common/hooks/dataOps/offlineWrites.ts`. It must not take a setter. Target shape (adjust only to satisfy the
compiler, keep the behaviour and the order enqueue, then list update, then haptics and toast):

```ts
import type { ExpenseWritePayload } from '@/common/api/dataAccess';
import { patchById } from '@/common/hooks/dataOps/helpers';
import type { ToastParams } from '@/common/hooks/useToast';
import { haptics } from '@/constants/haptics';
import { createClientId, offlineQueue } from '@/constants/offlineQueue';
import type { TranslateFunction } from '@/constants/translate';
import type { Expense } from '@/types/Expense';

export type OfflineEntity = 'expense' | 'income';

export type OfflineSave = {
  entity: OfflineEntity;
  fields: ExpenseWritePayload;
  editedId: string | undefined;
  ownerId: string;
};

type OfflineFeedback = {
  toast: (params: ToastParams) => void;
  t: TranslateFunction;
};

const SAVE_TYPES = {
  expense: { create: 'createExpense', update: 'updateExpense' },
  income: { create: 'createIncome', update: 'updateIncome' },
} as const;

const DELETE_TYPES = {
  expense: 'deleteExpense',
  income: 'deleteIncome',
} as const;

// An empty id counts as no id, like the mutation runner's pickByEdit.
const isEditedId = (id: string | undefined): id is string => {
  return undefined !== id && '' !== id;
};

export const withClientId = <Fields extends { id?: string }>(
  fields: Fields,
  editedId: string | undefined,
): Fields => {
  if (isEditedId(editedId)) {
    return fields;
  } else {
    return { ...fields, id: createClientId() };
  }
};

export const queueSaveOffline = async (save: OfflineSave): Promise<void> => {
  const { entity, fields, editedId, ownerId } = save;
  if (isEditedId(editedId)) {
    await offlineQueue.enqueueWithReconcile(SAVE_TYPES[entity].update, {
      ...fields,
      user_id: ownerId,
      id: editedId,
    });
  } else {
    await offlineQueue.enqueueWithReconcile(SAVE_TYPES[entity].create, {
      ...fields,
      user_id: ownerId,
      __tempId: fields.id,
    });
  }
};

export const applyOfflineSave = (rows: Expense[], save: OfflineSave): Expense[] => {
  const { extra_tag_ids: _extraTagIds, ...row } = save.fields;
  const localRow = { ...row, user_id: save.ownerId };
  if (isEditedId(save.editedId)) {
    return patchById(rows, save.editedId, localRow);
  } else {
    const created = { ...localRow, created_at: new Date().toISOString() } as Expense;

    return [created, ...rows];
  }
};

export const queueDeleteOffline = (entity: OfflineEntity, rowId: string): Promise<void> => {
  return offlineQueue.enqueueWithReconcile(DELETE_TYPES[entity], { id: rowId });
};

export const announceOfflineSave = (feedback: OfflineFeedback, description: string): void => {
  haptics.success();
  feedback.toast({
    variant: 'success',
    title: feedback.t('offline.savedOffline'),
    description,
  });
};

export const announceOfflineDelete = (feedback: OfflineFeedback): void => {
  haptics.success();
  feedback.toast({
    variant: 'success',
    title: feedback.t('offline.deleteSavedOffline'),
    description: feedback.t('offline.willSync'),
  });
};
```

The stored payload key order and content must equal today's: `{ ...fields, user_id, id }` for an edit,
`{ ...fields, user_id, __tempId }` for a create (today's `idPayload` spread comes last as well).

Then in `useExpenseOps.ts`:
- Import `withClientId`, `queueSaveOffline`, `applyOfflineSave`, `queueDeleteOffline`, `announceOfflineSave`,
  `announceOfflineDelete`, `type OfflineSave` from `@/common/hooks/dataOps/offlineWrites`.
- Rewrite `saveExpenseOffline` as: if `isOfflineError(error)`, build `const save: OfflineSave = { entity: 'expense', fields: expenseData, editedId: expenseId, ownerId: deps.userId }`,
  `await queueSaveOffline(save)`, `deps.setExpenses((previous) => applyOfflineSave(previous, save))`,
  `announceOfflineSave(deps, describeOfflineSave(deps.t, receiptOptions))`, return `true`, else return `false`
  (`if/else`, no early return). `ExpenseOpDeps` already has `t` and `toast`, so it satisfies the feedback type.
- `deleteExpenseOffline` becomes `await queueDeleteOffline('expense', expenseId)`, the existing
  `deps.setExpenses((prev) => prev.filter(...))`, then `announceOfflineDelete(deps)`.
- Delete `queueExpenseOffline` and the local `withClientId`. Keep `describeOfflineSave` and `hasReceiptChange`.
- Remove imports that became unused (`createClientId`, `offlineQueue`, `patchById`, check each with lint).

In `useIncomeOps.ts`:
- Same imports. `handleIncomeSubmit` keeps `const writeData = withClientId(incomeData, incomeId)`.
- Replace `queueOffline`/`queueIncomeOffline`/`OfflineDeps` with one local `saveIncomeOffline(feedback, setIncomes caller side)`:
  follow the expense shape. Because the setter must not be passed in, write the fallback inline in the hook, for
  example `offlineFallback: (error) => saveIncomeOffline(error, writeData, incomeId)` defined inside the `useMemo`
  closure (it already sees `userId`, `setIncomes`, `toast`, `t`) as:

```ts
const saveIncomeOffline = async (
  error: unknown,
  incomeData: Partial<Expense>,
  incomeId: string | undefined,
): Promise<boolean> => {
  if (isOfflineError(error)) {
    const save: OfflineSave = { entity: 'income', fields: incomeData, editedId: incomeId, ownerId: userId };
    await queueSaveOffline(save);
    setIncomes((previous) => applyOfflineSave(previous, save));
    announceOfflineSave({ toast, t }, t('offline.willSync'));

    return true;
  } else {
    return false;
  }
};
```

  and the delete fallback the same way with `queueDeleteOffline('income', incomeId)`, the existing filter,
  `announceOfflineDelete({ toast, t })`.
- Delete the old `queueIncomeOffline`, `OfflineDeps`, local `withClientId` and the unused imports (`offlineQueue`,
  `createClientId`, `patchById`).

Create `src/common/hooks/dataOps/__tests__/offlineWrites.test.ts`: unit cases for `withClientId` (edit returns the same
object, create adds a uuid-shaped `id` and keeps other fields, empty string counts as a create),
`queueSaveOffline` (mock `@/constants/offlineQueue`; the four type/payload combinations, exact payloads),
`applyOfflineSave` (create prepends with `created_at` and strips `extra_tag_ids`, edit patches only the matching row,
other rows keep identity) and the two announce functions (haptics once, toast args). Break-check one case per
function.

**Verify**: `bun run typecheck` → exit 0. `bun run test -- src/common/hooks/dataOps src/common/hooks/__tests__/useOfflineSync.test.ts` → all pass, including every Step 1 case unchanged.

### Step 3: Add `withStore` and use it for the five transactions

In `offlineQueue.ts` add below `openDb` (or with the other private helpers):

```ts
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
```

Rewrite each method on it, keeping behaviour:
- `enqueue`: `await withStore('readwrite', (store) => { store.add({ type, userId: getCurrentUserId(), payload, createdAt: new Date().toISOString() }); return () => undefined; });` then `notifyChanged()`.
- `getAllForAnyUser`: `return withStore('readonly', (store) => { const request = store.getAll(); return () => request.result as QueuedMutation[]; });`
- `update`: inside the callback `const getRequest = store.get(id); getRequest.onsuccess = () => { const existing = getRequest.result as QueuedMutation | undefined; if (undefined !== existing) { store.put({ ...existing, ...patch }); } };` return `() => undefined`. No `notifyChanged` here, as today.
- `remove`, `clear`: `store.delete(id)` / `store.clear()`, then `notifyChanged()`.
- Keep `notifyChanged()` only for `enqueue`, `remove`, `clear`, as today. It now runs just after the transaction promise
  resolves instead of inside `oncomplete`, which no caller or test can tell apart.
- Leave `openDb`, the upgrade handler and `serialized` untouched.

**Verify**: `bun run test -- src/constants/__tests__ src/common/hooks/__tests__/useOfflineQueueCount.test.ts src/common/hooks/data` → all pass. `bun run typecheck` → exit 0.

### Step 4: Type the queue as a discriminated union

In `offlineQueue.ts`, replace the `MutationType` union and `QueuedMutation` with (import `ExpenseWritePayload` from
`@/common/api/dataAccess` and `Expense` from `@/types/Expense`, both `import type`):

```ts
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

export type MutationType = keyof MutationPayloads;

type QueuedWrite = {
  [Type in MutationType]: { type: Type; payload: MutationPayloads[Type] };
}[MutationType];

export type QueuedMutation = QueuedWrite & {
  id: number;
  userId: string | null;
  createdAt: string;
  retries?: number;
};
```

Notes on the types: `__tempId` exists only on creates (writers only add it for a create, see "The stored record"),
`user_id` is required on creates because replay needs it (`readOwnerId` keeps its runtime check, because the data comes
back from IndexedDB untyped), and `id` is optional on a create because entries from builds before 2026-09-30 have none.
Export only what other files import (`MutationType` is used by tests and helpers, `QueuedMutation` by
`useOfflineSync`), knip will tell you.

Then:
- `enqueue` and `enqueueWithReconcile` become generic: `<Type extends MutationType>(type: Type, payload: MutationPayloads[Type])`.
  `update`'s patch becomes `{ payload?: QueuedMutation['payload']; retries?: number }`.
- The one boundary cast stays where data leaves IndexedDB: `request.result as QueuedMutation[]` in `getAllForAnyUser`.
- `reconcileThenEnqueue(type, payload)`: replace `mutationOp(m.type) === 'create' && mutationEntity(...) === ... && m.payload.__tempId === targetId`
  with a type guard `isQueuedCreate(mutation): mutation is Extract<QueuedMutation, { type: 'createExpense' | 'createIncome' }>`
  so `__tempId` is readable without a cast. Keep the entity match and every branch (delete cancels the create,
  an edit merges into it with its `id` dropped, otherwise a normal enqueue). If the merged payload
  `{ ...pendingCreate.payload, ...edit }` does not typecheck, type the merge as one small function over a create payload
  and allow exactly one `as QueuedMutation['payload']` cast on its result with a one-line reason. If you need more than
  one cast, STOP.
- `readPendingWrites`: replace `mutation.payload.id ?? mutation.payload.__tempId` with a small
  `readRowIdOrNull(mutation: QueuedMutation): string | null` that reads `__tempId` only for the two create types. Keep the
  `typeof id === 'string'` guard at the call site and the same precedence (`id` first, then `__tempId`), so an older
  entry without `id` is still reported under its `temp-...` id.
- Replace `mutationOp` and `mutationEntity` with one record, so a new type cannot be mis-classified:

```ts
const MUTATION_KINDS = {
  createExpense: { op: 'create', entity: 'expense' },
  updateExpense: { op: 'update', entity: 'expense' },
  deleteExpense: { op: 'delete', entity: 'expense' },
  createIncome: { op: 'create', entity: 'income' },
  updateIncome: { op: 'update', entity: 'income' },
  deleteIncome: { op: 'delete', entity: 'income' },
} satisfies Record<MutationType, { op: 'create' | 'update' | 'delete'; entity: 'expense' | 'income' }>;
```

  and read `MUTATION_KINDS[type].op` / `.entity` where the two functions were used.
- Update `offlineQueue.test.ts` fixtures only so they typecheck: a create needs `user_id` (use a local helper such as
  `const createFields = (overrides: Partial<Expense> = {}) => ({ user_id: 'user-a', ...overrides })`), numeric ids like
  `{ id: 1 }` become string ids, `{}` becomes `createFields()`. Keep every assertion's meaning, only add `user_id` to
  expected payloads where the create payload now carries it. Do not delete or weaken a case.

**Verify**: `bun run typecheck` → exit 0 (the replay in `useOfflineSync.ts` still compiles through its casts at this
point because `payload` is read through the old `as Record` path, if it does not, do Step 5 first and run both
verifications together). `bun run test -- src/constants/__tests__` → all pass, including Step 1's stored shape and
legacy cases unchanged.

### Step 5: Replay through the narrowed union, no casts

Rewrite `applyMutation` in `useOfflineSync.ts` so each `case` reads its own narrowed `mutation.payload`:

```ts
const applyMutation = async (mutation: QueuedMutation): Promise<void> => {
  switch (mutation.type) {
    case 'createExpense': {
      const { __tempId: _tempId, ...fields } = mutation.payload;
      await dataService.createExpense(fields, readOwnerId(fields));
      break;
    }
    case 'updateExpense':
      await dataService.updateExpense(mutation.payload, mutation.payload.id);
      break;
    case 'deleteExpense':
      await dataService.deleteExpense(mutation.payload.id);
      break;
    /* createIncome, updateIncome, deleteIncome the same way */
    default: {
      const unknownType: never = mutation;
      throw new Error(`Unknown offline mutation type: ${String(unknownType)}`);
    }
  }
};
```

`readOwnerId` takes `{ user_id?: string }` and keeps its runtime check and message. Keep the `never` guard working: the
narrowing is on `mutation.type`, so assign the guard from `mutation.type` if `mutation` itself does not narrow to `never`
in your TypeScript version. The `__tempId` strip is now only done for the two creates, which are the only types that
ever carry it. Remove `ExpenseWritePayload` and `Expense` imports if they became unused.

**Verify**: `bun run typecheck` → exit 0. `bun run test -- src/common/hooks/__tests__/useOfflineSync.test.ts` → all pass,
including the Step 1b cases.

### Step 6: Prove the compiler now enforces the lock-step, then the full gate

1. Break-check the union: add `archiveExpense: DeletePayload;` to `MutationPayloads`. `bun run typecheck` must fail in
   `useOfflineSync.ts` (the `never` guard) and in `MUTATION_KINDS` (`satisfies`). Edit it back out, typecheck is green
   again. Do not use `git stash` or `git checkout`.
2. Run every command in the table above that applies: typecheck, lint, `bun run test`, `bun run format:check`,
   `npm run knip`, `npm run knip:production`, `~/.agents/house-style/bin/house-lint`, `bun run build`.
3. Run `bun run test:e2e -- e2e/offline.spec.ts` in the background and report the result when it finishes. If Playwright
   browsers are not installed, say so, do not install them.

**Verify**: all of the above exit 0 / pass, `git status --short` lists only in-scope paths.

## Test plan

- New: `offlineQueueStoredShape.test.ts` (raw record keys, create payload, older `temp-...` entry coalesces and is
  reported by `readPendingWrites`), `offlineWrites.test.ts` (shared helpers), `useOfflineSync.test.ts` additions
  (`__tempId` strip for both id styles, income replay, missing `user_id` counted as a retry), `useExpenseOps.test.ts`
  additions (income offline create, edit, delete and the non-offline error, exact expense payload, empty-string id).
- Modelled after: `offlineQueueUpgrade.test.ts` (raw IndexedDB seeding) and the existing `describe('handleExpenseSubmit offline')`.
- Each new case gets a break-check: change the covered line, watch it fail, change it back.
- Verify: `bun run test` → all pass, baseline 1,743 plus the new cases.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0
- [ ] `bun run test` passes, the new stored-shape and offline cases exist and passed before the refactor (Step 1)
- [ ] `bun run lint` 0 warnings, `bun run format:check`, `npm run knip`, `npm run knip:production` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] The union break-check in Step 6 failed typecheck as described and was reverted
- [ ] `e2e/offline.spec.ts` passes, or the report says why it could not run
- [ ] `git diff` shows no change to `DB_NAME`, `DB_VERSION`, `STORE_NAME`, the upgrade handler or the `enqueue` record keys
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- Any Step 1 case fails against the unchanged code.
- A Step 1 or Step 2 comparison shows the two copies differ in a way this plan did not list. If the difference looks
  like a bug whose fix changes behaviour, report it, do not fix it here.
- Typing the merge in `reconcileThenEnqueue` needs more than one cast, or the `never` guard in `applyMutation` cannot be
  kept.
- A change would alter the stored record keys, the database version or what an older `temp-...` entry does on replay.
- The fix seems to need an out-of-scope file (`helpers.ts`, `docs/architecture.md`, `dataFetch.ts`).
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- Order against the roadmap packet "Offline claim and replay" (`advisor-plans/simplification-roadmap.md`, P1): land this
  plan first. That packet adds claim state to each entry and keeps dependent edits and deletes as separate queue
  entries, and the typed union gives it named payload types and a single `withStore` to extend, so it gets smaller. This
  plan deliberately leaves claim, acknowledgement, retry and crash-recovery semantics exactly as they are. The roadmap
  row links `useOfflineSync.ts#L110` and `offlineQueue.ts#L267`, both will have moved after this plan, refresh them.
- Adding a queued entity or write type now means: one entry in `MutationPayloads`, one case in `applyMutation`, one
  entry in `MUTATION_KINDS`. The compiler names the missing ones. The paragraph "Offline writes" in
  `docs/architecture.md` stays accurate, plan 022 owns that file.
- Known and left alone: an offline-deleted expense never removes its receipt file (online delete does). Worth its own
  small plan, the fix is to queue the receipt path with the delete or to sweep orphans.
- A reviewer should look hardest at: the stored payload key order and content in `queueSaveOffline` (compare with the
  Step 1 exact-payload tests), the explicit `isEditedId` predicate replacing truthiness, and that `withStore` resolves
  after `oncomplete` for the read-only `getAll` too (it used to resolve on the request, the result is the same).
- Not done on purpose: no change to `DB_VERSION` (the stored shape does not change), no migration of old `temp-...`
  entries (they keep working through `__tempId`).
