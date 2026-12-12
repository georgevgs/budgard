# Plan 028: Hooks own their state, and dialog hooks stop wiping what the user typed

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/pages/settings src/common/hooks/dataOps/useTransactionRuleOps.ts src/pages/activity/hooks src/pages/activity/components/SplitExpenseDialog.tsx src/pages/activity/components/RefundExpenseDialog.tsx src/pages/plan/hooks`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none (plan 030 depends on this one, it later edits `useCategoryBudgetDrafts.ts`)
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

Two groups of hooks break the house rules in ways that cost something real. First, the transaction-rules hooks pass a
raw state setter across a hook boundary and track loading with two parallel booleans. Second, three dialog hooks
(`useExpenseSplit`, `useRefundDialog`, `useCategoryBudgetDrafts`) resync their state from props during render, comparing
object identity. The two dialogs only ever mount while open, so their "reopen" branch is dead, and the live half
(reset when `expense` changes identity) throws away what the user typed the moment a background refresh hands the dialog
a new `expense` object. The budgets sheet does the same on any change to the categories or caps list. After this plan
the state owner owns the state, the dialogs initialise once on mount and keep what the user typed.

## Current state

### Part A: transaction rules

Files:

- `src/pages/settings/hooks/useTransactionRules.ts`: fetches the rules and owns their state. Returns
  `{ ownerId, rules, isLoading, hasError, setRules, retry }`.
- `src/common/hooks/dataOps/useTransactionRuleOps.ts`: the delete mutation. Takes `setRules` (line 15).
- `src/pages/settings/components/TransactionRulesSection.tsx`: the only consumer of both.
- `src/pages/settings/components/__tests__/TransactionRulesSection.test.tsx`: five behaviour tests that pin the
  optimistic removal, the rollback with a retry toast, the load retry, and that a late load or a late rollback from a
  previous owner is ignored. These must pass before and after.

Ops hook today (`useTransactionRuleOps.ts:9-35`):

```ts
type TransactionRuleSetter = (
  update:
    TransactionRule[] | ((current: TransactionRule[]) => TransactionRule[]),
) => void;

export const useTransactionRuleOps = (setRules: TransactionRuleSetter) => {
  ...
    runMutation({
      operation: 'deleteTransactionRule',
      shouldSkip: !isInitialized,
      ...
      optimistic: () => removeOptimistic(setRules, ruleId),
      perform: () => transactionRuleService.deleteRule(ruleId, userId),
    });
```

State hook today (`useTransactionRules.ts`): one `useState` object `{ ownerId, rules, isLoading, hasError }`
(lines 8-9, 80-92), a fetch effect keyed on `[userId, revision]` (lines 14-39), a `setRules` callback that takes
`rules` or an updater and uses `let rules: TransactionRule[]` (lines 41-62), and `retry` (lines 64-67). Render-phase
reset when the owner changes (lines 10-12). The section reads `state.isLoading`, `state.hasError`, `state.rules`
(`TransactionRulesSection.tsx:78-81`, in `renderRules`).

How the other dataOps hooks own state: they take no setter, they read the app-wide setters from
`useDataActions()` (for example `useTagOps.ts:15`) and declare the write through `useMutationRunner`
(`src/common/hooks/dataOps/useMutationRunner.ts`). Rules are not in the app-wide data context, they are local to the
settings view, so there is no `useDataActions` setter to read. The closest precedent for local state plus an ops hook
is `useTransactionReviewOps(pending, refreshQueue)` in `common/hooks/dataOps/useTransactionReviewOps.ts:11`: the view
that owns the fetch hands a plain value and an event callback down.

The optimistic shapes in `src/common/hooks/dataOps/helpers.ts` (`removeOptimistic(setItems, id)` and friends) take a
setter by design, it is the documented rollback contract (each undo reverses only its own change inside an updater).
**They stay as they are.** They are fine to call where the setter is local, which after this plan is inside
`useTransactionRules` only.

#### Does "whoever owns the fetch hands `refresh` down" apply?

No, not directly. That rule fits a non-optimistic write: perform, then `commit: refresh`
(`useTransactionReviewOps.markReviewed` does this). Using it here would drop the optimistic removal, the row would
disappear only after the delete and a refetch, and two existing tests
("removes immediately and restores a rule when deletion fails", "keeps a failed deletion rollback out of the next
financial space") pin the optimistic behaviour. Dropping it is a visible behaviour change nobody asked for. So the
rule applies to the retry path (the owner already hands `retry` down to the error state), and the delete keeps its
optimistic shape.

Decision: the state owner (`useTransactionRules`) keeps the setter private and exposes one domain event,
`removeRule(ruleId): () => void`, which hides the row and returns its undo (built with `removeOptimistic` on its own
local updater, behind the owner guard). The ops hook takes that callback, not a setter:
`useTransactionRuleOps(removeRule)`. Rejected alternatives: moving the delete mutation into `useTransactionRules`
(mutations go through `dataOps/`, per CLAUDE.md), and making the delete non-optimistic (see above).

### Part B: dialog hooks that wipe typed input

Verified call sites (the dialogs mount only while open):

- `SplitExpenseDialog` is rendered by `ExpensesCardActions.tsx:208-224` (`renderSplitDialog` returns `null` unless
  `isOpen`) and by `ActivityFeed.tsx:206-228` (`SwipeSplitDialog` returns `null` when `null === expense`, and passes a
  literal `open`). `RefundExpenseDialog` is rendered by `ExpensesCardActions.tsx:226-242` (`renderRefundDialog`, same
  guard). So `open` is always `true` for the whole life of both hooks, and the `open` half of the reset condition and
  the `if (open)` check can never matter. Reopening is a fresh mount, so `useState(() => init)` already gives a clean
  start.

`useExpenseSplit.ts:28-50`:

```ts
export const useExpenseSplit = (expense: Expense, open: boolean, onDone: () => void) => {
  const { handleExpenseSplit } = useExpenseOps();
  const [parts, setParts] = useState<SplitPart[]>(() => buildInitialParts(expense));
  ...
  const [prevInputs, setPrevInputs] = useState({ open, expense });
  const inputsChanged = prevInputs.open !== open || prevInputs.expense !== expense;
  if (inputsChanged) {
    setPrevInputs({ open, expense });
    if (open) {
      setParts(buildInitialParts(expense));
    }
  }
```

`useRefundDialog.ts:37-50` has the same block and resets `amount` and `date`. Line 38 also does
`useState<Date>(new Date())`, which builds a `Date` on every render.

The live part, exactly: with the dialog open and the user typing, `expense` changes identity. In `ExpensesCardActions`
the dialog's `expense` prop is the live row from the data context. Since plan 019 the data reducer reuses the old row
object when a refetch returns an identical row (`ROW_KEYS`, `reuseUnchangedRows` in
`common/contexts/dataContextHelpers.ts:67`), so an identical refetch no longer triggers it. It still triggers whenever
that row's data actually changes under the dialog (an optimistic row replaced by its server copy, an edit from another
device landing on a refetch, a receipt added) or any caller rebuilds the object. Then `inputsChanged` is true and the
hook runs `setParts(buildInitialParts(expense))` (or resets amount and date), silently discarding the split or refund
amount the user typed. Nothing identifies that the user lost anything. The test below reproduces it with a new but
equal `expense` object, which is the cleanest way to show the hook depends on identity.

`useCategoryBudgetDrafts.ts:43-70` has the same pattern with a wider trigger:

```ts
  const [prevInputs, setPrevInputs] = useState<Inputs | null>(null);
  const inputsChanged =
    prevInputs === null ||
    prevInputs.isOpen !== isOpen ||
    prevInputs.expenseCategories !== expenseCategories ||
    prevInputs.categoryBudgets !== categoryBudgets;
  if (inputsChanged) {
    setPrevInputs({ isOpen, expenseCategories, categoryBudgets });
    if (isOpen) {
      setDrafts(buildInitialDrafts(expenseCategories, categoryBudgets, defaultCurrency));
      setError(null);
    }
  }
```

Unlike the two dialogs, this one is **always mounted** and toggled by `isOpen`
(`BudgetProgress.tsx:246`: `<CategoryBudgetsManager isOpen={isManagerOpen} ... />`), so the closed-to-open transition is
real and must keep resetting the drafts. What is wrong is the other two comparisons: while the sheet is open, any new
`expenseCategories` or `categoryBudgets` array (a real change from another device, a category rename) re-seeds all
drafts and also clears the error, wiping everything typed. Plan 027 owns `CategoryBudgetsManager.tsx` and
`BudgetProgress.tsx`, so this plan does not change how the manager is mounted. It narrows the hook: seed lazily on mount
(so mounting already open still seeds), reset only on the closed-to-open transition, never on data identity.

Consequence to handle: today a category that has no draft entry cannot exist while open (every open re-seeds all
categories). After the fix, a category created or capped on another device while the sheet is open has no draft entry,
and `computeDiff` treats a missing draft as `''` with `existing` set, which would **delete that cap on Save**. So
`computeDiff` must skip a category whose draft is `undefined`. This is the only change outside the seeding block.

**Plan 030 edits the amount ceiling at `useCategoryBudgetDrafts.ts:218` (`amount > 10000000`). Do not touch that
line**, and keep your edits to `computeDiff` to the single `raw` line and a skip above it.

Tests that exist: `src/pages/plan/hooks/__tests__/useCategoryBudgetDrafts.test.ts` (has "seeds drafts from the saved
caps", "seeds even when it mounts already open", "seeds nothing while closed", must keep passing),
`src/pages/activity/hooks/__tests__/useExpenseSplit.test.ts` (pure function tests only, no hook render, no refund hook
test exists).

## House rules for this change

- Hooks return values, never take a `setX`. A callback that signals a domain event (`removeRule`) is fine, a raw state
  setter is not. Whoever owns the state owns its updater.
- One status enum instead of parallel booleans. Use a lowercase string union like
  `common/components/onDemandData/hooks/useOnDemandData.ts:8` (`'loading' | 'ready' | 'error'`), derive anything else.
- No `let`, no ternaries, no `?.`, no `&&` in JSX. Yoda on non-boolean values (`'function' === typeof update`,
  `undefined === draft`). Explicit null checks, positive checks, `if/else` instead of early returns, blank line before
  `return`.
- Derive during render and initialise with lazy `useState(() => init)`. No effect (and no render-phase compare of
  object identity) that resyncs state from props. The only render-phase adjustment kept is the `isOpen` transition of an
  always-mounted sheet, the same shape as `useQuickAddDraft.ts` (`wasOpen`).
- Only the params used now: once the `open` reset is gone, `open` is an unused parameter and must be deleted from both
  dialog hooks and their two call sites.
- Comments: only a non-obvious constraint, short plain sentences, no dashes. Delete the comments that described the
  removed resync blocks.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Narrow tests | `bun run test -- src/pages/settings src/pages/activity src/pages/plan/hooks src/common/hooks/dataOps` | all pass |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| All tests | `bun run test` | all pass (baseline 1,743/1,743, plus the new cases) |
| Format | `bunx prettier --write <changed files>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify or create):

- `src/pages/settings/hooks/useTransactionRules.ts`
- `src/common/hooks/dataOps/useTransactionRuleOps.ts`
- `src/pages/settings/components/TransactionRulesSection.tsx`
- `src/pages/settings/hooks/__tests__/useTransactionRules.test.ts` (create)
- `src/pages/activity/hooks/useExpenseSplit.ts`
- `src/pages/activity/hooks/useRefundDialog.ts`
- `src/pages/activity/components/SplitExpenseDialog.tsx` (the `useExpenseSplit(...)` call only)
- `src/pages/activity/components/RefundExpenseDialog.tsx` (the `useRefundDialog({...})` call only)
- `src/pages/activity/hooks/__tests__/useExpenseSplit.test.ts` (add a hook describe block)
- `src/pages/activity/hooks/__tests__/useRefundDialog.test.ts` (create)
- `src/pages/plan/hooks/useCategoryBudgetDrafts.ts`
- `src/pages/plan/hooks/__tests__/useCategoryBudgetDrafts.test.ts`

**Out of scope** (do not touch, even though they look related):

- `src/common/hooks/dataOps/helpers.ts` and `useMutationRunner.ts`: the setter-taking optimistic shapes are the
  documented rollback contract.
- `src/pages/activity/components/ExpensesCardActions.tsx` (plans 009 and 027 own it) and `ActivityFeed.tsx`.
- `src/pages/plan/components/CategoryBudgetsManager.tsx` and `BudgetProgress.tsx` (plan 027): do not change how the
  manager is mounted.
- `useCategoryBudgetDrafts.ts` line `amount > 10000000` in `computeDiff` (plan 030), and the `let` in `computeTotals`
  and `buildInitialDrafts` (old code, leave it).
- `useTransactionReviewOps.ts`, `transactionRuleService.ts`, anything in `DataContext`.

## Steps

### Step 1: Baseline

Run `bun run test -- src/pages/settings src/pages/activity src/pages/plan/hooks`. All pass. This is the behaviour net
for Part A, in particular `TransactionRulesSection.test.tsx`.

### Step 2 (Part A): `useTransactionRules` owns state and exposes `removeRule`

Rewrite `src/pages/settings/hooks/useTransactionRules.ts`:

- State type: `{ ownerId: string; status: 'loading' | 'ready' | 'error'; rules: TransactionRule[] }`. Delete
  `isLoading` and `hasError`. `initialState(ownerId)` returns `status: 'loading'`.
- The fetch effect sets `status: 'ready'` with the rules, and `status: 'error'` with `rules: []` on failure. Keep the
  abort handling, the `[userId, revision]` keys, the render-phase owner reset and `retry` exactly as they are.
- Replace the public `setRules` with a private updater and a public `removeRule`:

```ts
type RulesUpdate =
  TransactionRule[] | ((current: TransactionRule[]) => TransactionRule[]);

  const updateRules = (update: RulesUpdate) => {
    setState((current) => {
      if (current.ownerId === userId) {
        return { ...current, rules: resolveRules(update, current.rules) };
      } else {
        return current;
      }
    });
  };

  const removeRule = (ruleId: string): (() => void) =>
    removeOptimistic(updateRules, ruleId);

  return { ...state, removeRule, retry };
```

with `resolveRules` as a module-level helper below the hook (`if ('function' === typeof update) { return update(rules); } else { return update; }`),
no `let`. `removeOptimistic` comes from `@/common/hooks/dataOps/helpers`. The owner guard is what keeps a late rollback
from a previous owner out of the next one, do not drop it. Because the guard compares against the `userId` captured in
the render that built the callback, a rollback created for `owner-1` no-ops after the state switched to `owner-2`.
`useCallback` is not needed here.

Update `useTransactionRuleOps.ts`: delete `TransactionRuleSetter`, change the signature to
`useTransactionRuleOps = (removeRule: (ruleId: string) => () => void)` and the optimistic line to
`optimistic: () => removeRule(ruleId)`. Remove the now unused `removeOptimistic` import.

Update `TransactionRulesSection.tsx`: `useTransactionRuleOps(rules.removeRule)`, and in `renderRules` replace
`state.isLoading` with `'loading' === state.status` and `state.hasError` with `'error' === state.status`. Touch nothing
else in that file (its old `let selected` and optional chaining are not yours).

Create `src/pages/settings/hooks/__tests__/useTransactionRules.test.ts` (mock `@/common/api/transactionRuleService` and
`@/common/contexts/AuthContext` like `TransactionRulesSection.test.tsx` does). Cases: status goes `loading` then `ready`
with the rules; status is `error` (and `rules` empty) when the fetch rejects; `retry()` goes back to `loading` and
refetches; `removeRule('rule-1')` removes the row and the returned undo restores it at its old index; an undo created
for `owner-1` is ignored after the owner switches to `owner-2`.

**Verify**: `bun run test -- src/pages/settings` → all pass, including the five unchanged
`TransactionRulesSection` tests. `grep -rn "isLoading\|hasError\|setRules" src/pages/settings src/common/hooks/dataOps/useTransactionRuleOps.ts` → nothing from these files.

### Step 3 (Part B): write the failing tests first

**Split.** In `useExpenseSplit.test.ts` add a `describe('useExpenseSplit hook')` block. The file's pure tests keep
working. Add `vi.mock('@/common/hooks/dataOps/useExpenseOps', () => ({ useExpenseOps: () => ({ handleExpenseSplit: vi.fn() }) }))`.
Use `renderHook` with `initialProps: { expense: expense(30) }` and the current signature
`useExpenseSplit(props.expense, true, vi.fn())`. Cases:

1. Typing survives a new but equal `expense` object: `act(() => result.current.updatePart(0, { amount: '10,00' }))`,
   then `rerender({ expense: { ...expense(30) } })`, expect `result.current.parts[0].amount` to be `'10,00'`.
   **This must fail now** (the parts are reset to `''`). Run it and confirm the failure message shows `''` where
   `'10,00'` was expected.
2. A fresh mount starts with two empty parts, the first carrying the expense's category (`buildInitialParts`).
3. `addPart` and `removePart` still work after a rerender with an equal object.

**Refund.** Create `useRefundDialog.test.ts`. Mock `react-i18next` (`useTranslation: () => ({ t: (key: string) => key })`),
`@/common/contexts/DataContext` (`useExpensesData: () => data.expenses` with a hoisted mutable `data`),
`@/common/hooks/dataOps/useExpenseOps` (`useExpenseOps: () => ({ handleExpenseSubmit: submit })`). Use the current
signature `useRefundDialog({ expense: props.expense, open: true, onOpenChange: vi.fn() })`. Cases:

1. Typing survives a new but equal `expense` object: `act(() => result.current.setAmount('5,00'))`, `rerender` with
   `{ ...expense }`, expect `result.current.amount` to be `'5,00'`. **Must fail now** (it resets to the refundable
   amount).
2. A fresh mount defaults the amount to what is still refundable (a prior partial refund row in `data.expenses`
   lowers it) and the date to today.
3. A refund landing in `data.expenses` while the dialog is open updates `refundable` and `canConfirm` but leaves the
   typed amount alone.
4. `confirm()` submits a negative amount with `refunded_expense_id` and calls `onOpenChange(false)`.

**Budgets.** In `useCategoryBudgetDrafts.test.ts` add, using `renderHook` directly so `rerender` is available
(`render()` only returns `result`):

1. A typed draft survives new `categoryBudgets` and `expenseCategories` arrays with equal content while open:
   type `updateDraft('c1', '200')`, set `data.categoryBudgets = [...data.categoryBudgets]` and
   `data.expenseCategories = [...data.expenseCategories]`, `rerender()`, expect `drafts.c1` to contain `200`.
   **Must fail now.**
2. The closed-to-open transition still re-seeds: render with `isOpen` false, `rerender` with true, drafts seeded from
   the saved caps; close, edit nothing, reopen, drafts equal the saved caps again (typed text from a previous opening
   is gone).
3. A cap that appears for a category mid-edit is not deleted on Save: render open with no caps, add a category
   `c3` and a cap `budget('c3', 90)` to `data` and `rerender()`, then `await handleSave()` with `c1` edited to `100`.
   Expect `ops.handleCategoryBudgetDelete` not called with `'c3'`. **Must fail after Step 4's seeding change if
   `computeDiff` is not fixed**, so run it once after the seeding change and before the `computeDiff` fix to see it fail.

**Verify**: `bun run test -- src/pages/activity/hooks src/pages/plan/hooks/__tests__/useCategoryBudgetDrafts.test.ts`
→ the three "survives" cases fail, everything else passes.

### Step 4 (Part B): fix the hooks

`useExpenseSplit.ts`: delete the `prevInputs` state, `inputsChanged` and the whole `if (inputsChanged) { ... }` block
(lines 39-50 including its comment). Remove the `open` parameter, the signature becomes
`useExpenseSplit(expense: Expense, onDone: () => void)`. `useState(() => buildInitialParts(expense))` already exists.

`useRefundDialog.ts`: delete lines 41-50 the same way, remove `open` from `UseRefundDialogArgs` and the destructuring,
change `useState<Date>(new Date())` to `useState<Date>(() => new Date())`.

Update the two call sites: `SplitExpenseDialog.tsx:49` becomes `useExpenseSplit(expense, () => onOpenChange(false))`,
`RefundExpenseDialog.tsx:38` becomes `useRefundDialog({ expense, onOpenChange })`. The dialogs keep their own `open`
prop for `<Dialog open={open}>`. Update the new tests to the new signatures (drop the `true` / `open: true`).

`useCategoryBudgetDrafts.ts`: replace the `Inputs` type and the `prevInputs` block (lines 43-70) with

```ts
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    seedDrafts(isOpen, expenseCategories, categoryBudgets, defaultCurrency),
  );
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setDrafts(buildInitialDrafts(expenseCategories, categoryBudgets, defaultCurrency));
      setError(null);
    }
  }
```

(and delete the earlier `const [drafts, setDrafts] = useState<Record<string, string>>({});` line), with `seedDrafts`
a module-level helper returning `buildInitialDrafts(...)` when `isOpen` is true and `{}` otherwise, written with
`if / else`. Keep a one-sentence comment on why a hook that mounts already open must still seed (an empty draft against
an existing cap reads as cleared and deletes it). Remove the now unused `useMemo`-unrelated imports only if they become
unused (`Category` and `CategoryBudget` types are still used by the helpers).

Then, in `computeDiff`, directly under `for (const cat of categories) {` skip categories with no draft entry:
the existing `const raw = drafts[cat.id] ?? '';` line becomes a read of `drafts[cat.id]` guarded by
`if (undefined !== drafts[cat.id]) { ...existing body... }`. Keep the body, including the ceiling line, byte for byte.
Adding the guard indents the body, which is a formatting-only change, run prettier. If that makes the ceiling line move
or reflow, that is acceptable, but do not edit its text.

**Break-checks**: for each of the three "survives" tests, temporarily restore the old identity comparison (or the old
block) and watch the test fail, then restore. For the `c3` test, temporarily revert the `undefined` guard and watch it
fail.

**Verify**: `bun run test -- src/pages/activity src/pages/plan src/pages/settings` → all pass.

### Step 5: Full gates

Format only changed files: `bunx prettier --write` on every in-scope file you touched or created.

**Verify** (each must pass): `bun run typecheck` → exit 0. `bun run lint` → exit 0, 0 warnings.
`bun run test` → all pass. `bun run format:check` → exit 0. `npm run knip` and `npm run knip:production` → no findings.
`~/.agents/house-style/bin/house-lint` → no findings on new lines.
`git diff -U0 src/pages/plan/hooks/useCategoryBudgetDrafts.ts | grep "10000000"` → the ceiling text is unchanged
(it may appear only as re-indented context, never as a changed expression).

## Test plan

- New: `useTransactionRules.test.ts` (5 cases), split hook (3), refund hook (4), budgets (3). The three "survives"
  cases are regression tests written failing first.
- Existing safety net: `TransactionRulesSection.test.tsx` (5), `useCategoryBudgetDrafts.test.ts` (existing cases),
  `useExpenseSplit.test.ts` pure tests.
- Every new test is break-checked as stated in the steps.
- Manual (optional, owner): open a split on a transaction, type two amounts, add a receipt to that transaction from
  another device or tab, confirm the split is kept. Open the category budgets sheet, type a cap, change another cap
  elsewhere, confirm the typed cap stays.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, `bun run lint` exits 0 with 0 warnings
- [ ] `bun run test` passes, the new cases exist and the "survives" cases were seen failing before the fix
- [ ] `grep -rn "prevInputs" src/pages/activity/hooks src/pages/plan/hooks` prints nothing
- [ ] `grep -rn "setRules\|isLoading\|hasError" src/pages/settings/hooks/useTransactionRules.ts src/common/hooks/dataOps/useTransactionRuleOps.ts` prints nothing
- [ ] `grep -nw "open" src/pages/activity/hooks/useExpenseSplit.ts src/pages/activity/hooks/useRefundDialog.ts` prints nothing
- [ ] `bun run format:check`, `npm run knip`, `npm run knip:production` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths plus the owner's pre-existing edits, nothing committed
      (`git log -1 --format=%h` is still `9e2e4aa`)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- A call site shows `SplitExpenseDialog` or `RefundExpenseDialog` mounted while closed (an `open={false}` render, or a
  parent that no longer guards on `isOpen`). Then the dead-branch claim is false: keep the `open` reset for that hook
  and report.
- One of the five `TransactionRulesSection` tests fails after Step 2 and the cause is not a typo (it means the
  optimistic removal or owner guard changed).
- Making the budgets fix work seems to need `CategoryBudgetsManager.tsx`, `BudgetProgress.tsx` or the ceiling line.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- Plan 030 later edits the amount ceiling in `computeDiff`. The `undefined` guard added here wraps that loop body, so
  030's executor should expect the line to sit one indent deeper.
- The two dialogs now rely on mounting once per open, which both call sites already guarantee. If a future change keeps
  either one always mounted, it needs a `key` on the dialog (or the `wasOpen` transition used by the budgets sheet).
- Once plan 027 reshapes `CategoryBudgetsManager`, mounting it only while open would let `useCategoryBudgetDrafts`
  drop its `wasOpen` transition as well, leaving pure lazy initial state. That is the follow-up, not part of this plan.
- Reviewer attention: `useTransactionRules.removeRule` must keep the owner guard, and `computeDiff` must never again read
  a missing draft as "cleared".
- Left alone on purpose: the `let` and `?.` in untouched old lines of these files, and a rules-wide switch to the
  `refresh`-down pattern, which would make the delete non-optimistic.
