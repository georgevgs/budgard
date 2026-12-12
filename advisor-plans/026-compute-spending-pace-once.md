# Plan 026: Today computes spending pace once, so the status chip and the pace insight never disagree

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/pages/today src/common/hooks/useSpendingInsights.ts src/common/hooks/__tests__/useSpendingInsights.test.ts src/common/components/common/InsightIcon.tsx`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: advisor-plans/020-remove-feature-cut-leftovers.md (it trims `useMonthlyPosition`'s return to `{ position }` and removes unused `today.*` locale keys; run 020 first so this plan's excerpts and locale check are against its result)
- **Category**: bug
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

The Today screen judges "how fast am I spending" in two places with two thresholds. The status chip turns "Watch the
pace" only when everyday spending runs more than 8 points ahead of the month, while the pace insight below it says
"Used X% of your everyday budget but only Y% through the month" (a warning) from 5 points ahead. For a user who is 5 to
8 points ahead, the screen shows the chip "On track" and the warning insight at once. After this plan the pace is
computed once, one named constant decides "ahead", and both the chip and the insight read the result. No user-visible
copy changes, only the 5-to-8 band stops contradicting itself.

## Current state

Files:

- `src/pages/today/hooks/useTodayGuidance.ts`: builds Today's model and the status chip. Status logic lines 229-247.
- `src/common/hooks/useSpendingInsights.ts`: builds the insight list. Pace logic lines 110-139 (`buildMonthPace`) and
  235-295 (`spendingPaceInsight`, `paceInsightOrNull`).
- `src/pages/today/TodayView.tsx:19-20`: `const now = useCurrentDate(); const guidance = useTodayGuidance(optimisticExpenses, now);`
  The hook inside `useSpendingInsights` also calls `useCurrentDate()`, so both see the same `now`.

The status threshold (`useTodayGuidance.ts:229-247`):

```ts
const resolveStatus = (input: StatusInput): TodayStatus => {
  if (input.monthlyBudget === null) { return 'noBudget'; }
  if (input.safeToSpend !== null && input.safeToSpend < 0) { return 'tight'; }
  if (input.everydayBudget === null || input.everydayBudget <= 0) { return 'comfortable'; }
  if (input.everydayProgress > input.timeProgress + 8) { return 'watchful'; }

  return 'comfortable';
};
```

The insight threshold (`useSpendingInsights.ts:266-295`):

```ts
  const difference = budgetProgress - timeProgress;
  if (5 <= difference) {
    return { id: 'spendingPace', icon: Gauge, text: t('analytics.insights.spendingPaceAhead', percents), variant: 'warning' };
  } else if (difference <= -5 && false === isOverPlan) {
    return { id: 'spendingPace', icon: Gauge, text: t('analytics.insights.spendingPaceBehind', percents), variant: 'positive' };
  } else {
    return null;
  }
```

Both measure the same thing. `everydayProgress` in the guidance and `(everydaySpent / everydayBudget) * 100` in the
insight are both "everyday spending as a percent of (monthly budget minus recurring spent minus upcoming recurring)".
Both `timeProgress` values are `day / daysInMonth * 100`. The guidance computes them inline at
`useTodayGuidance.ts:51-81` (`recurringSpentThisMonth`, `everydaySpent`, `everydayBudget`, `everydayProgress`,
`timeProgress`) and the insight recomputes them from raw expenses in `buildMonthPace`.

Copy (`src/locales/en/translation.json:66-71`): chip `today.chip.comfortable` = "On track", `today.chip.watchful` =
"Watch the pace". Insight (`:800-801`) `spendingPaceAhead` = "Used {{budgetPercent}}% of your everyday budget but only
{{timePercent}}% through the month", `spendingPaceBehind` = "... {{timePercent}}% of the month gone — on track".
The Greek keys have the same names in `src/locales/el/translation.json`. **No copy changes in this plan.**

### Which threshold is right

This is a product call, nothing in the repo settles it:

- `docs/` has no threshold, `grep -rn -i "pace\|watchful" docs` finds nothing about it.
- Both numbers entered in the same commit (`d30b4ce`, 2026-08-07, "new design"), with no rationale.
- Tests only use far-from-boundary values (guidance: 50% vs 32%; insights: 80% vs 48%, 10% vs 48%).
- The chip is the louder signal (it sits on the slab, the screen's one answer), and the house UI rule says over/under
  states are stated, not shouted. Warning at +5 on a chip that says "On track" is the part that reads wrong.

So this plan takes the **status threshold, +8, strictly greater than** (the current `>`), as the default for "ahead".
The "behind" praise keeps its current -5 (inclusive, `<=`), it never conflicted with the chip. Record the +8 versus +5
choice as an owner question (see Maintenance notes). It is one constant to change.

Other facts about the two signals, kept as they are:

- The insight only appears from day 7 of the month and when everyday spending is above 0 (`MIN_DAYS_FOR_TRENDS = 7`,
  `0 < everydaySpent`). The chip has no such gate. These are display gates of the insight, they stay in the insight.
- The "behind" praise is hidden when the month is past its plan (`isOverPlan`, safe-to-spend below 0). Keep.
- When fixed costs consume the whole budget (`everydayBudget <= 0`) there is no pace: chip stays "comfortable", insight
  is absent. Keep.

### Who uses `useSpendingInsights`

Verified with `grep -rn "useSpendingInsights" src e2e docs knip.jsonc`: only Today. Importers are
`pages/today/hooks/useTodayGuidance.ts` (the hook), `pages/today/components/TodayGrid.tsx` and
`pages/today/components/tiles/InsightTile.tsx` (the `Insight` type), `common/components/common/InsightIcon.tsx` (the
`Insight` type, itself only used by `InsightTile`), plus two tests. The hook moves to `src/pages/today/hooks/`.
`InsightIcon` must not import from a page, so it takes the icon type directly (`LucideIcon`).

### Conventions to match

- `pages/today/utils/upcomingBills.ts` with `pages/today/utils/__tests__/` is the sibling pattern for a pure Today helper.
- Existing test style: `pages/today/hooks/__tests__/useTodayGuidance.test.ts` (fake timers, `atDay`, mocked
  `DataContext`) and `common/hooks/__tests__/useSpendingInsights.test.ts` (`render` helper, mocked `react-i18next`).

## House rules for this change

- No ternaries, no `?.`, no `let`, no `&&` in JSX. Yoda on non-boolean comparisons (`null !== value`,
  `'ahead' === pace.band`). Explicit null checks, positive checks, `if/else` instead of early returns, blank line
  before `return`.
- Functions returning `T | null` end in `OrNull`. A "get/derive" function returns the value, the caller gates.
- Imports use the `@/` alias, never cross-directory relative paths. Named exports for utils and hooks.
- Data down: guidance computes `pace` once and passes it to the insights hook, the insights hook does not recompute it.
- Comments only for a non-obvious constraint, short plain sentences, no dashes. Keep the existing explanatory comments
  you move (the "Pace is measured on everyday spending only" block), they carry real domain reasoning.
- Float care: percentages are computed as `(value * 100) / total`, not `(value / total) * 100`, so boundary tests land
  on exact numbers (`550 * 100 / 1000 = 55`, whereas `0.55 * 100 = 55.00000000000001`).

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Narrow tests | `bun run test -- src/pages/today` | all pass |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| All tests | `bun run test` | all pass (baseline 1,743/1,743, plus the new cases) |
| Format | `bunx prettier --write <changed files>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify, create or move):

- `src/pages/today/utils/spendingPace.ts` (create)
- `src/pages/today/utils/__tests__/spendingPace.test.ts` (create)
- `src/pages/today/hooks/useTodayGuidance.ts`
- `src/pages/today/hooks/useSpendingInsights.ts` (moved from `src/common/hooks/useSpendingInsights.ts`, then edited)
- `src/pages/today/hooks/__tests__/useSpendingInsights.test.ts` (moved from `src/common/hooks/__tests__/`, then edited)
- `src/pages/today/hooks/__tests__/useTodayGuidance.test.ts` (one mock path)
- `src/pages/today/hooks/__tests__/useTodayGuidancePace.test.ts` (create)
- `src/pages/today/components/TodayGrid.tsx` and `src/pages/today/components/tiles/InsightTile.tsx` (import path only)
- `src/common/components/common/InsightIcon.tsx` (prop type only)

**Out of scope** (do not touch, even though they look related):

- Locale files: no copy changes. `SafeToSpendTile.tsx`, the chip colours, the slab tick.
- `useMonthlyPosition`, `buildWeeklyAnomalies`, `dailyBudgetRemainingInsight`, `monthProjectionInsight`, `projectMonthEnd`.
- Moving `InsightIcon` itself into `pages/today` (it is only used by Today, but that is a separate move). Name it in
  the report as a leftover.
- The "behind" threshold, the day-7 gate and the `isOverPlan` rule.

## Steps

### Step 1: Create the pace module

Create `src/pages/today/utils/spendingPace.ts`. It owns the arithmetic and the one named threshold. Shape:

```ts
import { getDaysInMonth } from 'date-fns';
import { sumAmounts } from '@/constants/money';
import { countsAsEverydaySpending, sumSpending } from '@/constants/spending';
import type { Expense } from '@/types/Expense';

// Points of the month's everyday budget used beyond the share of the month gone.
const PACE_AHEAD_POINTS = 8;
const PACE_BEHIND_POINTS = 5;

type PaceBand = 'ahead' | 'even' | 'behind';

export type SpendingPace = {
  everydaySpent: number;
  everydayBudget: number | null;
  everydayProgress: number;
  timeProgress: number;
  band: PaceBand;
};

type PaceInput = {
  monthExpenses: Expense[];
  savingsCategoryIds: ReadonlySet<string>;
  monthlyBudget: number | null;
  upcomingThisMonth: number;
  now: Date;
};

export const computeSpendingPace = (input: PaceInput): SpendingPace => { ... };
```

Move the arithmetic out of `useTodayGuidance.ts` (lines 59-81 and the helpers `sumEverydaySpending`,
`computeBudgetProgress`, `computeEverydayBudget`, lines 145-155 and 196-219) into this file, keeping the long
"Pace is measured on everyday spending only" comment above `computeSpendingPace`:

- `everydaySpent` = `sumAmounts` of `monthExpenses` filtered by `countsAsEverydaySpending(expense, savingsCategoryIds)`.
- `recurringSpent` (internal, not exported in the type) = `sumSpending` of the month rows whose
  `recurring_expense_id` is neither `null` nor `undefined`.
- `everydayBudget` = `computeEverydayBudgetOrNull(monthlyBudget, recurringSpent + upcomingThisMonth)`: `null` when
  `monthlyBudget` is `null`, else `monthlyBudget - fixedCosts`.
- `timeProgress` = `(now.getDate() * 100) / getDaysInMonth(now)`.
- `everydayProgress` = `0` when `everydayBudget` is `null` or `<= 0`, else `(everydaySpent * 100) / everydayBudget`.
- `band` = `'even'` when `everydayBudget` is `null` or `<= 0` (fixed costs eat the budget, there is no everyday pace).
  Otherwise `difference = everydayProgress - timeProgress`: `'ahead'` when `PACE_AHEAD_POINTS < difference`,
  `'behind'` when `difference <= -PACE_BEHIND_POINTS`, else `'even'`. Write it as small named arrow helpers
  (`decideBand`, `classifyDifference`) with `if / else if / else`, no `let`, no ternary.

Create `src/pages/today/utils/__tests__/spendingPace.test.ts`. Use June 2026 (30 days), `now = new Date(2026, 5, 15)`
so `timeProgress` is exactly `50`, a `monthlyBudget` of `1000`, no recurring rows, `savingsCategoryIds = new Set()`.
A `row(amount)` helper builds one `Expense` dated `2026-06-10` (copy the `spend` helper shape from
`useTodayGuidance.test.ts`). Cases, asserting `band` and, where noted, `everydayProgress`:

| everyday spent | progress | difference | expected band |
| --- | --- | --- | --- |
| 550 | 55 | +5 | `even` (this is the old insight threshold, now not "ahead") |
| 570 | 57 | +7 | `even` |
| 580 | 58 | +8 | `even` (strictly greater than 8) |
| 581 | 58.1 | +8.1 | `ahead` |
| 450 | 45 | -5 | `behind` |
| 451 | 45.1 | -4.9 | `even` |

Plus: a recurring row of 600 on the 1st with upcoming 0 gives `everydayBudget` 400 and does not count in
`everydaySpent`; a savings-category row is excluded from `everydaySpent`; `monthlyBudget: null` gives
`everydayBudget: null` and `band: 'even'`; fixed costs equal to the budget give `band: 'even'` and
`everydayProgress: 0`.

**Break-check**: change `PACE_AHEAD_POINTS` to `5`, the +5 and +7 cases must fail, restore. Change
`PACE_AHEAD_POINTS < difference` to `<=`, the +8 case must fail, restore.

**Verify**: `bun run test -- src/pages/today/utils/__tests__/spendingPace.test.ts` → all pass.

### Step 2: Use it in `useTodayGuidance`

In `src/pages/today/hooks/useTodayGuidance.ts`:

- Inside the `useMemo`, replace the inline pace block with
  `const pace = computeSpendingPace({ monthExpenses, savingsCategoryIds, monthlyBudget, upcomingThisMonth, now });`
  (keep `savingsCategoryIds` for `computeTypicalDayOrNull`), and delete `recurringSpentThisMonth`, `everydaySpent`,
  `everydayBudget`, `everydayProgress`, `timeProgress` locals plus the now unused helpers `sumEverydaySpending`,
  `computeBudgetProgress`, `computeEverydayBudget` and imports they leave unused (`sumAmounts`,
  `countsAsEverydaySpending` stays only if still used by `computeTypicalDayOrNull`, it is).
- `resolveStatus` takes `{ monthlyBudget, safeToSpend, pace }` and becomes: `null === monthlyBudget` gives
  `'noBudget'`, `null !== safeToSpend && safeToSpend < 0` gives `'tight'`, `'ahead' === pace.band` gives `'watchful'`,
  otherwise `'comfortable'`. Update `StatusInput` and drop the "Fixed costs already consume the budget" comment from
  it, that reasoning now lives in `spendingPace.ts` (keep it there as one short sentence on the `'even'` branch).
- The returned model gains `pace` and keeps `timeProgress: pace.timeProgress` (the slab tick reads it).
- Destructure `pace` out of the model next to `upcomingThisMonth` so it is not spread into the returned guidance:
  `const { upcomingThisMonth, pace, ...today } = model;` and pass `pace` to `useSpendingInsights` (Step 3 changes its
  params). Remove the `monthlyBudget` argument from that call.

**Verify**: `bun run test -- src/pages/today/hooks/__tests__/useTodayGuidance.test.ts` → all pass unchanged (status
outcomes are the same, `'watchful'` is still `> +8`). The `vi.mock('@/common/hooks/useSpendingInsights', ...)` line in
that test still points at the old path and the hook import now points at the new one, fix that in Step 3.

### Step 3: Move `useSpendingInsights` and feed it the pace

1. Move the files without staging them: `mv src/common/hooks/useSpendingInsights.ts src/pages/today/hooks/useSpendingInsights.ts`
   and `mv src/common/hooks/__tests__/useSpendingInsights.test.ts src/pages/today/hooks/__tests__/useSpendingInsights.test.ts`.
2. Update every importer to `@/pages/today/hooks/useSpendingInsights`: `useTodayGuidance.ts:9`, `TodayGrid.tsx:7`,
   `InsightTile.tsx:2`, the moved test, and the `vi.mock` path in `useTodayGuidance.test.ts:23`.
3. `InsightIcon.tsx`: replace `import type { Insight } from '@/common/hooks/useSpendingInsights'` with
   `import type { LucideIcon } from 'lucide-react'` and type the prop as `icon: LucideIcon`. Nothing else in that file.
4. In the moved hook:
   - `SpendingInsightsParams`: remove `monthlyBudget`, add `pace: SpendingPace` (import the type from
     `@/pages/today/utils/spendingPace`). Update the destructuring and the `useMemo` dependency list (`pace` replaces
     `monthlyBudget`). `pace` is created inside guidance's memo so its identity is stable between recomputes, which keeps
     the plan-018 memo behaviour (the existing "keeps the same insights while only the comparison object changes" test).
   - Delete `buildMonthPace` and the imports it alone used (`format`, `sumAmounts`, `buildSavingsCategoryIds`,
     `countsAsEverydaySpending`, `sumSpending`, `Category` only if `categories` is still used by anomalies, it is).
   - `spendingPaceInsight` takes `{ pace, isOverPlan, dayOfMonth, t }`. It is measurable when
     `null !== pace.everydayBudget && 0 < pace.everydayBudget && MIN_DAYS_FOR_TRENDS <= dayOfMonth && 0 < pace.everydaySpent`.
     Keep its explanatory comment.
   - `paceInsightOrNull(pace, isOverPlan, t)`: `percents` from `Math.round(pace.everydayProgress)` and
     `Math.round(pace.timeProgress)`. Return the "ahead" warning when `'ahead' === pace.band`, the "behind" praise when
     `'behind' === pace.band && false === isOverPlan`, else `null`. No numeric thresholds remain in this file.
   - `monthProjectionInsight` receives `everydaySpent: pace.everydaySpent`.
5. In the moved test, change the `render` helper so the old override keys still drive it: it keeps accepting
   `monthlyBudget`, builds `pace` with `computeSpendingPace` from the same `expenses`, `categories`, `upcomingThisMonth`
   and `new Date()` (month rows filtered with `format(now, 'yyyy-MM')`), and passes `pace` plus the other params to the
   hook. Existing cases then keep their meaning. Update the typed `initialProps` in the last test the same way.
   Adjust only if a case breaks. Add two cases: a month where everyday progress is 6 points ahead yields **no**
   `spendingPace` insight (the old code returned an "ahead" warning), and 9 points ahead yields the warning with
   `variant: 'warning'`. Use `vi.setSystemTime(new Date('2026-06-15T12:00:00'))` for those two and a budget of 1000 so
   the numbers are exact (560 and 590).

**Verify**: `bun run test -- src/pages/today` → all pass. `grep -rn "common/hooks/useSpendingInsights" src` → no output.

### Step 4: Pin the agreement between chip and insight

Create `src/pages/today/hooks/__tests__/useTodayGuidancePace.test.ts`. It must not mock `useSpendingInsights`. Copy the
`DataContext` mock and the `spend` helper from `useTodayGuidance.test.ts` (budget 1000, no recurring), add the
`react-i18next` mock from `useSpendingInsights.test.ts`, fake timers, `vi.setSystemTime(new Date('2026-06-15T12:00:00'))`
and render `useTodayGuidance(expenses, new Date())`. The expenses are one row dated `2026-06-10` of 560, 580 or 590:

- 560 (6 points ahead): `status` is `'comfortable'` **and** `insights` contains no item with `id === 'spendingPace'`.
  This is the contradiction the plan removes.
- 580 (exactly 8 points): still `'comfortable'` and no `spendingPace` insight.
- 590 (9 points ahead): `status` is `'watchful'` **and** `insights` contains `spendingPace` with variant `'warning'`.

**Break-check**: temporarily restore a local `5 <= difference` check in `paceInsightOrNull`, the 560 case must fail,
restore. A test that passes with the old threshold is useless.

**Verify**: `bun run test -- src/pages/today/hooks/__tests__/useTodayGuidancePace.test.ts` → 3 pass.

### Step 5: Full gates

Format only changed files: `bunx prettier --write` on each in-scope file you touched or created.

**Verify** (each must pass): `bun run typecheck` → exit 0. `bun run lint` → exit 0, 0 warnings. `bun run test` → all pass.
`bun run format:check` → exit 0. `npm run knip` and `npm run knip:production` → no findings (the moved hook, the new
module and `SpendingPace` are all used). `~/.agents/house-style/bin/house-lint` → no findings on new lines.
`git status --short` shows the `src/common/hooks/useSpendingInsights.ts` deletion as a plain unstaged change.

## Test plan

- New: `spendingPace.test.ts` (10 cases incl. boundaries +5, +7, +8, +8.1, -5, -4.9), two boundary cases in the moved
  insights test, `useTodayGuidancePace.test.ts` (3 cases, the chip-versus-insight agreement).
- Existing to model after: `pages/today/hooks/__tests__/useTodayGuidance.test.ts`.
- Each new test is break-checked as stated in the steps.
- Manual (optional): on a device with a budget set, spend to land 5 to 8 points ahead on day 10 or later, the chip
  shows "On track" and no pace insight, past +8 the chip shows "Watch the pace" and the insight appears.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, `bun run lint` exits 0 with 0 warnings
- [ ] `bun run test` passes, new cases exist and were break-checked
- [ ] `grep -rn "difference\|+ 8\|<= difference" src/pages/today/hooks/useTodayGuidance.ts src/pages/today/hooks/useSpendingInsights.ts` shows no pace threshold literals
- [ ] `grep -rn "common/hooks/useSpendingInsights" src` prints nothing
- [ ] This plan changed no file under `src/locales` (compare `git diff --stat -- src/locales` before Step 1 and now: identical)
- [ ] `bun run format:check`, `npm run knip`, `npm run knip:production` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths plus the owner's pre-existing edits, nothing committed
      (`git log -1 --format=%h` is still `9e2e4aa`)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- `grep -rn "useSpendingInsights" src` finds an importer outside Today (then it is not Today-only, do not move it, keep
  `pace` as a param and report).
- An existing `useTodayGuidance` status case changes outcome after Step 2.
- A change to locale files or to any user-visible string seems necessary.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- **Owner question**: is "ahead of pace" +8 points (this plan's default, the chip's old threshold) or +5 (the insight's
  old threshold)? One constant, `PACE_AHEAD_POINTS` in `src/pages/today/utils/spendingPace.ts`. If the owner wants +5,
  change it and the boundary table in `spendingPace.test.ts` (and the 580 case in `useTodayGuidancePace.test.ts`).
  The "behind" threshold stays at -5, make it symmetric with +8 only if the owner asks.
- The chip has no minimum-day gate, the insight has one (day 7). On days 1 to 6 the chip can say "Watch the pace" with
  no insight beside it. That is a separate, milder inconsistency, left alone.
- `InsightIcon` now lives in `common/components/common` but only Today uses it. Moving it into `pages/today/components`
  is a follow-up, left out to keep this plan to its files.
- A reviewer should read `spendingPace.ts` against the deleted guidance block: the only intended arithmetic change is
  the percent formula order (`value * 100 / total`), which differs from the old one by float noise only.
