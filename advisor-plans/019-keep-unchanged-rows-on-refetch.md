# Plan 019: A refetch that changed nothing re-renders nothing and rewrites no snapshot

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 4c6ef7e -- src/common/hooks/data src/common/contexts/dataContextHelpers.ts src/common/contexts/__tests__/dataContextHelpers.test.ts`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none (pairs well with plan 018, which removes the other resume-time churn)
- **Category**: perf
- **Planned at**: commit `4c6ef7e`, 2026-12-07

## Why this matters

When the installed app comes back to the foreground after 30 seconds or more, it re-reads the whole 12-month
transaction window (`useDataLifecycle.ts:120`). The heaviest account today has 933 expense rows in that window, about
600 KB of JSON. Every fetched array is a fresh object, so the store swaps in new identities for every row even when
nothing changed on the server. Every memo keyed on those arrays (Trends, the Activity sort, Today guidance) then
recomputes in every mounted tab, Activity re-renders its whole list, and 2 seconds later `useDataSnapshot`
synchronously stringifies the whole dataset into localStorage again. All of that work is wasted when nothing
changed, which is the usual case.

This plan makes the store keep the previous object for every row whose content did not change, and the previous
array (and the previous state) when nothing moved. The download itself stays as it is. Reducing it needs an
`updated_at` column for delta reads, which is a larger, separate change (see the README).

## Current state

- `src/common/hooks/data/dataReducer.ts`: the single reducer behind the data store.
  - `DataState` (lines 11-31) holds eight row arrays, each row typed with `id: string`: `categories`, `expenses`,
    `incomes`, `recurringExpenses`, `recurringIncomes`, `tags`, `templates`, `categoryBudgets`. It also holds
    primitives, `notificationPreferences` (an object) and `loadedOptionalDomains` (`string[]`, not rows).
  - The `applyPrimary` branch (around line 125) merges blindly, so every boot or refetch makes a new state:

```ts
  if (action.type === 'applyPrimary') {
    return { ...state, ...action.values };
  }
```

  - The `set` branch (around lines 129-143) already bails out on reference equality, but a refetch never produces an
    equal reference, so the comment's promise never holds for a refetch:

```ts
  const key = action.key as keyof DataState;
  const previous = state[key] as unknown;
  const next = resolve(action.value as Updater<unknown>, previous);
  // Bail out when nothing moved. A refetch that returns an identical array
  // still produces a new reference, and without this every consumer of that
  // slice re-renders for a fetch that changed nothing.
  if (next === previous) {
    return state;
  }

  return { ...state, [key]: next };
```

- `src/common/hooks/data/dataFetch.ts:84-134` (`performFetch`): dispatches `applyPrimary` with categories, recurring
  expenses, budget fields and flags (built at lines 180-190), then calls `setExpenses`/`setIncomes` through
  `keepPendingWrites` and `replaceRecentWindow`. `dataSupporting.ts`, `dataDeferred.ts` and `dataOptional.ts` call
  `setTags`, `setCategoryBudgets`, `setRecurringIncomes` and `setTemplates`. All of these go through the reducer, so
  fixing the reducer covers every path. Do not edit `dataFetch.ts`.
- `src/common/hooks/data/useDataSnapshot.ts:8-22`: a 2-second debounced `saveDataSnapshot` keyed on the whole
  `data` object. If the reducer returns the same state, no save is scheduled.
- `src/common/contexts/dataContextHelpers.ts`: the pure array helpers (`mergeUniqueById`, `replaceRecentWindow`,
  `keepPendingWrites`), each with a short comment saying why it exists. Tests in
  `src/common/contexts/__tests__/dataContextHelpers.test.ts`. Reducer tests in
  `src/common/hooks/data/__tests__/dataReducer.test.ts` (fixture `expense(id)` at line 10, `describe('set')`,
  `describe('applyPrimary')` around line 153).

## House rules for this change

- No ternaries, no optional chaining, no `let`. Explicit checks: `undefined !== previousRow`.
- Yoda for comparisons against literals: `'applyPrimary' === action.type` in new lines. Leave existing lines alone.
- No early returns to split real branches, write `if/else`. Blank line before `return` when statements precede it.
- Do not introduce constructs the repo does not use (no `flatMap`, `toSorted`, `Object.fromEntries`, `structuredClone`
  for comparison).
- One-line comment for a non-obvious constraint, short plain sentences, no dashes.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | 0 errors, 0 warnings |
| Narrow tests | `npx vitest run src/common/hooks/data src/common/contexts` | all pass |
| All tests | `npm run test` | all pass |
| Format check | `npx prettier --check src/common/hooks/data src/common/contexts` | no warnings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify):
- `src/common/contexts/dataContextHelpers.ts` (add one exported helper and its private helpers)
- `src/common/contexts/__tests__/dataContextHelpers.test.ts` (add cases)
- `src/common/hooks/data/dataReducer.ts` (the `applyPrimary` and `set` branches only)
- `src/common/hooks/data/__tests__/dataReducer.test.ts` (add cases)

**Out of scope** (do not touch, even though they look related):
- `dataFetch.ts`, `useDataLifecycle.ts` and `DATA_FRESH_MS`: how often the app refetches is a product decision
  documented in `docs/architecture.md`.
- `useDataSnapshot.ts` and `dataCache.ts`: moving the snapshot to idle time or IndexedDB is a separate change.
- The `hydrate` and `reset` branches.
- Any schema change (`updated_at`, delta reads).

## Steps

### Step 1: Add `reuseUnchangedRows` to `dataContextHelpers.ts`

Append below `keepPendingWrites`:

```ts
// Keeps the previous object for every row the server returned unchanged, and
// the previous array when nothing moved, so an idle refetch re-renders nothing.
export const reuseUnchangedRows = <T extends { id: string }>(
  previous: T[],
  next: T[],
): T[] => {
  const previousById = new Map(previous.map((row) => [row.id, row]));
  const rows = next.map((row) =>
    pickUnchangedRow(previousById.get(row.id), row),
  );
  if (isSameList(previous, rows)) {
    return previous;
  } else {
    return rows;
  }
};

const pickUnchangedRow = <T>(previousRow: T | undefined, row: T): T => {
  if (undefined !== previousRow && isSameRow(previousRow, row)) {
    return previousRow;
  } else {
    return row;
  }
};

const isSameRow = <T>(first: T, second: T): boolean => {
  return first === second || JSON.stringify(first) === JSON.stringify(second);
};

const isSameList = <T>(first: T[], second: T[]): boolean => {
  return (
    first.length === second.length &&
    first.every((row, index) => row === second[index])
  );
};
```

The reference check in `isSameRow` comes first so an optimistic write, which keeps every other row's identity,
never stringifies them. `JSON.stringify` compares nested embeds (category, tag, extra tags) too. Key order can
differ between an optimistic row built on the client and the server row; that only reports "changed", which is
the safe answer.

Add cases to `dataContextHelpers.test.ts` under a new `describe('reuseUnchangedRows')`:

- equal content in new objects → returns the `previous` array (`toBe`);
- one row's `amount` changed → new array, the changed row is the new object, the others are the previous objects
  (`toBe` per row);
- a row removed → new array without it;
- same rows in a different order → new array (order is part of the state);
- a nested embed changed (for example `category.name`) → that row is the new object.

**Verify**: `npx vitest run src/common/contexts` → all pass, 5 new cases.

### Step 2: Use it in the reducer's `set` branch for row arrays

In `dataReducer.ts`, add below the reducer:

```ts
const ROW_KEYS: ReadonlyArray<keyof DataState> = [
  'categories',
  'expenses',
  'incomes',
  'recurringExpenses',
  'recurringIncomes',
  'tags',
  'templates',
  'categoryBudgets',
];

const keepUnchangedRows = (
  key: keyof DataState,
  previous: unknown,
  next: unknown,
): unknown => {
  if (ROW_KEYS.includes(key)) {
    return reuseUnchangedRows(
      previous as Array<{ id: string }>,
      next as Array<{ id: string }>,
    );
  } else {
    return next;
  }
};
```

and in the `set` branch change `const next = resolve(...)` to

```ts
  const next = keepUnchangedRows(
    key,
    previous,
    resolve(action.value as Updater<unknown>, previous),
  );
```

The existing `if (next === previous) { return state; }` then does the bail-out its comment describes. The casts stay
inside this one boundary, next to the reducer's existing cast. If the lint config rejects them, STOP.

**Verify**: `npx vitest run src/common/hooks/data` → all existing cases pass.

### Step 3: Make `applyPrimary` keep unchanged values and the whole state

Replace the `applyPrimary` branch body with a call to a helper below the reducer:

```ts
const applyPrimaryValues = (
  state: DataState,
  values: Partial<DataState>,
): DataState => {
  const keys = Object.keys(values) as Array<keyof DataState>;
  const next = keys.reduce<DataState>(
    (merged, key) => ({
      ...merged,
      [key]: keepUnchangedRows(key, state[key], values[key]),
    }),
    state,
  );
  if (keys.every((key) => next[key] === state[key])) {
    return state;
  } else {
    return next;
  }
};
```

If house-lint or ESLint objects to the shape, keep the behaviour and adjust the form. The contract is: every key in `values` replaces its value in state, row arrays go
through `keepUnchangedRows`, and the result is `state` itself when no key changed.

Add cases to `dataReducer.test.ts`:

- `set` on `expenses` with a new array of equal rows → `dataReducer` returns the same state object (`toBe`);
- `set` on `expenses` with one changed row → new state, unchanged rows keep identity;
- `set` on `loadedOptionalDomains` with a new equal `string[]` → new state (not a row key, behaviour unchanged);
- `applyPrimary` with values equal to the current state but new objects (categories, `monthlyBudget`,
  `isInitialized: true`) → same state object;
- `applyPrimary` with a changed `monthlyBudget` → new state, `categories` keeps identity.

Break-check: temporarily make `keepUnchangedRows` always return `next`, confirm the identity cases fail, restore.

**Verify**: `npx vitest run src/common/hooks/data src/common/contexts` → all pass.

### Step 4: Full checks

**Verify**: `npm run typecheck` → exit 0. `npm run lint` → 0 errors, 0 warnings. `npm run test` → all pass,
including `useDataLayer.test.ts` (it pins the boot order and pending-write behaviour; it must pass without edits).

## Test plan

- 5 helper cases, 5 reducer cases, break-checked.
- `src/common/hooks/data/__tests__/useDataLayer.test.ts` and `localWrites.test.ts` unchanged and passing. They are
  the guard for pending writes, history tails and boot ordering.

## Done criteria

All must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm run lint` reports 0 errors and 0 warnings
- [ ] `npm run test` passes, including the 10 new cases, with no edits to existing tests
- [ ] `npx prettier --check src/common/hooks/data src/common/contexts` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- Any existing test needs editing to pass. That means behaviour changed, not just identity.
- A row type in `ROW_KEYS` turns out to have no `id: string` (typecheck will say so).
- The fix seems to need `dataFetch.ts` or another out-of-scope file.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- Cost: on an idle refetch the reducer stringifies each fetched row and its previous version, roughly 2 x 1,000 rows.
  That is a few milliseconds, against the full re-render of every mounted tab and the 600 KB snapshot write it saves.
  If profiling ever shows it, compare a small set of fields instead.
- A new row array added to `DataState` should be added to `ROW_KEYS`.
- Reviewer focus: optimistic writes must still show immediately (the reference check keeps them cheap), and a server
  edit made on another device must still appear (content differs, so the new object wins).
- Follow-ups left out: delta reads with an `updated_at` column, moving the snapshot write to idle time or IndexedDB,
  and Activity row memoization. All are listed in the README.
