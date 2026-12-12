# Plan 027: One overlay state for card actions, and components instead of render helpers

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/pages/activity/components/ExpensesCardActions.tsx src/pages/activity/components/IncomeCardActions.tsx src/pages/recurring/components/RecurringExpenseCardActions.tsx src/pages/plan/components/CategoryBudgetsManager.tsx src/pages/plan/components/BudgetProgress.tsx src/pages/settings/SettingsView.tsx src/test/invariants/componentSize.ts src/pages/plan/hooks/useCategoryBudgetDrafts.ts`
> Plan 009 (receipt preview lifetime) edits `ExpensesCardActions.tsx`. If it has landed, the only expected difference
> in that file is the ReceiptViewer mount (`renderReceiptViewer` and its call, `:124-126` and `:261-277` at the planned
> commit). Read `git diff` for that file, keep whatever 009 did to the viewer's props, and treat any other difference
> as a STOP condition. If 009 has not landed, this plan still works, but do not start until it has, the two plans
> edit the same lines. Any other in-scope file that changed: compare the "Current state" excerpts with the live code,
> a mismatch is a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: advisor-plans/009-own-the-receipt-preview-lifetime.md (hard, same file). Plan 028 also touches
  `useCategoryBudgetDrafts.ts`, which `CategoryBudgetsManager.tsx` consumes: independent, but if 028 landed first read
  the hook's real return names before Part B, step B2 uses `sortedCategories`, `drafts`, `totals`, `monthlyBudget`,
  `defaultCurrency`, `isSaving`, `error`, `updateDraft`, `clearDraft`, `handleSave`.
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

Two house-rule violations, one plan, two parts that share no code (they can be reviewed apart).

**Part A.** Each card's three-dot menu and the dialogs it opens are never on screen together, yet
`ExpensesCardActions` holds five booleans for them and copies the sequence "blur the focused element, close the menu,
run the next step on the next tick" nine times across three files (`blurActiveElement` itself is pasted three times).
A sixth action means a sixth boolean and a tenth copy. One state of a string union plus one shared helper removes the
copies and makes an impossible combination unrepresentable.

**Part B.** Three components are written entirely as `renderX` helpers that the real component only calls
(`CategoryBudgetsManager`, `BudgetProgress`, `SettingsView`). The house rules ban `{renderX()}` and ask for
sub-components, and `src/test/invariants/componentSize.ts` carries a comment that approves the helper layout. After
the plan the three files are components, and the comment says what the rules say.

## Current state

### Part A: the card actions

`src/pages/activity/components/ExpensesCardActions.tsx` (277 lines, named export `ExpensesCardActions`, only importer is
`ActivityTransactionRow.tsx:4`, which passes `onSaveAsTemplate` at its only call site `:105-110`, as a required prop
there). State and handlers, `:40-81`:

```tsx
const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
const [isMenuOpen, setIsMenuOpen] = useState(false);
const [isReceiptVisible, setIsReceiptVisible] = useState(false);
const [isSplitVisible, setIsSplitVisible] = useState(false);
const [isRefundVisible, setIsRefundVisible] = useState(false);

const handleDeleteClick = () => {
  blurActiveElement();
  setIsMenuOpen(false);
  setTimeout(() => setIsDeleteDialogOpen(true), 0);
};
// handleSplitClick, handleRefundClick: same shape with setIsSplitVisible / setIsRefundVisible
const handleEditClick = () => {
  blurActiveElement();
  setIsMenuOpen(false);
  setTimeout(() => onEdit(expense), 0);
};
const handleSaveAsTemplate = () => {
  blurActiveElement();
  setIsMenuOpen(false);
  if (onSaveAsTemplate) {
    setTimeout(() => onSaveAsTemplate(expense), 0);
  }
};
```

The receipt item does NOT use the sequence: `renderReceiptMenuItem(expense, t, () => setIsReceiptVisible(true))`
(`:105`), it sets the flag at once and lets Radix close the menu. Keep it that way, see "The sequence" below.

The sequence appears 9 times: 5 in `ExpensesCardActions.tsx` (delete, split, refund, edit, template), 2 in
`src/pages/activity/components/IncomeCardActions.tsx:33-43` (delete, edit), 2 in
`src/pages/recurring/components/RecurringExpenseCardActions.tsx:29-39` (edit, delete). `blurActiveElement` is defined
at `ExpensesCardActions.tsx:132`, `IncomeCardActions.tsx:91` and `RecurringExpenseCardActions.tsx:88`, identical:

```ts
const blurActiveElement = () => {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
};
```

The rest of each file is `renderEditMenuItem`, `renderTemplateMenuItem`, `renderSplitMenuItem`,
`renderRefundMenuItem`, `renderReceiptMenuItem`, `renderSplitDialog`, `renderRefundDialog`, `renderReceiptViewer`
(Expenses) and `renderEditMenuItem` (Income), called as `{renderX(...)}` inside the JSX. Recurring has none.

**The sequence, and why its order is kept.** History (`git log -S"blurActiveElement"`): it first appears in `d1e31f4`
("Moved navigation on bottom", 2026-02-14), which also removed the comment `// Small delay to let dropdown close
before opening dialog` from above the `setTimeout`. So the deferral is documented: the menu has to be gone before the
next dialog or form opens. Nothing in history says why the blur is there. The likely cause is Radix returning focus
to the trigger or aria-hiding the page while the focused menu item is still mounted (`src/common/ui/dialog.tsx:152-157`
already works around the same "aria-hidden on focused element's ancestor" warning for dialogs), but that is a guess.
Do not rely on the guess: keep the exact order blur, then close the menu, then `setTimeout(next, 0)`, and keep the
receipt item outside the sequence. Changing either is a behaviour change for the owner to decide, not part of this plan.

A trap the single state creates: Radix calls `onOpenChange(false)` on the menu when an item is selected. With five
booleans that was harmless. With one state, a naive `onOpenChange={(open) => setOverlay(open ? 'menu' : 'none')}`
would run after the receipt item set `'receipt'` and wipe it. The close must only turn `'menu'` into `'none'`, never
touch another overlay. The hook below does that with a functional update and a test pins it.

Existing coverage: none. No unit test imports any of the three components, and no e2e opens the menu items
(`e2e/list-mechanics.spec.ts:100-120` only checks that tapping the trigger opens the menu). Part A therefore starts by
writing characterization tests against the current code.

Sibling precedent for where the shared helper lives: `src/common/hooks/` holds hooks used by more than one feature
(`useSheetDismissal.ts`, `useDialogDirty.ts`), and the Activity cards and the Recurring card are two features. The
other copies of the blur snippet (`src/common/components/layout/SpeedDial.tsx:52-55`,
`src/pages/landing/components/Hero.tsx:36-39`) are not menu handoffs and stay out of scope.

### Part B: whole components written as render helpers

Verified against the code (line numbers are at `9e2e4aa`):

- `src/pages/plan/components/CategoryBudgetsManager.tsx` (353 lines). The component (`:29-51`) only calls the hook and
  `return renderDialog({ ...13 props, t })`. `renderDialog` (`:68-146`) is the real dialog. It calls
  `renderTotalsBar`, `renderCategoryRows`, `renderError`, `renderSaveContent`, which call `renderGlobalRef`,
  `renderOverWarning`, `renderEmptyState`, `renderCategoryRow`, `renderClearButton`. Ten render helpers in total.
- `src/pages/plan/components/BudgetProgress.tsx` (327 lines). `BudgetProgressComponent` (`:37-97`) ends with
  `if (null === monthlyBudget || null === monthlyLeft) { return renderNoBudgetState({...}); } return
  renderBudgetState({...})`. `renderNoBudgetState` (`:110-139`), `renderBudgetState` (`:158-249`, takes 13 props) and
  `renderRemainingLabel` (`:262-273`) are the whole UI. It is wrapped in `memo` (`:100`), keep that.
- `src/pages/settings/SettingsView.tsx` (223 lines, default export, lazy route). `renderContent` (`:108-126`) is an
  if-chain over `renderIndex`, `renderGroupLink`, `renderAccount`, `renderPreferences`, `renderNotifications`,
  `renderData`, and the component calls `{renderContent(section, { auth, config, push, handlers, t })}` (`:50`).
  `renderAccount` also holds `data.auth.session?.user?.email` (`:171`), an optional chain the rules forbid.
- `src/test/invariants/componentSize.ts:4-7`:

```ts
// The style guide caps a component at ~150 lines. That is the component
// function itself, not the file: helpers live below `export default`, so a
// file holding one component and six render helpers is compliant while a
// single 160-line component is not.
```

Existing coverage: `src/pages/plan/components/__tests__/BudgetProgress.test.tsx` has 7 cases that render the real
`BudgetProgress` (no-budget CTA, progress, warning colour, over-budget label, bills-due label, edit button, 100% cap)
and mock `BudgetForm` and `CategoryBudgetsManager`. Nothing tests `CategoryBudgetsManager` or `SettingsView` (the
e2e `screens*.spec.ts` render `/settings/*` and `/plan` but never open the category-budgets dialog, so it has no
screenshot test either).

Conventions to match:

- Render-or-null child: `src/common/components/pro/UpgradeDialog.tsx:140-170` (`TrialTerms`: `isVisible` prop, `if
  (isVisible) { ... return (...) } else { return null; }`).
- A step switch as a component with if / else if: `src/pages/landing/components/OtpForm.tsx`.
- Small helper components live inline below the default or named export with inline `{ prop: Type }` or a local
  `type XProps`, `src/pages/plan/components/BudgetGauge/BudgetGauge.tsx` style. Keep the new components in the same
  file, do not create folders for them, and do not move the three files.
- A component body must be braced (`=> { return ...; }`), `componentReturn.test.ts` fails the build otherwise, and
  each component must stay under 150 lines, `componentSize.test.ts`.
- Tests: `src/test/setup.ts` mocks `react-i18next` so `t('x.y')` returns `x.y`. Touch-menu opening in jsdom:
  `fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerId: 1, pointerType: 'mouse' })` opens a real
  Radix `DropdownMenu` (see `src/common/components/common/__tests__/ScrollSafeDropdownMenuTrigger.test.tsx`).

## House rules for this change

House-lint reads moved lines as new lines, so fix the old habits in everything you move.

- No `{renderX()}`, no `&&` in JSX, no ternaries, no `?.`, no `let`. A render-or-null component takes one `isVisible`
  boolean and uses `if (isVisible) { return (...); } else { return null; }`.
- Yoda on non-boolean comparisons (`'menu' === overlay`, `0 < expense.amount`, `0 === totals.total`), explicit null and
  empty checks (`null !== error && '' !== error`), `false === isOpen` instead of `!isOpen`.
- No abbreviations (`event` not `e`, `category` not `cat`), positive checks, no early return to split branches (the
  `BudgetProgress` null guard becomes if / else with two components).
- Hooks return values and never take a `setX`. The new hook owns its state and returns intent-named callbacks, it
  never receives a setter and never hands one out.
- Data down, events up: props typed data first, callbacks last. Every user string stays behind `t()`, same keys.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/common/hooks/__tests__/useMenuOverlay.test.ts src/pages/activity src/pages/recurring src/pages/plan src/pages/settings` | all pass |
| Invariants | `bun run test -- src/test/invariants/componentSize.test.ts src/test/invariants/componentReturn.test.ts src/test/invariants/commentStyle.test.ts` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743 before your new cases) |
| Build | `bun run build` | exit 0, `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html` or `netlify.toml` |
| Format | `bunx prettier --write <changed files>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |
| e2e | `bun run test:e2e -- e2e/screens-large-text.spec.ts e2e/list-mechanics.spec.ts e2e/screens.spec.ts` | all pass, then look at the settings and plan screenshots under `test-results/` |

## Suggested executor toolkit

`style-check` before reporting done. `new-component` is not needed, no new component folders are created.

## Scope

**In scope** (the only files you may modify or create):
- `src/common/hooks/useMenuOverlay.ts` (create)
- `src/common/hooks/__tests__/useMenuOverlay.test.ts` (create)
- `src/pages/activity/components/ExpensesCardActions.tsx`
- `src/pages/activity/components/IncomeCardActions.tsx`
- `src/pages/recurring/components/RecurringExpenseCardActions.tsx`
- `src/pages/activity/components/__tests__/ExpensesCardActions.test.tsx` (create)
- `src/pages/activity/components/__tests__/IncomeCardActions.test.tsx` (create)
- `src/pages/recurring/components/__tests__/RecurringExpenseCardActions.test.tsx` (create)
- `src/pages/plan/components/CategoryBudgetsManager.tsx`
- `src/pages/plan/components/__tests__/CategoryBudgetsManager.test.tsx` (create)
- `src/pages/plan/components/BudgetProgress.tsx`
- `src/pages/settings/SettingsView.tsx`
- `src/pages/settings/__tests__/SettingsView.test.tsx` (create)
- `src/test/invariants/componentSize.ts` (the comment only)

**Out of scope** (do not touch, even though they look related):
- The other ~100 files that still use `renderX` helpers. This plan fixes the three named. Naming the rest is
  maintenance work, not part of it.
- `ActivityTransactionRow.tsx`: it already passes `onSaveAsTemplate`, nothing there changes.
- The receipt viewer, `useReceiptUrl`, `receiptService` (plan 009).
- `useCategoryBudgetDrafts.ts` (plan 028), `BudgetForm.tsx`, `BudgetCategorySection.tsx`, the settings section
  components (`ProfileSection` and the rest keep their `t` props).
- Untouched old code in the three Part B files: `buildCategoryRows`, `computePercent`, `compareRowUrgency`,
  `pickProgressColor`, `pickAllocatedClass`, `resolveSection`, `resolveHeader`, the `let section` block in
  `SettingsView`. House rules apply to lines you write or move, not to the lines around them.
- `SpeedDial.tsx` and `Hero.tsx` blur snippets.

## Steps

## Part A: one overlay state

### Step A1: Write characterization tests against the current code

All three components must keep their public props (`onSaveAsTemplate` is passed in the tests, so making it required
later does not affect them). Write these first and run them against the untouched components, they must pass before
you change anything. That is the proof that the refactor kept behaviour.

Common setup for the three files: real `DropdownMenu` and real `AlertDialog` (no mock of `@/common/ui/*`). Open the
menu with `fireEvent.pointerDown(screen.getByRole('button', { name: 'common.openMenu' }), { button: 0, ctrlKey: false,
pointerId: 1, pointerType: 'mouse' })`. Select an item with `fireEvent.click(screen.getByRole('menuitem', { name: ... }))`.
Use real timers and `await screen.findBy...` / `await waitFor(...)` for anything behind the `setTimeout(0)`.

`ExpensesCardActions.test.tsx`: mock `@/pages/activity/components/SplitExpenseDialog`, `RefundExpenseDialog` and
`ReceiptViewer` with stubs that render `data-testid="split-dialog"`, `"refund-dialog"` and `"receipt-viewer"` (the
viewer stub also writes `data-open={String(open)}`), so the test sees mounted or not. Fixture `makeExpense(overrides)`:
`{ id: 'e1', amount: 12, description: 'Coffee', date: '2026-08-01', user_id: 'u1', created_at: '2026-08-01T10:00:00Z' }`.
Cases:

1. `opens the confirmation from Delete, and Delete there removes the expense and closes`: click `common.delete`,
   `await screen.findByText('expenses.deleteTitle')`, click the `common.delete` button inside the alert dialog (use
   `within(screen.getByRole('alertdialog'))`), expect `onDelete` called with `'e1'` and the dialog gone.
2. `cancels the confirmation without deleting`: same, click `common.cancel`, `onDelete` not called, dialog gone.
3. `hands Edit to the parent on the next tick, not inside the click`: click `common.edit`, expect `onEdit` not yet
   called, then `await waitFor(() => expect(onEdit).toHaveBeenCalledWith(expense))`.
4. `hides Edit and Split for a row generated by a recurring expense`: `recurring_expense_id: 'r1'` gives no
   `common.edit` and no `expenses.split.action` item.
5. `offers Refund only for a positive amount`: `amount: 12` shows `expenses.refund.action`, `amount: -5` does not.
6. `saves as template on the next tick`: click `templates.saveAsTemplate`, `onSaveAsTemplate` called with the expense
   after `waitFor`, not synchronously.
7. `opens Split and Refund after the menu closes`: click `expenses.split.action`, `await screen.findByTestId('split-dialog')`,
   menu items gone (`queryByRole('menuitem')` is null). Same for Refund with `refund-dialog`.
8. `shows the receipt item only when the expense has a receipt, and the viewer opens and stays open`: without
   `receipt_path` there is no `receipt.receipt` item and no `receipt-viewer`. With `receipt_path: 'r.png'` the viewer
   stub is mounted with `data-open="false"`, clicking `receipt.receipt` makes it `data-open="true"` and it is still
   `"true"` after `await waitFor` (this pins the trap described above).

`IncomeCardActions.test.tsx` (3 cases): delete flow (confirmation title `income.deleteTitle`, confirm calls `onDelete`), edit
flow deferred to the next tick, edit hidden when `recurring_expense_id` is set.
`RecurringExpenseCardActions.test.tsx` (3 cases): items are `common.edit` and `common.delete` only, edit deferred to the next
tick and called with the expense, delete shows `recurring.deleteTitle`, confirm calls `onDelete('r1')`. Use a
`RecurringExpense` fixture (`id`, `user_id`, `amount`, `description`, `frequency: 'monthly'`, `start_date`,
`created_at`, `active: true`).

**Verify**: `bun run test -- src/pages/activity/components/__tests__/ExpensesCardActions.test.tsx src/pages/activity/components/__tests__/IncomeCardActions.test.tsx src/pages/recurring/components/__tests__/RecurringExpenseCardActions.test.tsx` → all pass against the unchanged components. If Radix cannot be driven in jsdom, STOP and report which interaction failed.

### Step A2: Create the hook

Create `src/common/hooks/useMenuOverlay.ts`:

```ts
import { useState } from 'react';

// The card menu and the sheets it opens are never on screen together, so they
// share one state. Kind names the sheets a card can open.
type MenuOverlay<Kind extends string> = 'none' | 'menu' | Kind;

export const useMenuOverlay = <Kind extends string>() => {
  const [overlay, setOverlay] = useState<MenuOverlay<Kind>>('none');

  const handOffFromMenu = (next: () => void) => {
    blurActiveElement();
    setOverlay('none');
    setTimeout(next, 0);
  };

  const handleMenuOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      setOverlay('menu');
    } else {
      setOverlay((current) => leaveMenu(current));
    }
  };

  const handOffToOverlay = (kind: Kind) => {
    handOffFromMenu(() => setOverlay(kind));
  };

  const handOffToAction = (action: () => void) => {
    handOffFromMenu(action);
  };

  const showOverlay = (kind: Kind) => {
    setOverlay(kind);
  };

  const closeOverlay = () => {
    setOverlay('none');
  };

  return {
    overlay,
    handleMenuOpenChange,
    handOffToOverlay,
    handOffToAction,
    showOverlay,
    closeOverlay,
  };
};

const blurActiveElement = () => {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
};

// Radix reports the menu closing after an item ran. Only the menu itself may
// be closed by that report, a sheet an item already opened must stay.
const leaveMenu = <Kind extends string>(
  current: MenuOverlay<Kind>,
): MenuOverlay<Kind> => {
  if ('menu' === current) {
    return 'none';
  } else {
    return current;
  }
};
```

Do not export `MenuOverlay` (knip would flag an unused export). The comment on `leaveMenu` is the one library quirk
worth a comment, the first comment is the one-line statement of what the state means, keep both short.

**Verify**: `bun run typecheck` → exit 0.

### Step A3: Test the hook

`src/common/hooks/__tests__/useMenuOverlay.test.ts` with `renderHook` and `act`, `vi.useFakeTimers()` in `beforeEach`
and `vi.useRealTimers()` in `afterEach`. Use `renderHook(() => useMenuOverlay<'delete' | 'split'>())`. Cases:

1. `starts with nothing open` (`overlay` is `'none'`).
2. `opens and closes the menu from Radix open changes`: `handleMenuOpenChange(true)` gives `'menu'`, `(false)` gives `'none'`.
3. `shows the sheet only on the next tick after the menu closes`: from `'menu'`, `handOffToOverlay('delete')` gives
   `'none'` at once, and `'delete'` after `act(() => { vi.runAllTimers(); })`.
4. `runs a handed-off action on the next tick, not inside the click`: a `vi.fn()` passed to `handOffToAction` is not
   called until timers run, then called once, overlay `'none'`.
5. `blurs the focused element before the handoff`: append an `<input>` to `document.body`, focus it, call
   `handOffToAction(vi.fn())`, expect `document.activeElement` not to be the input. Remove the input afterwards.
6. Two tests under the name `a menu close report does not wipe a sheet an item opened`: `act(() => {
   result.current.showOverlay('split'); result.current.handleMenuOpenChange(false); })` leaves `'split'`, and so does
   the reverse order (`handleMenuOpenChange(false)` first, then `showOverlay('split')`).
7. `closeOverlay puts everything away`: from `'split'` gives `'none'`.

Break-check each, then restore: delete `blurActiveElement()` from `handOffFromMenu` (case 5 fails), replace the body of
`leaveMenu` with `return 'none'` (both case 6 tests fail), call `next()` instead of `setTimeout(next, 0)` (cases 3 and
4 fail).

**Verify**: `bun run test -- src/common/hooks/__tests__/useMenuOverlay.test.ts` → 8 pass (case 6 is two tests).

### Step A4: Rewrite `ExpensesCardActions`

Make `onSaveAsTemplate` required (`(expense: Expense) => void`): the only call site always passes it. Before editing run
`grep -rn "<ExpensesCardActions" src` and expect exactly one hit, `ActivityTransactionRow.tsx`. More than one is a STOP.

Target shape (keep the trigger `Button` markup and every class exactly as it is):

```tsx
type ExpenseOverlay = 'delete' | 'split' | 'refund' | 'receipt';

export const ExpensesCardActions = ({ expense, onEdit, onDelete, onSaveAsTemplate }: ExpensesCardActionsProps) => {
  const { t } = useTranslation();
  const menu = useMenuOverlay<ExpenseOverlay>();
  const receiptPath = getReceiptPathOrNull(expense);

  const handleConfirmDelete = () => {
    onDelete(expense.id);
    menu.closeOverlay();
  };

  return (
    <>
      <DropdownMenu open={'menu' === menu.overlay} onOpenChange={menu.handleMenuOpenChange}>
        <ScrollSafeDropdownMenuTrigger asChild isOpen={'menu' === menu.overlay} onOpenChange={menu.handleMenuOpenChange}>
          {/* the existing Button, unchanged */}
        </ScrollSafeDropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <EditMenuItem
            isVisible={false === isFilled(expense.recurring_expense_id)}
            onClick={() => menu.handOffToAction(() => onEdit(expense))}
          />
          <DropdownMenuItem onClick={() => menu.handOffToAction(() => onSaveAsTemplate(expense))}>
            <Bookmark className="h-4 w-4" />
            {t('templates.saveAsTemplate')}
          </DropdownMenuItem>
          <SplitMenuItem isVisible={canSplit(expense)} onClick={() => menu.handOffToOverlay('split')} />
          <RefundMenuItem isVisible={canRefund(expense)} onClick={() => menu.handOffToOverlay('refund')} />
          <ReceiptMenuItem isVisible={null !== receiptPath} onClick={() => menu.showOverlay('receipt')} />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => menu.handOffToOverlay('delete')}
            className="text-destructive-ink focus:text-destructive-ink"
          >
            <Trash2 className="h-4 w-4" />
            {t('common.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ExpenseDeleteDialog
        expense={expense}
        open={'delete' === menu.overlay}
        onOpenChange={menu.closeOverlay}
        onConfirm={handleConfirmDelete}
      />
      <ReceiptViewerSlot receiptPath={receiptPath} isOpen={'receipt' === menu.overlay} onClose={menu.closeOverlay} />
      <SplitDialogSlot isVisible={'split' === menu.overlay} expense={expense} onClose={menu.closeOverlay} />
      <RefundDialogSlot isVisible={'refund' === menu.overlay} expense={expense} onClose={menu.closeOverlay} />
    </>
  );
};
```

Below it, replace each `renderX` helper with a component of the same markup, each taking `isVisible` (menu items) or
the data it needs, each calling `useTranslation()` for `t`:

| Old helper | New component | Visible when (old truthy check, made explicit) |
| --- | --- | --- |
| `renderEditMenuItem` | `EditMenuItem({ isVisible, onClick })`, `Pencil`, `common.edit` | no recurring id (`false === isFilled(...)`) |
| `renderTemplateMenuItem` | inlined in the JSX above, it is always visible now | n/a |
| `renderSplitMenuItem` | `SplitMenuItem({ isVisible, onClick })`, `Split`, `expenses.split.action` | `canSplit(expense)` |
| `renderRefundMenuItem` | `RefundMenuItem({ isVisible, onClick })`, `Undo2`, `expenses.refund.action` | `canRefund(expense)` |
| `renderReceiptMenuItem` | `ReceiptMenuItem({ isVisible, onClick })`, `Receipt`, `receipt.receipt` | `null !== receiptPath` |
| `renderSplitDialog` | `SplitDialogSlot({ isVisible, expense, onClose })` mounts `SplitExpenseDialog` with `open={isVisible}` | `'split' === overlay`, unmounted otherwise as before |
| `renderRefundDialog` | `RefundDialogSlot`, same, `RefundExpenseDialog` | `'refund' === overlay` |
| `renderReceiptViewer` | `ReceiptViewerSlot({ receiptPath, isOpen, onClose })`: `if (null !== receiptPath) { return <ReceiptViewer receiptPath={receiptPath} open={isOpen} onClose={onClose} />; } else { return null; }` | the expense has a receipt, mounted always, `open` toggles |

`ReceiptViewerSlot` takes the narrowed path rather than an `isVisible` flag because `ReceiptViewer` needs a `string`,
that is the one place the type forces the raw value. If plan 009 changed `ReceiptViewer`'s props, keep its props and
change only where `open` and `onClose` come from. Add these two helpers below (they replace the `expense.receipt_path`
and `recurring_expense_id` truthiness checks):

```ts
const isFilled = (value: string | null | undefined): boolean =>
  undefined !== value && null !== value && '' !== value;

const getReceiptPathOrNull = (expense: Expense): string | null => {
  const receiptPath = expense.receipt_path;

  if (undefined !== receiptPath && null !== receiptPath && '' !== receiptPath) {
    return receiptPath;
  } else {
    return null;
  }
};
```

Keep `canRefund` as it is. Delete `useState`, the five booleans, every `handleXClick`, the local `blurActiveElement`,
the `TranslateFunction` import and every `renderX`. The icon imports stay. Run prettier on the file.

**Verify**: `bun run test -- src/pages/activity/components/__tests__/ExpensesCardActions.test.tsx` → all 8 cases still
pass. Then `bun run typecheck` → exit 0.

### Step A5: Rewrite `IncomeCardActions` and `RecurringExpenseCardActions`

Same pattern with the smaller unions. `IncomeCardActions`: `useMenuOverlay<'delete'>()`, edit through
`menu.handOffToAction(() => onEdit(income))`, delete through `menu.handOffToOverlay('delete')`, the
`ConfirmDestructiveDialog` gets `open={'delete' === menu.overlay}` and `onOpenChange={menu.closeOverlay}`,
`handleConfirmDelete` becomes `onDelete(income.id); menu.closeOverlay();`. `renderEditMenuItem` becomes an inline
`EditMenuItem({ isVisible, onClick })` with `isVisible={false === isFilled(income.recurring_expense_id)}` and its own
`isFilled` helper below. `RecurringExpenseCardActions`: `useMenuOverlay<'delete'>()`, no helper components needed (two
plain items stay inline). Delete the local `blurActiveElement` and the `useState` import in both. Keep every class,
key and `className="w-32"` as is.

**Verify**: `bun run test -- src/pages/activity src/pages/recurring` → all pass, including the Step A1 cases for these
two files. `grep -rn "blurActiveElement" src` → only `src/common/hooks/useMenuOverlay.ts`, `SpeedDial.tsx`, `Hero.tsx`.

### Step A6: Break-check the component tests

Make each edit, see the named case fail, restore. In `useMenuOverlay.ts`: replace `setTimeout(next, 0)` with
`next()` (Expenses case 3 and the Income and Recurring edit tests fail), then make `leaveMenu` always return `'none'`
(Expenses case 8 fails). In `ExpensesCardActions.tsx`: make `canRefund` always return `true` (Expenses case 5 fails).
A case that stays green against its broken line must be fixed or dropped.

**Verify**: after restoring everything, `bun run test -- src/pages/activity src/pages/recurring src/common/hooks` → all pass.

## Part B: components instead of render helpers

### Step B1: Characterization tests for the two untested components

Write both against the current code and run them green before editing.

`src/pages/plan/components/__tests__/CategoryBudgetsManager.test.tsx`: mock `@/pages/plan/hooks/useCategoryBudgetDrafts`
to return a mutable object (`vi.fn()` for `updateDraft`, `clearDraft`, `handleSave`; fields `sortedCategories`,
`drafts`, `totals: { allocated, withCap, total }`, `monthlyBudget`, `defaultCurrency: 'EUR'`, `isSaving`, `error`), and
mock `@/common/components/common/CategoryIcon/CategoryIcon` with a default-export stub. Render
`<CategoryBudgetsManager isOpen onClose={onClose} />` with the real `Dialog`. Cases:

1. `shows the empty state and no rows without categories` (`budget.categoryBudgets.noCategories`).
2. `renders one amount input per category and reports typing`: aria-label `budget.categoryBudgets.amountAriaLabel`
   (the mock `t` returns the key unchanged, so use `getAllByLabelText('budget.categoryBudgets.amountAriaLabel')`),
   `fireEvent.change` calls `updateDraft('c1', '12')`.
3. `offers Clear only for a category that has a draft`: one category with `drafts: { c1: '5' }` and one with `''`,
   exactly one `budget.categoryBudgets.clearAriaLabel` button, clicking it calls `clearDraft('c1')`.
4. `hides the totals bar when there are no categories and shows it otherwise`: `totals.total` 0 gives no
   `budget.categoryBudgets.allocated`, 2 shows it with the allocated amount `formatCurrency(allocated, 'EUR')`.
5. `shows the monthly budget reference and the over warning only when they apply`: `monthlyBudget: null` gives neither
   the ` / ` reference nor `budget.categoryBudgets.overGlobal`, `monthlyBudget: 100, allocated: 150` gives both,
   `monthlyBudget: 100, allocated: 50` gives the reference only.
6. `shows the error only when it has text`: `error: 'Bad'` renders it with `role="alert"`, `null` and `''` render none.
7. `locks the buttons and says saving while saving`: `isSaving: true` disables `common.cancel` and the save button and
   shows `common.saving`, `false` shows `common.save`. Clicking save calls `handleSave`, clicking cancel calls `onClose`.
8. `closes through the dialog's own dismiss`: with the dialog open, `fireEvent.keyDown(screen.getByRole('dialog'),
   { key: 'Escape' })` calls `onClose` once. (This pins the `!open && onClose()` rewrite.)

`src/pages/settings/__tests__/SettingsView.test.tsx`: mock `@/common/contexts/AuthContext` (`useAuth` returning a
mutable `{ session }`), `@/common/contexts/DataContext` (`useDataConfig` returning `{ dailyReminderHour: 8,
notificationPreferences: {} }`), `@/pages/settings/hooks/usePushNotifications` (`{ state: 'idle', subscribe, unsubscribe }`),
`@/pages/settings/hooks/useSettingsHandlers` (an object of `vi.fn()` for every `handle*` the view reads plus
`theme`, `accent`, `isHapticsSupported`, `areHapticsEnabled`, `isDeleting`), `@/common/components/onDemandData/OnDemandData`
(renders children), `@/common/components/common/ObjectTile/ObjectTile` (renders null) and every section component
(`ProfileSection`, `BillingSection`, `AppearanceSection`, `LanguageSection`, `CurrencySection`, `NotificationsSection`,
`SecuritySection`, `DataManagementSection`, `ImportsSection`, `AboutSection`) with stubs that render
`data-testid="<name>"`; `ProfileSection`'s stub also prints its `email` prop. Render inside
`<MemoryRouter initialEntries={[path]}><Routes><Route path="/settings/:section?" element={<SettingsView />} /></Routes></MemoryRouter>`
(import `SettingsView` as the default export). Cases:

1. `/settings` lists the five group links with `settings.groups.<section>.title` text and hrefs `/settings/account`,
   `/settings/imports`, `/settings/preferences`, `/settings/notifications`, `/settings/data`, plus the `about` stub, in an
   `nav` labelled `settings.title`.
2. `/settings/account` shows `profile` (with the session email) and `billing`, no group list.
3. `/settings/account` with `session` null passes no email (the stub prints an empty string).
4. `/settings/preferences` shows `appearance`, `language`, `currency`.
5. `/settings/notifications` shows `notifications` and `security`.
6. `/settings/data` shows `data-management`. `/settings/imports` and the legacy `/settings/connections` show `imports`.
7. `/settings/nope` redirects to the index (the group nav is present).
8. The header: `/settings` shows `settings.title`, `/settings/data` shows `settings.groups.data.title` (read it through
   the real `PageHeader`, or mock it to print `title` and `subtitle`, whichever is simpler).

**Verify**: `bun run test -- src/pages/plan/components/__tests__/CategoryBudgetsManager.test.tsx src/pages/settings/__tests__/SettingsView.test.tsx src/pages/plan/components/__tests__/BudgetProgress.test.tsx` → all pass against unchanged components.

Before step B2 save the class strings for the diff check in B5:

```
for file in src/pages/plan/components/CategoryBudgetsManager.tsx src/pages/plan/components/BudgetProgress.tsx src/pages/settings/SettingsView.tsx; do git show HEAD:$file; done | grep -o 'className="[^"]*"' | sort -u > /tmp/b-classes-before.txt
for file in src/pages/plan/components/CategoryBudgetsManager.tsx src/pages/plan/components/BudgetProgress.tsx src/pages/settings/SettingsView.tsx; do git show HEAD:$file; done | grep -o "t(['\`][^'\`]*['\`]" | sort -u > /tmp/b-keys-before.txt
```

### Step B2: `CategoryBudgetsManager`

Fold `renderDialog` into the exported component (it is the only use) and turn the other helpers into components below it
in the same file. The component calls `useTranslation()` and the hook, no `t` is passed anywhere:

```tsx
export const CategoryBudgetsManager = ({ isOpen, onClose }: CategoryBudgetsManagerProps) => {
  const { t } = useTranslation();
  const manager = useCategoryBudgetDrafts(isOpen, onClose);
  const hasError = null !== manager.error && '' !== manager.error;

  const handleOpenChange = (open: boolean) => {
    if (false === open) {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-0 gap-0 max-h-[90dvh] flex flex-col" onOpenChange={handleOpenChange}>
        {/* drag handle and header, unchanged */}
        <TotalsBar
          isVisible={0 < manager.totals.total}
          totals={manager.totals}
          monthlyBudget={manager.monthlyBudget}
          currency={manager.defaultCurrency}
        />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2 sm:px-6" style={{ touchAction: 'pan-y' }}>
          <CategoryRows
            categories={manager.sortedCategories}
            drafts={manager.drafts}
            currency={manager.defaultCurrency}
            isSaving={manager.isSaving}
            onUpdateDraft={manager.updateDraft}
            onClearDraft={manager.clearDraft}
          />
        </div>
        <ErrorMessage isVisible={hasError} message={manager.error} />
        {/* footer with the two buttons, unchanged except the save content */}
      </DialogContent>
    </Dialog>
  );
};
```

Footer: `<Button ... onClick={manager.handleSave}>` with `<SaveContent isSaving={manager.isSaving} />` as its child.
Mapping, all with their old markup and classes verbatim:

| Old helper | New component and props |
| --- | --- |
| `renderTotalsBar(totals, monthlyBudget, currency, t)` | `TotalsBar({ isVisible, totals, monthlyBudget, currency })`, computes `isOverGlobal` as `null !== monthlyBudget && monthlyBudget < totals.allocated` |
| `renderGlobalRef` | `GlobalBudgetReference({ monthlyBudget, currency })` with `monthlyBudget: number | null`: `if (null !== monthlyBudget) { return (<span className="text-muted-foreground">{' '}/ {formatCurrency(monthlyBudget, currency)}</span>); } else { return null; }`. It takes the raw value, like `ReceiptViewerSlot`, because `formatCurrency` needs the narrowed number |
| `renderOverWarning` | `OverBudgetWarning({ isVisible })` with `t('budget.categoryBudgets.overGlobal')` |
| `renderCategoryRows` | `CategoryRows({ categories, drafts, currency, isSaving, onUpdateDraft, onClearDraft })`: `if (0 === categories.length) { return <EmptyState />; } else { return (<div className="divide-y divide-border/30">{categories.map(...)}</div>); }` |
| `renderCategoryRow` | `CategoryRow({ category, draft, currency, isSaving, onUpdateDraft, onClearDraft })`, `key={category.id}` moves to the `<CategoryRow>` element in the `.map` |
| `renderClearButton` | `ClearButton({ isVisible, category, isSaving, onClear })` with `isVisible={0 < draft.length}` |
| `renderEmptyState` | `EmptyState()` |
| `renderError` | `ErrorMessage({ isVisible, message })`, keeps `role="alert"` |
| `renderSaveContent` | `SaveContent({ isSaving })`: spinner plus `t('common.saving')` when saving, else `t('common.save')`, as an if / else |

Rewrites you must make as you move lines: `(open) => !open && onClose()` (twice) becomes `handleOpenChange` above,
`onChange={(e) => ...}` becomes `(event) => onUpdateDraft(category.id, event.target.value)`, `totals.total === 0`
becomes `0 === totals.total`. `pickAllocatedClass` and `SHEET_BUTTON` stay where they are (not render helpers).
Delete the `TranslateFunction`, `Category` (if unused), and `CategoryBudgetTotals` imports only if the compiler says
they are unused. Keep each component under 150 lines (the exported one is about 90).

**Verify**: `bun run test -- src/pages/plan` → all pass, including the 8 new cases and the 7 BudgetProgress cases.

### Step B3: `BudgetProgress`

`BudgetProgressComponent` loses `useTranslation` (nothing in it needs `t` any more) and its tail becomes:

```tsx
if (null === monthlyBudget || null === monthlyLeft) {
  return (
    <NoBudgetState
      isFormOpen={isFormOpen}
      currencyCode={currencyCode}
      onOpen={openForm}
      onClose={closeForm}
      onSubmit={onBudgetUpdate}
    />
  );
} else {
  return (
    <BudgetState
      monthlyBudget={monthlyBudget}
      monthlySpent={monthlySpent}
      monthlyLeft={monthlyLeft}
      currencyCode={currencyCode}
      isFormOpen={isFormOpen}
      isManagerOpen={isManagerOpen}
      expenseCategoryCount={expenseCategories.length}
      categoryRows={categoryRows}
      onBudgetUpdate={onBudgetUpdate}
      onFormOpen={openForm}
      onFormClose={closeForm}
      onManagerOpen={openManager}
      onManagerClose={closeManager}
    />
  );
}
```

Keep `export const BudgetProgress = memo(BudgetProgressComponent);`. `renderNoBudgetState` becomes `NoBudgetState`,
`renderBudgetState` becomes `BudgetState` (props typed data first, then callbacks, no `t`, each calls `useTranslation()`),
`renderRemainingLabel` becomes `RemainingLabel({ isOverBudget, remaining, currency })` rendering the same two strings.
The span class `cn('font-medium', isOverBudget && 'text-destructive-ink', isWarning && 'text-warning-ink')` becomes
`cn('font-medium', getRemainingClassName(isOverBudget, isWarning))` with an if / else helper returning
`'text-destructive-ink'`, `'text-warning-ink'` or `''` (over wins, same as before since `isWarning` already requires
`false === isOverBudget`). Rewrite the moved threshold line in Yoda form
(`WARNING_THRESHOLD <= percentage && EXCEEDED_THRESHOLD > percentage`). Leave `buildCategoryRows`, `computePercent`,
`compareRowUrgency` and `pickProgressColor` alone.

**Verify**: `bun run test -- src/pages/plan/components/__tests__/BudgetProgress.test.tsx` → all 7 pass unchanged.

### Step B4: `SettingsView`

Keep the component body, `resolveSection`, `resolveHeader`, `GROUPS` and the `let section` block exactly as they are.
Only the render change: replace `{renderContent(section, { auth, config, push, handlers, t })}` with
`<SettingsContent section={section} data={{ auth, config, push, handlers }} />`. Drop `t` from `SettingsData`
(`type SettingsData = { auth; config; push; handlers }`). Then convert the helpers into components below the default
export, in the same file:

| Old helper | New component |
| --- | --- |
| `renderContent` | `SettingsContent({ section, data })`, one if / else if chain: `null === section` gives `<SettingsIndex />`, `'account'` gives `<AccountSettings data={data} />`, `'preferences'`, `'notifications'`, `'imports'` gives `<ImportsSection />`, final else `<DataSettings data={data} />` |
| `renderIndex` | `SettingsIndex()`: `useTranslation()`, the same `div.space-y-8` with the `nav` (aria-label `t('settings.title')`) mapping `GROUPS` to `<GroupLink key={group.section} group={group} />`, then `<AboutSection />` |
| `renderGroupLink` | `GroupLink({ group })`, same `Link`, `ObjectTile`, `ChevronRight` and classes |
| `renderAccount` | `AccountSettings({ data })`: `useTranslation()`, `ProfileSection` with `email={getEmailOrUndefined(data.auth.session)}` and `t={t}`, then `BillingSection` |
| `renderPreferences` | `PreferencesSettings({ data })`: `AppearanceSection` (same props, `t={t}`), `LanguageSection`, `CurrencySection` |
| `renderNotifications` | `NotificationsSettings({ data })`: `OnDemandData` wrapping `NotificationsSection` (same props, `t={t}`), then `SecuritySection` |
| `renderData` | `DataSettings({ data })`: `DataManagementSection` (same props, `t={t}`) |

The four section components still take a `t` prop (they are out of scope), which is why the four wrappers call
`useTranslation()`. Add, below the components:

```ts
const getEmailOrUndefined = (session: SettingsData['auth']['session']): string | undefined => {
  if (null === session) {
    return undefined;
  } else {
    return session.user.email;
  }
};
```

This replaces `session?.user?.email`. `Session.user` is non-optional in the supabase type, so the second `?.` guarded
nothing the type allows. Hooks stay in `SettingsView` on purpose: moving `usePushNotifications` or
`useSettingsHandlers` into the section components would change when their effects run, that is a behaviour change.
Also delete the `TranslateFunction` import only if `resolveHeader` no longer needs it (it does, so it stays).

**Verify**: `bun run test -- src/pages/settings` → all pass, including the 8 SettingsView cases.

### Step B5: Correct the test helper comment and prove nothing visual moved

Replace `src/test/invariants/componentSize.ts:4-7` with:

```ts
// The style guide caps a component at ~150 lines. That is the component
// function itself, not the file: small helper components live below the
// default export, so a file holding one component and six helper components
// is compliant while a single 160-line component is not.
```

Then compare against the files saved in Step B1:

```
for file in src/pages/plan/components/CategoryBudgetsManager.tsx src/pages/plan/components/BudgetProgress.tsx src/pages/settings/SettingsView.tsx; do cat $file; done | grep -o 'className="[^"]*"' | sort -u | diff /tmp/b-classes-before.txt -
for file in src/pages/plan/components/CategoryBudgetsManager.tsx src/pages/plan/components/BudgetProgress.tsx src/pages/settings/SettingsView.tsx; do cat $file; done | grep -o "t(['\`][^'\`]*['\`]" | sort -u | diff /tmp/b-keys-before.txt -
```

Expected: empty for the class diff, empty for the key diff (the `cn(` conditional strings and the
`t(\`settings.groups.${...}\`)` template literals are matched identically before and after). Any line only on the `<`
side means a class or key was dropped.

**Verify**: both diffs print nothing, `bun run test -- src/test/invariants/componentSize.test.ts src/test/invariants/componentReturn.test.ts src/test/invariants/commentStyle.test.ts` → pass.

### Step B6: Full gates and e2e

Run `bun run typecheck`, `bun run lint` (0 warnings), `bun run test` (baseline 1,743 plus your new cases),
`bun run build` (then `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html`,
`netlify.toml`), `bunx prettier --write` on every changed file then `bun run format:check`, `npm run knip`,
`npm run knip:production`, `~/.agents/house-style/bin/house-lint`. Fix every house-lint finding on the moved lines.

Run the e2e in the background: `bun run test:e2e -- e2e/screens-large-text.spec.ts e2e/list-mechanics.spec.ts e2e/screens.spec.ts`.
`screens-large-text` renders `/plan` and every `/settings/*` route in Greek at 23px and 28px, open the settings and
plan screenshots under `test-results/` and check nothing moved. `list-mechanics` pins that the row menu still opens.
The category-budgets dialog and the card menus have no screenshot test, the Step B5 diff is the guard for those.

**Verify**: all commands exit 0, e2e all pass.

## Test plan

- Characterization first (A1, B1), written green against the old code, so the refactor is proven against behaviour
  that existed before it. New cases: 8 Expenses, 3 Income, 3 Recurring, 8 hook, 8
  `CategoryBudgetsManager`, 8 `SettingsView`. Existing: 7 `BudgetProgress` cases, `ScrollSafeDropdownMenuTrigger`.
- Each hook and component case is break-checked (A3, A6): break the covered line, watch the case fail, restore. The
  one most worth watching is Expenses case 8 and hook case 6, they pin the clobbering trap.
- Not covered by a test: the `blur` call inside a real menu (hook case 5 pins it in isolation) and the pixel layout
  (guarded by the class-string diff and the existing large-text screenshots).

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, `bun run lint` 0 warnings
- [ ] `bun run test` passes, new cases exist and were break-checked
- [ ] No `useState` booleans for overlays remain in the three card files, `grep -rn "setTimeout" src/pages/activity/components/ExpensesCardActions.tsx src/pages/activity/components/IncomeCardActions.tsx src/pages/recurring/components/RecurringExpenseCardActions.tsx` prints nothing
- [ ] `grep -n "render[A-Z]" src/pages/plan/components/CategoryBudgetsManager.tsx src/pages/plan/components/BudgetProgress.tsx src/pages/settings/SettingsView.tsx src/pages/activity/components/ExpensesCardActions.tsx src/pages/activity/components/IncomeCardActions.tsx` prints nothing
- [ ] `componentSize.ts` comment says "small helper components", the invariant tests pass
- [ ] Step B5 class and key diffs print nothing
- [ ] `bun run build` clean, `npm run knip` and `npm run knip:production` report nothing
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] e2e `screens-large-text`, `list-mechanics`, `screens` pass
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- Plan 009 has not landed, or its change to `ExpensesCardActions.tsx` is more than the receipt viewer mount.
- The code at "Current state" does not match the excerpts.
- `grep -rn "<ExpensesCardActions" src` shows a second call site that does not pass `onSaveAsTemplate`.
- Radix cannot be driven in jsdom for the A1 tests, report which interaction failed instead of mocking
  `@/common/ui/dropdown-menu` (a mock would hide the clobbering trap the tests exist for).
- An A1 or B1 characterization test fails against the unchanged code: the test is wrong or the plan's reading of the
  behaviour is, report it.
- Making the order or presence of blur, close and `setTimeout` differ from today looks necessary, or you are tempted
  to give the receipt item the same handoff. That is a behaviour change for the owner.
- The fix needs a settings section component, `useCategoryBudgetDrafts.ts` or `src/common/ui/*`.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- The hook is named for what it holds. If a fourth card appears, give it `useMenuOverlay<'delete' | ...>()` and the
  handoff comes with it. The receipt path deliberately skips the handoff today, whether that is an oversight is an
  open question for the owner, the hook keeps `showOverlay` separate so either answer is a one-line change.
- Old and new differ in one place by design: the delete-confirmation `onOpenChange` now always closes the overlay,
  where it used to set its own boolean. Radix only reports `false` for a dialog that is open, so nothing observable
  changes.
- About 100 other files still use `renderX` helpers (`grep -rln "render[A-Z][A-Za-z]*(" src --include=*.tsx`).
  `docs/style-guide.md` already says new code extracts sub-components, those files convert when they are next touched.
  The plan fixes the three the audit named plus the comment that approved the layout.
- `CsvMappingStep`-style `t` props remain on the settings section components and on `BudgetCategorySection`, converting
  them is a separate pass.
- A reviewer should look hardest at `useMenuOverlay.ts` (the functional update in `leaveMenu`) and at the Expenses
  receipt case, then skim Part B as a mechanical move.
- Split into two plans if review capacity is the constraint: Part A (steps A1 to A6) and Part B (B1 to B6) share only
  the final gates, and either can land alone.
