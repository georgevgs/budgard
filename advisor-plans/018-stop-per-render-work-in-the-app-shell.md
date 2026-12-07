# Plan 018: Tab switches and app resumes stop redoing work whose inputs did not change

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 4c6ef7e -- src/common/components/routing src/constants/utils.ts src/common/hooks/useSpendingInsights.ts src/common/hooks/useCurrentDate.ts src/constants/__tests__/utils.test.ts src/common/hooks/__tests__`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `4c6ef7e`, 2026-12-07

## Why this matters

Five independent spots do work on every navigation or app resume even when nothing they depend on changed. The
worst one reads and parses the whole localStorage data snapshot, 12 months of transactions (about 600 KB of JSON for
the heaviest account today), on every render of the authenticated layout, so on every tab switch. The others make
every visited tab re-render on each navigation, rebuild an `Intl.NumberFormat` for every amount on screen, defeat
the memo behind Today's insights, and invalidate every date-keyed memo in all mounted tabs whenever the app comes
back to the foreground. Each fix is a few lines, keeps behaviour identical, and is covered by existing or new
unit tests.

## Current state

1. `src/common/components/routing/hooks/useProductMetrics.ts:16`. `useRef(initial)` evaluates its argument on every
   render, and `hasDataSnapshot` does `localStorage.getItem` + `JSON.parse` + validation
   (`src/constants/dataCache.ts:126-128`). The host `AuthenticatedLayout` re-renders on every navigation.

```ts
  const hadSnapshot = useRef(hasDataSnapshot(userId));
  ...
      loadKind: resolveLoadKind(hadSnapshot.current),   // line 50
```

2. `src/common/components/routing/MainTabsLayout.tsx:15-52`. It reads `useLocation()` and creates new
   `<TodayView />`, `<ActivityView />`, `<PlanView />`, `<AnalyticsView />` elements (and their loading fallbacks)
   on every render. Visited tabs stay mounted (hidden), so every navigation re-renders every visited tab. React skips
   re-rendering a child whose element object is the same as last time, which is what hoisting the elements gives.

```tsx
export const MainTabsLayout = () => {
  const { pathname } = useLocation();
  ...
      {renderTab(
        '/today',
        pathname,
        visited,
        <TransactionsLoading />,
        <TodayView />,
      )}
```

3. `src/constants/utils.ts:12-23`. `toLocaleString` builds a new number formatter per call. It formats every amount
   on screen (about 37 files import it).

```ts
export const formatCurrency = (
  amount: number,
  currencyCode: string = 'EUR',
): string => {
  const decimals = getCurrencyDecimals(currencyCode);
  const formatted = amount.toLocaleString('de-DE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return formatted + getCurrencySymbol(currencyCode);
};
```

   `amount.toLocaleString(locale, options)` is specified as `new Intl.NumberFormat(locale, options).format(amount)`,
   so a cached formatter gives byte-identical output. Precedent: `src/constants/proPlans.ts:30` already uses
   `new Intl.NumberFormat`.

4. `src/common/hooks/useSpendingInsights.ts`. Its only caller, `src/pages/today/hooks/useTodayGuidance.ts:122-131`,
   passes `monthComparison: { thisMonthAmount: model.spentThisMonth }`, a new object every render. The hook lists
   `monthComparison` in its `useMemo` dependencies (around line 101), so the memo (weekly anomalies over 13 weeks of
   rows, month pace) recomputes on every TodayView render.

5. `src/common/hooks/useCurrentDate.ts:14-21`. On every `visibilitychange` to visible it sets a new `Date`, even
   within the same day and greeting band. Nine call sites key memos on it, so every resume recomputes Trends, Today
   guidance, the Activity filter and the Plan timeline. The hook's own comment states that only greeting boundaries
   (12:00, 18:00) and midnight matter, and its timer already refreshes only at those boundaries.

```ts
export const useCurrentDate = (): Date => {
  const [currentDate, setCurrentDate] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setCurrentDate(new Date());
```

   `AFTERNOON_HOUR = 12` and `EVENING_HOUR = 18` are module constants in the same file.

Tests that exist: `src/common/components/routing/hooks/__tests__/useProductMetrics.test.ts`,
`src/constants/__tests__/utils.test.ts` (`describe('formatCurrency')`),
`src/common/hooks/__tests__/useSpendingInsights.test.ts`, `src/common/hooks/__tests__/useCurrentDate.test.ts`
(fake timers, `vi.setSystemTime`, `renderHook`).

## House rules for this change

- No ternaries, no optional chaining, no `let`, no truthy checks on nullable values: `undefined !== cached`.
- Yoda on non-boolean comparisons where one side is a literal or constant.
- No early returns to split real branches: write `if/else`. Blank line before `return` when statements precede it.
- Hoist static JSX out of the component.
- Hooks return values, never take a setter. Lazy initial state `useState(() => init)` for expensive initializers.
- Comments only for a library quirk or non-obvious constraint, short plain sentences, no dashes.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | 0 errors, 0 warnings |
| Narrow tests | `npx vitest run src/common/components/routing src/constants/__tests__/utils.test.ts src/common/hooks/__tests__/useSpendingInsights.test.ts src/common/hooks/__tests__/useCurrentDate.test.ts` | all pass |
| All tests | `npm run test` | all pass |
| Format check | `npx prettier --check <changed files>` | no warnings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify):
- `src/common/components/routing/hooks/useProductMetrics.ts`
- `src/common/components/routing/MainTabsLayout.tsx`
- `src/constants/utils.ts` (`formatCurrency` only)
- `src/common/hooks/useSpendingInsights.ts`
- `src/common/hooks/useCurrentDate.ts`
- `src/constants/__tests__/utils.test.ts`, `src/common/hooks/__tests__/useCurrentDate.test.ts`,
  `src/common/hooks/__tests__/useSpendingInsights.test.ts`,
  `src/common/components/routing/hooks/__tests__/useProductMetrics.test.ts` (add cases only)

**Out of scope** (do not touch, even though they look related):
- `src/constants/dataCache.ts` and the boot-time snapshot reads in `useDataLayer.ts`, `dataSession.ts`,
  `dataOptional.ts`. Deduplicating those is a separate change.
- `useTodayGuidance.ts`: fix the dependency inside `useSpendingInsights`, not at the call site.
- `ActivityTransactionRow`, `SwipeableRow`, `useActivityFeed`: memoizing Activity rows is a separate, measured
  change.
- `getCurrencySymbol` / `getCurrencyDecimals` in `currencies.ts`.

## Steps

### Step 1: Read the snapshot once per mount in `useProductMetrics`

Replace line 16 with `const [hadSnapshot] = useState(() => hasDataSnapshot(userId));` and line 50's
`hadSnapshot.current` with `hadSnapshot`. Add `useState` to the React import, and drop `useRef` only if nothing else
in the file still uses it (other refs do, so it likely stays).

Add a test case in `useProductMetrics.test.ts`: the file already mocks `@/constants/dataCache` with a `cache` object
(line 10), so assert on its `hasDataSnapshot` mock. Render the hook, call
`rerender()` three times, expect the spy to have been called once. Break-check: put the `useRef` form back
temporarily, see the case fail, restore.

**Verify**: `npx vitest run src/common/components/routing` → all pass.

### Step 2: Hoist the tab elements in `MainTabsLayout`

Above `export const MainTabsLayout`, add module-level constants for the four views and four fallbacks, for example:

```tsx
const TODAY_TAB = <TodayView />;
const ACTIVITY_TAB = <ActivityView />;
const PLAN_TAB = <PlanView />;
const TRENDS_TAB = <AnalyticsView />;
const TRANSACTIONS_FALLBACK = <TransactionsLoading />;
const RECURRING_FALLBACK = <RecurringLoading />;
const ANALYTICS_FALLBACK = <AnalyticsLoading />;
```

Pass them to `renderTab` in place of the inline JSX. Change nothing else. (`renderTab` is existing code. Leave its
name and shape alone, the house rules apply to new lines.)

**Verify**: `npm run typecheck` → exit 0, `npm run lint` → 0 errors, 0 warnings.

### Step 3: Cache the number formatter in `formatCurrency`

In `src/constants/utils.ts`, add below `formatCurrency` (helpers go below their user):

```ts
const amountFormatters = new Map<number, Intl.NumberFormat>();

const getAmountFormatter = (decimals: number): Intl.NumberFormat => {
  const cached = amountFormatters.get(decimals);
  if (undefined !== cached) {
    return cached;
  } else {
    const formatter = new Intl.NumberFormat('de-DE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    amountFormatters.set(decimals, formatter);

    return formatter;
  }
};
```

and in `formatCurrency` replace the `toLocaleString` call with
`const formatted = getAmountFormatter(decimals).format(amount);`. Because `const` arrow functions are not hoisted,
`getAmountFormatter` is only called at runtime after module evaluation, which is fine.

Add cases to `describe('formatCurrency')`: a negative amount (`formatCurrency(-1234.5)` → `'-1.234,50€'`) and the
zero-decimal yen (`formatCurrency(1250, 'JPY')` → `'1.250¥'`, JPY has `decimals: 0` in
`src/constants/currencies.ts:15`). Run the cases against the old code first so they pin current output, then apply
the change.

**Verify**: `npx vitest run src/constants/__tests__/utils.test.ts` → all pass, old and new cases.

### Step 4: Depend on the number, not the object, in `useSpendingInsights`

Inside `useSpendingInsights`, after the destructuring, add `const thisMonthAmount = monthComparison.thisMonthAmount;`.
Inside the `useMemo` callback use `thisMonthAmount` where it reads `monthComparison.thisMonthAmount`, and in the
dependency array replace `monthComparison` with `thisMonthAmount`. The hook's parameter type stays the same, so the
caller and existing tests do not change.

Add a case in `useSpendingInsights.test.ts`: render with `renderHook((props) => useSpendingInsights(props), {
initialProps })`, `rerender` with a new `monthComparison` object holding the same number, and expect
`result.current` to be the same array reference (`toBe`). Break-check by restoring `monthComparison` in the deps.

**Verify**: `npx vitest run src/common/hooks/__tests__/useSpendingInsights.test.ts` → all pass, and
`npm run lint` → 0 warnings (react-hooks rules accept the local constant as a dependency).

### Step 5: Keep the same `Date` within a day and greeting band

In `src/common/hooks/useCurrentDate.ts` change `refresh` to
`const refresh = () => setCurrentDate((previous) => pickCurrentDate(previous, new Date()));` and add below the
existing exports:

```ts
const pickCurrentDate = (previous: Date, now: Date): Date => {
  if (isSameDayAndBand(previous, now)) {
    return previous;
  } else {
    return now;
  }
};

const isSameDayAndBand = (first: Date, second: Date): boolean => {
  return (
    first.toDateString() === second.toDateString() &&
    getGreetingBand(first) === getGreetingBand(second)
  );
};

const getGreetingBand = (date: Date): number => {
  const hour = date.getHours();
  if (hour < AFTERNOON_HOUR) {
    return 0;
  } else if (hour < EVENING_HOUR) {
    return 1;
  } else {
    return 2;
  }
};
```

Returning `previous` makes React skip the update, and the effect keyed on `currentDate` keeps its existing timer.

Add a case to `useCurrentDate.test.ts`: set the time to 10:00, render, keep `const first = result.current`, move the
system time to 10:30 the same day, dispatch `visibilitychange`, expect `result.current` to `toBe(first)`. The three
existing cases (greeting boundary, midnight, next-day foreground) must still pass unchanged. Break-check by making
`pickCurrentDate` always return `now`.

**Verify**: `npx vitest run src/common/hooks/__tests__/useCurrentDate.test.ts` → all pass, 4 hook cases plus the
`getNextRefreshDelay` case.

## Test plan

- New cases: one per step except Step 2 (covered by typecheck and the full suite), each break-checked.
- Full suite: `npm run test` → all pass.

## Done criteria

All must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm run lint` reports 0 errors and 0 warnings
- [ ] `npm run test` passes, including the 4 new cases
- [ ] `npx prettier --check` clean on every changed file
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- An existing `formatCurrency` case changes output after Step 3.
- A caller of `useCurrentDate` turns out to need a fresh time within a band (for example a "minutes ago" label).
  Search with `grep -rn "useCurrentDate()" src` and read each use before Step 5. If one does, stop and report it.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- Step 2 only helps tabs that do not subscribe to the router themselves. `ActivityView` reads `useLocation` and
  `useSearchParams`, so it still re-renders on navigation. Memoizing its rows is the follow-up, and it should be
  measured with the React Profiler on a phone first.
- Turning on the React Compiler would cover Steps 2 and 4 automatically. That is a larger decision, listed in the
  README's direction notes.
- Left out: the three boot-time snapshot parses (`useDataLayer.ts:46`, `dataSession.ts:57`, `dataOptional.ts:84`).
  They run once per boot, not per navigation.
