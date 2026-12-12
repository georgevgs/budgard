# Plan 029: Every DataState field is placed once, and a new field cannot slip past the snapshot

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/common/hooks/data src/constants/dataCache.ts src/common/contexts/DataContext.types.ts src/constants/__tests__/dataCache.test.ts`
> This plan runs AFTER plans 007 and 020, so expect changes in `dataReducer.ts`, `DataContext.types.ts` and
> `useDataSlices.ts` (007 replaces `isHistoryLoaded` and `hasHistoryLoadError` with one `historyStatus`, 020 may touch
> comments). The key lists below are a snapshot of `9e2e4aa`, DO NOT copy them. Re-derive every list from the live
> `DataState` type in `src/common/hooks/data/dataReducer.ts`. Stop only if the structure described in "Current state"
> is gone (no `ROW_KEYS`, no `pickSnapshotFields`, no `toSnapshot`), not because a field name differs.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: advisor-plans/007-make-history-readiness-explicit.md and plan 020 (remove what the feature cut left
  behind), both change these files. Run this plan after them.
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

`DataState` is the one declared shape of the data layer, yet which of its fields are rows, which are persisted values
and which only describe the fetch is spelled out again by hand in several places, and the compiler checks only some of
them. The unchecked ones fail silently: a new field missing from `pickSnapshotFields` is saved in the snapshot but never
hydrated, a new fetch-status flag missing from the five hand-written exclusions in `toSnapshot` leaks into
localStorage (the spread compiles), and a row array missing from `ROW_KEYS` just loses its re-render protection. The
comment at `dataReducer.ts:236-240` claims the duplication was already removed, which is not true. Plan 007 is about to
change exactly these fields, so it is the first real test. **Judgement: the payoff is small.** Fields are added or
removed a few times a year, the reducer, `EMPTY_DATA` and `createSetters` are already compile-checked, and the other
lists (`DataConfig`, `DataActions`, `useDataSlices`) are deliberate projections, not copies. That is why this is P3, S
and not a larger "generate everything from one table" refactor, whose type machinery would be bigger than the lists it
removes. This plan does the narrow version: one placement record, so the three unchecked lists become checked or
derived, plus two tests that pin the persisted format.

## Current state

All lines at `9e2e4aa`.

### Every place the field list is written out

| # | Where | What it lists | Checked by the compiler? |
| --- | --- | --- | --- |
| 1 | `src/common/hooks/data/dataReducer.ts:23-48` `DataState` | the source of truth, 19 fields | the source |
| 2 | `dataReducer.ts:53-73` `EMPTY_DATA` | every field, annotated `: DataState` | yes, a missing field is an error |
| 3 | `dataReducer.ts:83-97` `SetAction`, `DataSetters` | mapped over `keyof DataState` | derived, yes |
| 4 | `dataReducer.ts:154-163` `ROW_KEYS` | the 8 row arrays, typed `ReadonlyArray<keyof DataState>` | NO, any subset compiles |
| 5 | `dataReducer.ts:210-226` `pickSnapshotFields` | the 14 persisted fields, return type `Partial<DataState>` | NO, `Partial` accepts a missing field |
| 6 | `dataReducer.ts:241-256` `toSnapshot` | the 5 NON-persisted fields, destructured away plus five `void x;` lines | NO, a new field is spread into the snapshot silently |
| 7 | `dataReducer.ts:265-301` `createSetters` | 19 setters | yes, typed `DataSetters` |
| 8 | `src/constants/dataCache.ts:14-35` `DataSnapshot` | the persisted wire format, hand written | partly (see below) |
| 9 | `dataCache.ts:165-174` `ARRAY_FIELDS` | the same 8 row arrays, for validation | NO |
| 10 | `dataCache.ts:191-195`, `197-243` `NULLABLE_NUMBER_FIELDS`, `isStructurallyValid` | 3 nullable numbers and the special cases | NO |
| 11 | `src/common/contexts/DataContext.types.ts:29-41` `DataActions` setters | the 13 data setters, hand typed | partly (`useDataLayer.ts:53-62` spreads `DataSetters` into it) |
| 12 | `DataContext.types.ts:46-60` `DataConfig` | 10 scalars | NO, intentionally a projection |
| 13 | `DataContext.types.ts:62-71` `CategoriesSlice`, `RecurringSlice` | derived slices | intentional |
| 14 | `src/common/hooks/data/useDataSlices.ts:10-24`, `27-37`, `38-49` | the 10 config scalars three times (destructure, object, memo deps) | NO, intentional |
| 15 | `src/common/hooks/data/useDataLayer.ts:64-72` | passes `expenses, incomes, tags, templates, categoryBudgets` through | NO, intentional |
| 16 | `src/common/contexts/DataProvider.tsx:19-29`, `DataContext.tsx:21-33` | one context per slice | intentional |

So the audit's "about 9" undercounts the mentions (16 here), but only rows 4, 5, 6 and 9 are lists that silently rot,
and row 8 is a wire format that is meant to be explicit. Rows 11 to 16 split the state into contexts on purpose
(`DataProvider.tsx:15-17` explains why) and are out of scope.

The precedent is `ROW_KEYS` itself (row 4). Plan 019 added it so refetches keep unchanged rows:

```ts
// src/common/hooks/data/dataReducer.ts:154-170
const ROW_KEYS: ReadonlyArray<keyof DataState> = [
  'categories', 'expenses', 'incomes', 'recurringExpenses',
  'recurringIncomes', 'tags', 'templates', 'categoryBudgets',
];

const keepUnchangedRows = (key: keyof DataState, previous: unknown, next: unknown): unknown => {
  if (ROW_KEYS.includes(key)) {
    return reuseUnchangedRows(previous as Array<{ id: string }>, next as Array<{ id: string }>);
  } else {
    return next;
  }
};
```

### The snapshot code and the false comment

```ts
// dataReducer.ts:210-226 (shape)
const pickSnapshotFields = (snapshot: DataSnapshot): Partial<DataState> => ({
  categories: snapshot.categories, /* ...12 more... */
  loadedOptionalDomains: snapshot.loadedOptionalDomains ?? legacyOptionalDomains(snapshot),
});

// dataReducer.ts:236-256
// The locally cached snapshot is every data field plus a flag describing how
// far the fetch had got ... Deriving it here rather than listing the
// fields at the call site removes the last place the field list was written
// out by hand.
export const toSnapshot = (state: DataState): DataSnapshot => {
  const { isInitialized, isSecondaryLoaded, isHistoryLoaded, hasHistoryLoadError, hasBootLoadError, ...data } = state;
  void isInitialized; void isHistoryLoaded; void hasHistoryLoadError; void hasBootLoadError;

  return { ...data, secondaryLoaded: isSecondaryLoaded };
};
```

`hydrate` (`dataReducer.ts:117-124`) merges `pickSnapshotFields(...)` and sets `isInitialized: true` and
`isSecondaryLoaded: snapshot.secondaryLoaded` itself. Hydrate and `toSnapshot` are the only users of the two functions;
`useDataSnapshot.ts:14` calls `toSnapshot`, `useDataLayer.test.ts` calls `toSnapshot(EMPTY_DATA)`.

### The snapshot format rules (do not break)

`src/constants/dataCache.ts:46-52`: `CACHE_SCHEMA = 1` changes only when `DataSnapshot` stops being backwards
compatible, ordinary releases keep the last good snapshot so an update does not cause a cold boot. `isStructurallyValid`
(`dataCache.ts:197`) is the final guard. The persisted keys today are the 14 data fields plus `secondaryLoaded` (one of the 14,
`loadedOptionalDomains`, is optional on read for old snapshots). This plan must not add, remove or rename a persisted key,
so it does NOT bump `CACHE_SCHEMA`. If the live `DataState` differs because of 007 or 020, the persisted key set must
still be the same as the one `toSnapshot` produced before you start (Step 1 records it).

### Existing tests

- `src/common/hooks/data/__tests__/dataReducer.test.ts`: set/identity reuse, `reset` ("clears every field the state
  declares", iterates `Object.keys(EMPTY_DATA)`, lines 181-190), `applyPrimary`, hydrate cases. Precedent for a
  key-iterating guard test.
- `src/common/hooks/data/__tests__/useDataLayer.test.ts`: builds snapshots with `toSnapshot(EMPTY_DATA)` (lines 597,
  612, 689).
- `src/constants/__tests__/dataCache.test.ts`: save/load round trip, expiry, user scoping, structural validation.
- `src/common/hooks/dataOps/__tests__/rollbackRealReducer.test.tsx`: uses the real reducer and `createSetters`.

### Constructs in use (checked)

`satisfies Record<…>` is used in `src/constants/proGates.ts:38` and `{ [K in keyof DataState]: … }[keyof DataState]` in
`dataReducer.ts:83-89`. `Object.keys(x) as Array<keyof DataState>` is already used at `dataReducer.ts:184`. Do NOT use
`Object.fromEntries` or `flatMap` in production code (only `src/config/sentryScrub.ts` uses `fromEntries`), build with
`reduce` or explicit literals.

## House rules for this change

- No ternaries, no `?.`, no `let`, no abbreviations (`key`, not `k`). Yoda on non-boolean comparisons
  (`'status' !== group`). Positive checks, `if/else` for real branches, blank line before `return` after other statements.
- Explicit and complete beats clever: the file's own comment on `createSetters` says it is written out so a setter has a
  definition to jump to. Keep explicit literals where the compiler can check completeness, do not replace them with loops.
- Do not introduce constructs the codebase does not use. A conditional type in a type alias is fine (type level), a
  runtime helper that needs `as unknown as` is not.
- Comments only for a quirk or a domain rule, short plain sentences, no dashes. Fix the false comment at 236-240 by
  rewriting it truthfully or deleting it, do not add history.
- Tests assert behaviour or pin a regression. Break the covered line and watch the test fail before keeping it.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` (it is `tsc -b`, never `tsc --noEmit`) | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/common/hooks/data src/constants/__tests__/dataCache.test.ts src/common/hooks/dataOps/__tests__/rollbackRealReducer.test.tsx` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743 plus whatever 007 and 020 changed) |
| Format | `bun run format:check` | exit 0 (format only files you changed: `bunx prettier --write <files>`) |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |
| Build | `bun run build` | exit 0, `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html`, `netlify.toml` |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify):
- `src/common/hooks/data/dataReducer.ts`
- `src/common/hooks/data/__tests__/dataReducer.test.ts` (add cases)

**Out of scope** (do not touch, even though they look related):
- `src/constants/dataCache.ts`: `DataSnapshot` is the explicit wire format, `ARRAY_FIELDS` and the validation guard
  stay hand written. A `constants/` file should not import from `hooks/`, and tying the persisted format to `DataState`
  would let a state rename silently change what is stored. The golden test in Step 4 is the guard instead.
- `DataContext.types.ts`, `useDataSlices.ts`, `useDataLayer.ts`, `DataProvider.tsx`, `DataContext.tsx`: deliberate
  projections of the state into contexts, see the table.
- `CACHE_SCHEMA` / `CACHE_VERSION`: no persisted key changes in this plan.
- Everything plans 007 and 020 own.

## Steps

### Step 1: Record today's persisted key set before changing anything

Run the drift check. Read the live `DataState`, `ROW_KEYS`, `pickSnapshotFields` and `toSnapshot`. Write down (in your
notes, not in a file) three lists from the live code: the row arrays, the persisted non-row fields, and the status
fields (the ones `toSnapshot` destructures away, today `isInitialized`, `isSecondaryLoaded`, `isHistoryLoaded`,
`hasHistoryLoadError`, `hasBootLoadError`, after 007 `historyStatus` instead of the two history flags). Then add the
golden test of Step 4 first against the unchanged `toSnapshot` and see it pass. That fixes "what is persisted today"
independent of the refactor.

**Verify**: `bun run test -- src/common/hooks/data/__tests__/dataReducer.test.ts` → all pass including the two new cases.

### Step 2: Declare each field's group once

In `dataReducer.ts`, below `EMPTY_DATA`, add a placement record. Fill it from the live `DataState`, one entry per
field. Group meanings: `rows` is an array of `{ id }` rows, persisted and reused by `keepUnchangedRows`; `values` is a
persisted scalar or small object; `status` is session or fetch state that is never persisted.

```ts
type FieldGroup = 'rows' | 'values' | 'status';

const FIELD_GROUPS = {
  categories: 'rows',
  expenses: 'rows',
  incomes: 'rows',
  recurringExpenses: 'rows',
  recurringIncomes: 'rows',
  tags: 'rows',
  templates: 'rows',
  categoryBudgets: 'rows',
  monthlyBudget: 'values',
  defaultCurrency: 'values',
  defaultSavingsPct: 'values',
  dailyReminderHour: 'values',
  notificationPreferences: 'values',
  loadedOptionalDomains: 'values',
  isInitialized: 'status',
  isSecondaryLoaded: 'status',
  isHistoryLoaded: 'status',
  hasHistoryLoadError: 'status',
  hasBootLoadError: 'status',
} satisfies Record<keyof DataState, FieldGroup>;
```

(The entries above are the `9e2e4aa` fields, replace them with the live ones.) `satisfies` is what makes a new
`DataState` field fail typecheck until it is placed, and a removed field fail as an unknown key.

Add the derived types and keys next to it:

```ts
type KeysInGroup<Group extends FieldGroup> = {
  [Key in keyof DataState]: (typeof FIELD_GROUPS)[Key] extends Group ? Key : never;
}[keyof DataState];

type PersistedKey = KeysInGroup<'rows' | 'values'>;

const ROW_KEYS = keysInGroups(['rows']);
```

and below the other helpers:

```ts
const keysInGroups = (groups: ReadonlyArray<FieldGroup>): Array<keyof DataState> => {
  return (Object.keys(FIELD_GROUPS) as Array<keyof DataState>).filter((key) =>
    groups.includes(FIELD_GROUPS[key]),
  );
};
```

Delete the hand-written `ROW_KEYS` array (lines 154-163). `keepUnchangedRows` keeps its body. Check the module
evaluation order: `FIELD_GROUPS` and `keysInGroups` are `const` arrow functions, `ROW_KEYS` calls `keysInGroups` at
module load, so `keysInGroups` must be declared above the `ROW_KEYS` line, or compute `ROW_KEYS` lazily inside
`keepUnchangedRows`. Pick whichever keeps the file reading top to bottom, then run the tests.

**Verify**: `bun run typecheck` → exit 0. `bun run test -- src/common/hooks/data` → all pass (row identity reuse
behaves as before).

### Step 3: Make `pickSnapshotFields` and `toSnapshot` complete by construction

`pickSnapshotFields`: change its return type from `Partial<DataState>` to `Pick<DataState, PersistedKey>`. The body stays
an explicit literal (do not turn it into a loop). A persisted field missing from the literal is now a compile error.
Keep the `loadedOptionalDomains` legacy fallback exactly as is.

`toSnapshot`: replace the destructure and the `void` lines with an explicit literal typed the same way, so it is
complete and cast-free, then spread it:

```ts
export const toSnapshot = (state: DataState): DataSnapshot => {
  return { ...pickPersistedFields(state), secondaryLoaded: state.isSecondaryLoaded };
};

const pickPersistedFields = (state: DataState): Pick<DataState, PersistedKey> => ({
  categories: state.categories,
  /* every persisted field, same order as DataState */
});
```

Rewrite the comment above `toSnapshot` so it is true: say the persisted fields are the ones `FIELD_GROUPS` marks `rows`
or `values`, and the status fields describe the fetch and are not stored. Drop the sentence about "the last place the
field list was written out by hand". Do not change what `hydrate` does with `isInitialized` and `isSecondaryLoaded`.

Prove the compile checks work, with a temporary edit that you revert by editing it back (never `git stash`):
1. Add `probe: boolean;` to `DataState`. `bun run typecheck` must fail, naming `FIELD_GROUPS`, and `EMPTY_DATA` and
   `createSetters`. Add `probe: 'values'` to `FIELD_GROUPS` and `probe: false` to `EMPTY_DATA` and its setter: typecheck
   must now fail in `pickSnapshotFields` and `pickPersistedFields` (missing `probe`). Remove every `probe` edit.
2. Typecheck is green again.

**Verify**: `bun run typecheck` → exit 0 after reverting. `bun run test -- src/common/hooks/data src/constants/__tests__/dataCache.test.ts src/common/hooks/dataOps/__tests__/rollbackRealReducer.test.tsx` → all pass.

### Step 4: Pin the persisted format (add these in Step 1, keep them here)

In `dataReducer.test.ts`, following the style of the `reset` describe:

- `persists exactly the documented snapshot keys`: `expect(Object.keys(toSnapshot(EMPTY_DATA)).sort()).toEqual([...])` with
  the literal sorted list of the keys you recorded in Step 1 (at `9e2e4aa`: `categories`, `categoryBudgets`,
  `dailyReminderHour`, `defaultCurrency`, `defaultSavingsPct`, `expenses`, `incomes`, `loadedOptionalDomains`,
  `monthlyBudget`, `notificationPreferences`, `recurringExpenses`, `recurringIncomes`, `secondaryLoaded`, `tags`,
  `templates`). Add a short comment that changing this list changes the stored format and needs the `CACHE_SCHEMA`
  rules in `dataCache.ts` read first. A leaked status field or a dropped persisted field fails here.
- `restores every persisted field it saved`: build a `DataState` with a distinct non-default value for every persisted
  field (rows with one item each, `monthlyBudget: 1200`, `defaultCurrency: 'GBP'`, `defaultSavingsPct: 15`,
  `dailyReminderHour: 9`, a non-empty `notificationPreferences`, `loadedOptionalDomains: ['templates']`) and
  `isInitialized: true`, `isSecondaryLoaded: true`. Then
  `dataReducer(EMPTY_DATA, { type: 'hydrate', snapshot: toSnapshot(state) })` must `toEqual(state)`. A field missing
  from either function fails here.

Break-check both: (a) in `pickPersistedFields` temporarily delete one line and watch `persists exactly…` fail (the
type error also appears, run the test file alone with the compiler out of the way via vitest, which does not typecheck),
(b) temporarily set one `pickSnapshotFields` line to a default value and watch `restores every persisted field…` fail.
Edit both back.

**Verify**: `bun run test -- src/common/hooks/data/__tests__/dataReducer.test.ts` → all pass, 2 new cases.

### Step 5: Full gate

Run typecheck, lint, `bun run test`, `bun run format:check`, `npm run knip`, `npm run knip:production`,
`~/.agents/house-style/bin/house-lint`, `bun run build`.

**Verify**: all exit 0, `git status --short` lists only `dataReducer.ts`, `dataReducer.test.ts` and (if you are
updating the index) the README.

## Test plan

- New: `persists exactly the documented snapshot keys` and `restores every persisted field it saved` in
  `dataReducer.test.ts`. Both are break-checked in Step 4.
- Existing coverage kept: `reset clears every field`, `applyPrimary` identity reuse, `useDataLayer.test.ts` hydrate
  cases, `dataCache.test.ts` round trip.
- The compile-time guarantee (a new field fails typecheck) has no runtime test, it is verified by the `probe` edit in
  Step 3.
- Verify: `bun run test` → all pass.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, and the `probe` experiment in Step 3 failed typecheck as described, then was reverted
- [ ] `bun run test` passes, the two new cases exist and were break-checked
- [ ] `bun run lint` 0 warnings, `bun run format:check`, `npm run knip`, `npm run knip:production` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] The persisted key list in the golden test equals the one recorded in Step 1, `dataCache.ts` is unchanged
- [ ] The false comment at the old `dataReducer.ts:236-240` is gone or true
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- `ROW_KEYS`, `pickSnapshotFields` or `toSnapshot` no longer exist in the described form after 007 and 020.
- The persisted key set after your change differs from the one recorded in Step 1. That is a stored-format change and
  needs the `CACHE_SCHEMA` decision, which belongs to the owner.
- Making `pickSnapshotFields` or `toSnapshot` typecheck seems to need a cast or `as unknown as`.
- The fix seems to need `dataCache.ts` or `DataContext.types.ts`.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- After this plan, adding a `DataState` field means: the type, `EMPTY_DATA`, its setter, one `FIELD_GROUPS` entry, and for
  a persisted field one line in each of `pickSnapshotFields` and `pickPersistedFields` plus `DataSnapshot` and the golden
  test list. The compiler names every one of those except `DataSnapshot` and the golden list, which the second new test
  catches (the round trip fails when a saved field is not restored, the golden list fails when a key appears or goes).
- Deliberately left: `DataSnapshot`, `ARRAY_FIELDS` and `NULLABLE_NUMBER_FIELDS` in `dataCache.ts` stay hand written
  because they are the stored contract. `DataConfig`, `DataActions`, `useDataSlices` and the per-slice contexts stay
  hand written because they decide who re-renders. A possible later step is deriving `DataActions`' 13 setters with
  `Pick<DataSetters, …>`, it saves about 13 lines and was not worth widening this plan.
- A reviewer should check that `FIELD_GROUPS` places every status field as `status` (a persisted status flag would be
  a user-visible stale-state bug) and that `hydrate` is untouched.
- This plan is P3 on purpose. If plan 007 lands and its author already updated `toSnapshot` correctly, the remaining
  value is the `satisfies` guard and the two tests, which is still cheap, but nothing here is urgent.
