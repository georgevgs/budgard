# Plan 025: One receipt OCR hook that both scan flows share

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/pages/expenses/hooks src/pages/expenses/utils src/pages/expenses/components/QuickAddSheet.tsx src/pages/expenses/components/QuickReceiptScanAction.tsx src/pages/expenses/components/ReceiptScanButton.tsx`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

Two hooks run the same receipt OCR scan: `useReceiptScan` (full expense form) and `useQuickReceiptScan` (Quick Add
sheet). They copy the same run loop (cancel handle, progress, try/catch/finally, product event, toasts) and have
already drifted: the full-form hook resets `isScanning` unconditionally in `finally`, the quick hook resets it only if
its run is still the current one. The quick hook also takes three setters (`setAmount`, `setDate`, `setName`) and
mirrors them into a ref, which the house rules ban. After this plan one `useReceiptOcr()` owns the run, the status and
the progress, returns values, and each caller applies the parsed receipt to its own state. A bug fix in the scan loop
then lands once.

## Current state

Files (all under `src/pages/expenses/`):

- `hooks/useReceiptScan.ts`: full-form scan. Takes `{ form, receiptFile }`, returns `{ isScanning, progress,
  handleScan, handleCancel }`. Consumers: `components/ExpenseFormDetails.tsx:39` creates it, `components/ReceiptUpload.tsx`
  and `components/ReceiptScanButton.tsx` use the `UseReceiptScanReturn` type.
- `hooks/useQuickReceiptScan.ts`: Quick Add scan. Returns `{ receiptFile, isScanning, progress, receiptOptions,
  openPicker, handleChange, cancel }`. Consumers: `components/QuickAddSheet.tsx:43`, `components/QuickReceiptScanAction.tsx`.
- `utils/ocr.ts`: `runReceiptOcr(file, languages, onProgress): OcrRunHandle` (`{ promise: Promise<string | null>,
  cancel }`, `null` means cancelled), `resolveOcrLanguages(appLanguage)`. Tesseract.js is pinned exactly at 7.0.0 and
  its assets are self-hosted under `/ocr/` by a vite plugin. **Do not touch `ocr.ts`, the vite plugin or the version.**
- `utils/receiptParse.ts`: `parseReceiptText(text): ParsedReceipt` where
  `ParsedReceipt = { amount: number | null; date: Date | null; merchant: string | null }`.
- Pro gate: `useProGate().allow('receiptScan')` (`src/common/hooks/useProGate.ts`). It returns `false` and opens the
  upgrade dialog for a free user. Both hooks call it today, keep each call where it is.

The duplicated loop, full form (`hooks/useReceiptScan.ts:42-88`):

```ts
  const handleScan = async () => {
    if (!allow('receiptScan')) { return; }
    if (!receiptFile || isScanning) { return; }
    setIsScanning(true);
    setProgress(0);
    const handle = runReceiptOcr(receiptFile, resolveOcrLanguages(i18n.language), setProgress);
    handleRef.current = handle;
    try {
      const text = await handle.promise;
      if (text === null) { return; }                       // cancelled, stay silent
      trackProductEvent({ name: 'receipt_scan_completed' });
      const filledCount = prefillFields(form, text);
      if (filledCount === 0) { toast({ description: t('receipt.scanNoData') }); return; }
      toast({ description: t('receipt.scanSuccess', { count: filledCount }) });
    } catch {
      toast({ variant: 'destructive', description: t('receipt.scanFailed') });
    } finally {
      if (handleRef.current === handle) { handleRef.current = null; }
      setIsScanning(false);          // unconditional
      setProgress(0);
    }
  };
```

Quick Add (`hooks/useQuickReceiptScan.ts:107-142`) is the same loop with one difference in `finally`:

```ts
    } finally {
      if (handleRef.current === handle) {
        handleRef.current = null;
        setIsScanning(false);        // only when this run is still the current one
        setProgress(0);
      }
    }
```

The quick hook's setter problem (`useQuickReceiptScan.ts:30-73`): it takes `setAmount`, `setDate`, `setName` plus the
values `isAmountEmpty`, `date`, `name`, copies all six into `targetRef` in an effect, and reads `targetRef.current`
after the OCR await so a value typed during the scan is never overwritten. A test pins that
(`hooks/__tests__/useQuickReceiptScan.test.tsx`, "does not overwrite a value entered while OCR is running").
It also resets `receiptFile`, `isScanning` and `progress` during render when `isOpen` turns false (`wasOpen` block,
lines 54-62) and cancels the run in an effect (lines 75-80).

Its fill rules (`useQuickReceiptScan.ts:182-203`, `prefill`): amount only when `isAmountEmpty`, merchant only when
`name.trim() === ''`, date only when `date === todayIso()` and the parsed date differs.

### Which `isScanning` reset is correct

The quick hook's guarded reset is correct, the full-form hook's unconditional reset is the bug. A run that was
cancelled or superseded settles later (the OCR promise only resolves `null` after the worker finishes creating or
terminating, which can take seconds). An unconditional reset from that old run flips the status to "not scanning" while
a newer run is still going. The full form hides it today only because its `isScanning` guard blocks a second scan
until the first settles. The new hook makes the guarded behaviour the only behaviour: only the run that is still
current may settle the status, and `cancel()` itself returns the status to idle immediately.

### Conventions to match

- No status enum exists for one-shot work yet. `common/components/onDemandData/hooks/useOnDemandData.ts:8` uses a
  lowercase string union (`'loading' | 'ready' | 'error'`), and plan 007 uses lowercase `idle/loading/ready/error`.
  Match that: `'idle' | 'loading' | 'success' | 'error'`. Derive `isScanning` as `'loading' === status`, never a
  parallel boolean.
- A "latest callback in a ref" precedent already exists: `common/hooks/usePullToRefresh.ts:69`
  (`refreshRef.current = onRefresh` inside an effect) and `pages/activity/hooks/useInfiniteScroll.ts:20`.
  `useEffectEvent` is not used anywhere in the repo, do not introduce it.
- `eslint-plugin-react-hooks` 7 `recommended` is on, so `react-hooks/set-state-in-effect` is an error. Calling a
  function returned by another hook from an effect is fine, writing `setX(...)` directly in an effect body is not.
- Hooks live in `hooks/`, tests in `hooks/__tests__/`, pure helpers in `utils/` with tests in `utils/__tests__/`.

### Overlap check

Plan 009 owns `src/common/api/receiptService.ts`, `src/pages/activity/hooks/useReceiptUrl.ts`, the Activity
`ReceiptViewer` and `ExpensesCardActions.tsx`. None of those are in this plan. No overlap. This plan touches only
`src/pages/expenses/`.

## House rules for this change

- Hooks return values and never take a `setX`. Events go up as callbacks (`onPrefill`), data comes down as values.
- One status enum instead of a parallel boolean, derive `isScanning` from it.
- No ternaries, no `?.`, no `let`, no `&&` in JSX, Yoda on non-boolean values (`null === file`, `'loading' === status`),
  explicit null checks, positive checks. Only a top-of-function null guard may return early, otherwise `if/else`.
  Blank line before `return` when other statements precede it.
- Functions that return `T | null` end in `OrNull`. A "decide" function returns the value and the caller applies it.
- No comments that restate the code. One short plain sentence only for a library quirk or a non-obvious constraint.
- House rules apply to lines you write or touch. Old lines you do not edit keep their style (the old `prefillFields`
  body in `useReceiptScan.ts` keeps its `let filled`).

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Narrow tests | `bun run test -- src/pages/expenses` | all pass |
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

- `src/pages/expenses/hooks/useReceiptOcr.ts` (create)
- `src/pages/expenses/hooks/__tests__/useReceiptOcr.test.tsx` (create)
- `src/pages/expenses/hooks/useReceiptScan.ts`
- `src/pages/expenses/hooks/__tests__/useReceiptScan.test.tsx`
- `src/pages/expenses/hooks/useQuickReceiptScan.ts`
- `src/pages/expenses/hooks/__tests__/useQuickReceiptScan.test.tsx`
- `src/pages/expenses/utils/quickReceiptPrefill.ts` (create)
- `src/pages/expenses/utils/__tests__/quickReceiptPrefill.test.ts` (create)
- `src/pages/expenses/components/QuickAddSheet.tsx` (the `useQuickReceiptScan` call and one helper below the component)
- `src/pages/expenses/components/__tests__/QuickAddSheet.test.tsx` (one added case only, optional, see Step 5)

**Out of scope** (do not touch, even though they look related):

- `src/pages/expenses/utils/ocr.ts`, the vite OCR plugin, `tesseract.js` version, `package.json`, `bun.lock`.
- `ReceiptScanButton.tsx`, `QuickReceiptScanAction.tsx`, `ReceiptUpload.tsx`, `ExpenseFormDetails.tsx`: they keep
  reading `isScanning`, `progress`, `handleScan`, `handleCancel`, `cancel`, `openPicker`, `handleChange`,
  `receiptFile`, `receiptOptions`, so the return shapes of both existing hooks must not change.
- Everything plan 009 owns (see Overlap check), `useQuickAddDraft.ts` (its setters stay as they are).
- Translation files: no new strings, the keys `receipt.scanNoData`, `receipt.scanSuccess`, `receipt.scanFailed` are reused.

## Steps

### Step 1: Create `useReceiptOcr`

Create `src/pages/expenses/hooks/useReceiptOcr.ts`. Contract:

- `useReceiptOcr()` takes no arguments and returns `{ status, progress, scan, cancel, announceFilled }`.
- `status: ReceiptOcrStatus` where `type ReceiptOcrStatus = 'idle' | 'loading' | 'success' | 'error'`.
- `scan(file: File): Promise<ReceiptOcrResult>` where
  `type ReceiptOcrResult = { status: 'success'; parsed: ParsedReceipt } | { status: 'idle' } | { status: 'error' }`.
  `idle` means the run was cancelled or superseded, callers do nothing.
- `cancel(): void`, stable identity (`useCallback` with an empty dependency array), safe to call from a caller's effect.
- `announceFilled(count: number): void` shows `receipt.scanNoData` when `0 === count`, otherwise `receipt.scanSuccess`
  with `{ count }`. This is the one place the two flows used to repeat.
- Export the two types. Export nothing else.

Target shape (follow it, adjust only for type or lint errors):

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { trackProductEvent } from '@/common/api/productEventService';
import { useToast } from '@/common/hooks/useToast';
import {
  resolveOcrLanguages,
  runReceiptOcr,
  type OcrRunHandle,
} from '@/pages/expenses/utils/ocr';
import {
  parseReceiptText,
  type ParsedReceipt,
} from '@/pages/expenses/utils/receiptParse';

export type ReceiptOcrStatus = 'idle' | 'loading' | 'success' | 'error';

export type ReceiptOcrResult =
  | { status: 'success'; parsed: ParsedReceipt }
  | { status: 'idle' }
  | { status: 'error' };

export const useReceiptOcr = () => {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const [status, setStatus] = useState<ReceiptOcrStatus>('idle');
  const [progress, setProgress] = useState(0);
  const handleRef = useRef<OcrRunHandle | null>(null);

  useEffect(() => {
    return () => {
      const handle = handleRef.current;
      if (null !== handle) {
        void handle.cancel();
      }
    };
  }, []);

  const cancel = useCallback(() => {
    const handle = handleRef.current;
    handleRef.current = null;
    if (null !== handle) {
      void handle.cancel();
      setStatus('idle');
      setProgress(0);
    }
  }, []);

  const scan = async (file: File): Promise<ReceiptOcrResult> => {
    cancel();
    const handle = runReceiptOcr(
      file,
      resolveOcrLanguages(i18n.language),
      (percent) => setProgress(percent),
    );
    handleRef.current = handle;
    setStatus('loading');
    setProgress(0);

    const result = await settle(handle.promise);

    if (handle === handleRef.current) {
      handleRef.current = null;
      setStatus(result.status);
      setProgress(0);
      announceOutcome(result);

      return result;
    } else {
      return { status: 'idle' };
    }
  };

  const announceOutcome = (result: ReceiptOcrResult) => {
    if ('success' === result.status) {
      trackProductEvent({ name: 'receipt_scan_completed' });
    } else if ('error' === result.status) {
      toast({ variant: 'destructive', description: t('receipt.scanFailed') });
    }
  };

  const announceFilled = (count: number) => {
    if (0 === count) {
      toast({ description: t('receipt.scanNoData') });
    } else {
      toast({ description: t('receipt.scanSuccess', { count }) });
    }
  };

  return { status, progress, scan, cancel, announceFilled };
};

const settle = async (
  promise: Promise<string | null>,
): Promise<ReceiptOcrResult> => {
  try {
    const text = await promise;
    if (null === text) {
      return { status: 'idle' };
    } else {
      return { status: 'success', parsed: parseReceiptText(text) };
    }
  } catch {
    return { status: 'error' };
  }
};
```

Notes: the progress callback is the arrow `(percent) => setProgress(percent)` so the setter stays inside this hook and
is not handed on as a bare `setX` argument. If the react-hooks lint complains about the ref write inside `scan`
(a handler, not render), it is a false alarm only if `scan` is called from handlers, do not move the write.

Create `hooks/__tests__/useReceiptOcr.test.tsx`. Model the mocks on `useReceiptScan.test.tsx` (mock
`@/pages/expenses/utils/ocr` with `runReceiptOcr` and `resolveOcrLanguages`, mock `@/common/hooks/useToast`, mock
`@/common/api/productEventService`). Render with `renderHook(() => useReceiptOcr())`. Cases:

1. Success: `scan(file)` with OCR text `'SHOP\nTOTAL 12,50'` resolves `{ status: 'success', parsed }` with
   `parsed.amount` 12.5, hook `status` is `'success'`, `progress` is `0`, the product event fired once.
2. Error: promise rejects, result is `{ status: 'error' }`, status `'error'`, destructive `receipt.scanFailed` toast.
3. Cancelled: promise resolves `null`, result `{ status: 'idle' }`, status `'idle'`, no toast, no product event.
4. Status is `'loading'` while the promise is pending (use a deferred promise).
5. **The reset regression**: start run A (deferred), start run B (deferred), resolve A with `null`. Status must still be
   `'loading'`. Then resolve B with text, status becomes `'success'`. This is the case the old full-form hook failed.
6. `cancel()` during a run sets status `'idle'` immediately and calls the handle's `cancel`.
7. Unmount during a run calls the handle's `cancel`.
8. `announceFilled(0)` toasts `receipt.scanNoData`, `announceFilled(2)` toasts `receipt.scanSuccess`.

**Break-check** case 5: temporarily change `if (handle === handleRef.current)` to run the status update
unconditionally, see case 5 fail, put it back.

**Verify**: `bun run test -- src/pages/expenses/hooks/__tests__/useReceiptOcr.test.tsx` → all pass.

### Step 2: Move the quick-add fill rules into a pure util

Create `src/pages/expenses/utils/quickReceiptPrefill.ts` holding the rules of `prefill` from
`useQuickReceiptScan.ts:182-203`, but as a decision that returns values and leaves applying them to the caller:

```ts
import { toIsoDate, todayIso } from '@/constants/dates';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';

export type QuickPrefillDraft = {
  isAmountEmpty: boolean;
  name: string;
  date: string;
};

export type QuickPrefill = {
  amount: number | null;
  name: string | null;
  date: string | null;
};

export const decideQuickPrefill = (
  parsed: ParsedReceipt,
  draft: QuickPrefillDraft,
): QuickPrefill => {
  return {
    amount: decideAmountOrNull(parsed, draft),
    name: decideNameOrNull(parsed, draft),
    date: decideDateOrNull(parsed, draft),
  };
};
```

with three small `decide*OrNull` arrow helpers below it: amount when `null !== parsed.amount && draft.isAmountEmpty`,
name when `null !== parsed.merchant && '' === draft.name.trim()`, date when `null !== parsed.date`,
`draft.date === todayIso()` and `toIsoDate(parsed.date)` differs from `draft.date` (return the ISO string). Each helper
returns the value or `null`. No `let`, no ternaries.

Create `utils/__tests__/quickReceiptPrefill.test.ts` (model the style on `utils/__tests__/receiptParse.test.ts`).
Cases: fills all three on an empty draft; keeps a non-empty amount (`isAmountEmpty: false` gives `amount: null`);
keeps a typed name; keeps a date that is not today; skips a parsed date equal to today; returns all `null` for an empty
`ParsedReceipt`. **Break-check**: invert the `isAmountEmpty` condition, see the amount cases fail, restore.

**Verify**: `bun run test -- src/pages/expenses/utils/__tests__/quickReceiptPrefill.test.ts` → all pass.

### Step 3: Rewrite `useReceiptScan` on top of `useReceiptOcr`

In `hooks/useReceiptScan.ts` delete `isScanning`/`progress` state, `handleRef`, both cancel effects, the
`runReceiptOcr`/`resolveOcrLanguages`/`trackProductEvent`/`parseReceiptText` imports and the try/catch loop. Keep the
return shape exactly (`isScanning`, `progress`, `handleScan`, `handleCancel`) and the exported `UseReceiptScanReturn`
type. Target:

```ts
export const useReceiptScan = ({ form, receiptFile }: UseReceiptScanArgs) => {
  const { allow } = useProGate();
  const ocr = useReceiptOcr();
  const { cancel } = ocr;

  useEffect(() => {
    cancel();
  }, [receiptFile, cancel]);

  const handleScan = async () => {
    if (allow('receiptScan') && null !== receiptFile && 'loading' !== ocr.status) {
      const result = await ocr.scan(receiptFile);

      if ('success' === result.status) {
        ocr.announceFilled(prefillFields(form, result.parsed));
      }
    }
  };

  return {
    isScanning: 'loading' === ocr.status,
    progress: ocr.progress,
    handleScan,
    handleCancel: ocr.cancel,
  };
};
```

`allow(...)` must stay first so a free user always gets the upgrade dialog (the existing test "opens the upgrade dialog
for free users without starting a scan" pins it). Change `prefillFields(form, text: string)` to
`prefillFields(form, parsed: ParsedReceipt)` and delete its `const parsed = parseReceiptText(text);` line, nothing else
in that function or in `canFillDate` changes. Remove now unused imports (`useRef`, `useState`, `useTranslation`,
`useToast`) only if nothing else in the file uses them.

Update `hooks/__tests__/useReceiptScan.test.tsx` only where it breaks. Its mocks (`runReceiptOcr`, `useToast`,
subscription, upgrade dialog) still apply because `useReceiptOcr` calls the same modules. Add a case: after a
successful scan `result.current.scan.isScanning` is `false`.

**Verify**: `bun run test -- src/pages/expenses/hooks/__tests__/useReceiptScan.test.tsx src/pages/expenses/components/__tests__/ReceiptScanButton.test.tsx` → all pass.

### Step 4: Rewrite `useQuickReceiptScan` without setters

In `hooks/useQuickReceiptScan.ts`:

- Change `Params` to `{ isOpen: boolean; onPrefill: (parsed: ParsedReceipt) => number }`. `onPrefill` applies the
  receipt to the caller's state and returns how many fields it filled.
- Delete `targetRef`, the `isScanning`/`progress` state, `handleRef`, `scan`, the old `prefill`, `PrefillTarget`,
  the unmount-cancel effect and the `runReceiptOcr`/`trackProductEvent`/`parseReceiptText`/`todayIso`/`toIsoDate`
  imports. Keep `validate`, `buildReceiptOptions`, `openPicker`, the `wasOpen` render-phase block for `receiptFile`
  only (drop its `setIsScanning(false)` and `setProgress(0)` lines, `cancel()` now resets those), and the existing
  `handleChange` lines that read the file and call `validate`.
- Keep the latest `onPrefill` in a ref, the same way `usePullToRefresh.ts:69` does:
  `const prefillRef = useRef(onPrefill);` and `useEffect(() => { prefillRef.current = onPrefill; }, [onPrefill]);`.
  Reason for the ref: the OCR await outlives the render that started it, and the sheet must see what the user typed
  meanwhile.
- Close handling: `const ocr = useReceiptOcr(); const { cancel } = ocr;` and
  `useEffect(() => { if (false === isOpen) { cancel(); } }, [isOpen, cancel]);`.
- `handleChange` keeps `setReceiptFile(file)` and then calls a local helper:

```ts
  const scanReceipt = async (file: File) => {
    const result = await ocr.scan(file);

    if ('success' === result.status) {
      ocr.announceFilled(prefillRef.current(result.parsed));
    }
  };
```

- Return the same keys as today: `receiptFile`, `isScanning: 'loading' === ocr.status`, `progress: ocr.progress`,
  `receiptOptions`, `openPicker`, `handleChange`, `cancel: ocr.cancel`.

Update `hooks/__tests__/useQuickReceiptScan.test.tsx`: the harness passes `onPrefill` (a `vi.fn` returning a count)
instead of the three setters and three values. Port the existing cases:

- "attaches a valid image and fills empty quick-add fields" becomes: `onPrefill` called once with a parsed receipt whose
  `amount` is 12.5 and `merchant` is `'SHOP'`, `receiptOptions` still equals the `{ receiptFile, ... }` object.
- "does not overwrite a value entered while OCR is running" becomes: start a scan with `onPrefill` A, `rerender` with a
  new `onPrefill` B, resolve OCR, expect B called once and A never called. This pins the latest-callback ref.
- Keep "gates camera access for free users", "rejects unsupported files", and the close test (mock `cancel` called,
  `receiptFile` is `null`, add `isScanning` is `false` right after the rerender).
- New: picking a second file while the first scan is pending leaves `isScanning` `true` until the second finishes
  (this is the guarded-reset behaviour through the quick hook).

**Break-check** the ref case: replace `prefillRef.current(...)` with `onPrefill(...)`, see the "latest callback" case
fail, restore.

**Verify**: `bun run test -- src/pages/expenses/hooks/__tests__/useQuickReceiptScan.test.tsx src/pages/expenses/components/__tests__/QuickReceiptScanAction.test.tsx` → all pass.

### Step 5: Wire the sheet

In `components/QuickAddSheet.tsx` replace the `useQuickReceiptScan({...})` call (lines 43-51) with:

```tsx
  const receiptScan = useQuickReceiptScan({
    isOpen: open,
    onPrefill: (parsed) => fillDraftFromReceipt(parsed, draft),
  });
```

and add below the component (next to the existing `type Draft = ReturnType<typeof useQuickAddDraft>;`):

```tsx
const fillDraftFromReceipt = (parsed: ParsedReceipt, draft: Draft): number => {
  const fill = decideQuickPrefill(parsed, {
    isAmountEmpty: draft.pad.isEmpty,
    name: draft.name,
    date: draft.date,
  });
  const filled = [fill.amount, fill.name, fill.date].filter(
    (value) => null !== value,
  );

  if (null !== fill.amount) {
    draft.pad.setAmount(fill.amount);
  }
  if (null !== fill.name) {
    draft.setName(fill.name);
  }
  if (null !== fill.date) {
    draft.setDate(fill.date);
  }

  return filled.length;
};
```

Add the imports (`decideQuickPrefill` from `@/pages/expenses/utils/quickReceiptPrefill`, type `ParsedReceipt` from
`@/pages/expenses/utils/receiptParse`). `QuickAddSheet.test.tsx` already mocks `useQuickReceiptScan` and ignores its
arguments, so it keeps passing. Optional but recommended: make that mock capture its argument and add one case that
calls the captured `onPrefill` with `{ amount: 12.5, merchant: 'SHOP', date: null }` inside `act` and expects the
slab to show the filled amount and the name input to show `SHOP`. Break-check by returning early from
`fillDraftFromReceipt`.

**Verify**: `bun run test -- src/pages/expenses` → all pass.

### Step 6: Full gates

Format only changed files: `bunx prettier --write` on every file in scope you touched or created.

**Verify** (each must pass): `bun run typecheck` → exit 0. `bun run lint` → exit 0, 0 warnings (watch for
`react-hooks/set-state-in-effect` on the two caller effects, see STOP). `bun run test` → all pass.
`bun run format:check` → exit 0. `npm run knip` and `npm run knip:production` → no findings (nothing exported but used).
`~/.agents/house-style/bin/house-lint` → no findings on new lines.

## Test plan

- New: `useReceiptOcr.test.tsx` (8 cases incl. the superseded-run regression), `quickReceiptPrefill.test.ts`
  (6 cases), updated `useQuickReceiptScan.test.tsx` (latest-callback ref, superseded scan), one added
  `useReceiptScan` case, optional `QuickAddSheet` wiring case.
- Existing tests to model after: `hooks/__tests__/useReceiptScan.test.tsx` (mock setup for OCR, toast and Pro gate).
- Every new test is break-checked as named in the steps, a test that passes against broken code is worse than none.
- Manual (the owner, once, on a device or desktop browser as a Pro user): Quick Add, tap scan, pick a receipt, watch the
  progress, confirm fields fill and the toast shows. Close the sheet mid-scan, reopen, confirm it is idle. Full form:
  attach a receipt, scan, change the image mid-scan, confirm the scan stops. Not blocking for the executor.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, `bun run lint` exits 0 with 0 warnings
- [ ] `bun run test` passes, the new cases exist and were break-checked
- [ ] `grep -n "setAmount\|setDate\|setName\|targetRef" src/pages/expenses/hooks/useQuickReceiptScan.ts` prints nothing
- [ ] `grep -rn "runReceiptOcr" src --include=*.ts --include=*.tsx` shows only `utils/ocr.ts`, `useReceiptOcr.ts` and tests
- [ ] `git diff --stat -- src/pages/expenses/utils/ocr.ts package.json bun.lock` is empty
- [ ] `bun run format:check`, `npm run knip`, `npm run knip:production` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths plus the owner's pre-existing edits, nothing committed
      (`git log -1 --format=%h` is still `9e2e4aa`)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- `react-hooks/set-state-in-effect` flags `useEffect(() => { cancel(); }, ...)` in either caller. Do not add an
  `eslint-disable` (inline config is ignored anyway). Report it, the fallback is to drop `cancel`'s state reset and let
  the settling run reset the status, which the owner must approve.
- A change to `utils/ocr.ts`, the vite plugin or the Tesseract version seems necessary.
- An existing test outside `src/pages/expenses` fails.
- Keeping the return shapes of `useReceiptScan` and `useQuickReceiptScan` turns out to be impossible without editing
  a component outside scope.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- The toast text for a scan with nothing to fill and for a failure lives only in `useReceiptOcr` now.
- `QuickAddSheet.tsx` is 236 lines with the helper added, still one component under the 150-line function cap. If the
  sheet grows again, move `fillDraftFromReceipt` next to `decideQuickPrefill`.
- The full form still passes the whole `form` object into `useReceiptScan`. That is a react-hook-form handle, not a
  setter, and was left alone on purpose.
- The Pro gate stays in each caller: the full form gates at scan time, Quick Add gates when the picker opens, before a
  file exists. Moving it into `useReceiptOcr` would double-gate Quick Add.
- A reviewer should read case 5 of `useReceiptOcr.test.tsx` first, it is the behaviour the old full-form hook got wrong.
