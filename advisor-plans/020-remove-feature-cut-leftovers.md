# Plan 020: Remove what the 2026-11-29 feature cut left behind

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/main.tsx src/constants src/locales src/common/contexts/AuthenticatedProviders.tsx src/common/hooks/useMonthlyPosition.ts src/common/hooks/useAmountPad.ts src/common/hooks/useIsMobile.ts src/common/hooks/dataOps/helpers.ts src/pages/activity/utils src/pages/analytics/hooks/useCashFlowData.ts src/pages/landing/components/SectionShell.tsx src/pages/transaction/components/TransactionMeta.tsx src/common/components/csvImport/utils/csvValues.ts src/common/components/csvImport/utils/__tests__/csvImport.test.ts src/common/hooks/data/__tests__/useDataLayer.test.ts src/pages/settings/components/__tests__/TransactionRulesSection.test.tsx src/test/invariants vite.config.ts`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none (runs first in the 020-031 set, plans 029 and 031 depend on it)
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

On 2026-11-29 the app removed debts, net worth, goals, household sharing, no-spend, Today Arrange, the PIN lock, the
annual PDF and Trends explore and forecast. The code and tables went, but pieces stayed. The one that matters most:
the removed PIN lock stored a salt and a PBKDF2 hash of a 4-digit PIN in `localStorage` (`budgard_app_lock`), and
nothing deletes it, so every device that ever set a PIN keeps a crackable hash (10,000 possible PINs) forever.
Four more dead keys sit beside it. The rest is clutter that misleads the next reader: ten unused translation keys,
six unused params and return fields, names that still talk about forecasts, annual exports and financial spaces,
five stale comments, and four invariant tests that guard SQL which no longer exists or which a later migration
replaced (a test that passes against dead SQL protects nothing). This plan removes all of it in six independently
verifiable steps.

## Current state

### Finding 1: dead `localStorage` keys (CONFIRMED, PIN hash is the security-relevant one)

`git log -S` shows each key was written only by code that commit `7a45ebd` ("Remove debts, net worth, goals,
household sharing and other low-value features", 2026-11-29) deleted. `grep -rn` over `src`, `e2e`, `public`, `docs`
finds none of these names today.

| Key | Written by (deleted in `7a45ebd`) | Content |
| --- | --- | --- |
| `budgard_app_lock` | app lock (`PIN_KEY`) | JSON `{ salt, hash, biometrics, failedAttempts, lockedUntil }`, PBKDF2 of a 4-digit PIN. Rank first. |
| `budgard_unlock_credential` | device unlock (`CREDENTIAL_KEY`) | base64url WebAuthn credential id |
| `today-layout:<userId>` | Today Arrange | tile order |
| `today-layout-sync-pending:<userId>` | Today Arrange | `"true"` flag |
| `budgard-active-financial-space:<userId>` | household space picker | an owner id |
| `budgard_weekly_recap_dismissed:<userId>` | weekly recap card (`useWeeklyRecap.ts`, deleted in the same commit) | a date string. Found while verifying, not in the original audit. |

The only existing clearer is `src/constants/signedInSnapshots.ts` (whole file):

```ts
export const DATA_SNAPSHOT_KEY = 'budgard-data-snapshot';
export const SUBSCRIPTION_SNAPSHOT_KEY = 'budgard-subscription-snapshot';

// The auth store calls this from the startup bundle, so this module imports
// nothing. The cache modules that write the snapshots pull in date-fns.
export const clearSignedInSnapshots = (): void => {
  try {
    localStorage.removeItem(DATA_SNAPSHOT_KEY);
    localStorage.removeItem(SUBSCRIPTION_SNAPSHOT_KEY);
  } catch {
    // localStorage unavailable, nothing to clear.
  }
};
```

That runs at sign-out (plan 011, done), not at boot, and clears only the two live snapshot keys. There is no
boot-time cleanup module today. `src/main.tsx` is the entry file: it imports `scheduleBackgroundWork`,
`@/config/i18n`, `@/design/fonts.css` and `./index.css`, runs a few top-level statements (early crash listeners,
the chunk-reload guard), then calls `createRoot(...).render(...)`. Other `localStorage` readers use
`try { ... } catch { // localStorage unavailable ... }` (see `src/constants/upgradeIntent.ts`, `authStore.ts`).
Test pattern: `src/constants/__tests__/upgradeIntent.test.ts` (`localStorage.clear()` in `beforeEach`, seed keys,
assert). No live key starts with any of the five prefixes below (live keys: `budgard-data-snapshot`,
`budgard-subscription-snapshot`, `budgard-upgrade-intent`, `budgard-exchange-rates`, onboarding keys, `theme`,
`accent-color`, `i18nextLng`, `sb-*-auth-token`, haptics and Pro-plan cache keys).

### Finding 2: unused translation keys (CONFIRMED, one correction)

`grep -rn` over `src` and `e2e` finds no consumer for these keys, in both `src/locales/en/translation.json` and
`src/locales/el/translation.json` (identical line numbers in both files):

- `today.tiles.budgetUsed` (line 91), `today.tiles.monthPace` (92), `today.tile.ofDaily` (99),
  `today.tile.underAllowanceDays` (100).
- `landing.features.today.figure` (1248), `landing.features.today.caption` (1249),
  `landing.features.activity.income` (1254), `landing.features.activity.expense` (1255),
  `landing.features.plan.progress` (1260), `landing.features.trends.caption` (1265).

`src/pages/landing/components/FeatureTour.tsx:97-100` reads only `landing.features.${placeKey}.title` and `.body`
(plus `capability${index}.*`), so the six landing keys are dead. Correction to the audit: it said "figure/caption/
income/expense/progress keys", which is exactly these six. Keys read through template literals (`landing.faq.q${n}`,
`landing.pricing.free.feature${n}`, `landing.privacy.pillar${n}`, `legal.*.sections` via `returnObjects`) are live,
do not touch them.

The locale files are prettier-formatted but not what `JSON.stringify(x, null, 2)` emits (one array is kept on one
line), so edit them with a script followed by `prettier`, never by `JSON.stringify` alone. A dry run of the steps
below gives `git diff --numstat` of `6	16` per locale file for the deletions.

### Finding 3: unused params, props and return fields (CONFIRMED, one item re-identified)

- `src/pages/activity/utils/dateGrouping.ts:18` and `:38`: `shouldShowFullDate?: boolean` on `getDateLabel` and
  `groupExpensesByDate`. The only production caller (`src/pages/activity/components/ActivityFeed.tsx:47-51`) passes
  three arguments. Only `src/pages/activity/utils/__tests__/dateGrouping.test.ts:41-47` passes `true`.
- `src/common/hooks/useAmountPad.ts:27`: `useAmountPad = (initialCents = 0)`. Its one caller
  (`useQuickAddDraft.ts:37`) and every test call it with no argument.
- The audit's "`sumAmount...` helper's `'inverted'` variant / `className`" is really
  `src/pages/landing/components/SectionShell.tsx`: `tone?: 'default' | 'muted' | 'inverted'` and `className?`.
  No call site (`Privacy`, `Faq`, `FeatureTour`, `Pricing`, `Scan`) passes `'inverted'` or `className`; all pass
  `tone`.
- `src/common/hooks/useMonthlyPosition.ts:65`: returns `{ position, upcomingBills, monthKey }`. The three callers
  (`useTodayAllowance.ts:30`, `useTodayGuidance.ts:37`, `PlanView.tsx:37`) read only `position`. The hook's test
  (`__tests__/useMonthlyPosition.test.ts:45`) reads `result.current.position`.
- `src/pages/analytics/hooks/useCashFlowData.ts:91-93`: `noData` is returned, its only consumer
  (`CashFlowSection.tsx:52`) destructures `monthlyData` and `yearTotals` only, and no test mentions `noData`.
- `src/common/hooks/useIsMobile.ts:3`: `useIsMobile = (breakpoint: number = 640)`. All three callers
  (`usePageRefresh.ts:24`, `src/common/ui/alert-dialog.tsx:48`, `src/common/ui/dialog.tsx:65`) pass nothing.

### Finding 4: removed-feature names (PARTLY ACTIONABLE, decisions below)

- `src/constants/forecast.ts` is NOT dead. It holds one function, `computeUpcomingRecurringThisMonth`, used by
  `useMonthlyPosition.ts:8`, `useTodayGuidance.ts:11` and three test files (`forecast.test.ts`,
  `upcomingBills.test.ts`, `moneyTimeline.test.ts`). Only the file name is a leftover. **Decision: do not rename
  here.** Plan 026 rewrites `useTodayGuidance.ts`, one of the five importers, so a rename now makes 026 conflict. See
  Maintenance notes.
- `annualExport` i18n namespace: the CSV export still exists, so the keys are live, only the name is wrong. They
  are read in `src/constants/csvExport.ts` (8 `t('annualExport.csv.*')` calls, lines 40-45, 108, 111), asserted in
  `src/constants/__tests__/csvExport.test.ts:236` and read through `locale.annualExport.csv` in
  `src/common/components/csvImport/utils/__tests__/csvImport.test.ts:63,67`. **Decision: rename to a top-level
  `csvExport` namespace with the `csv` level flattened** (`csvExport.date`, ..., `csvExport.expense`). It is 6
  files, mechanical, and a script does it.
- `SpaceDataProvider` is a file-private component in `src/common/contexts/AuthenticatedProviders.tsx:22,28`. It
  wraps `DataProvider` and `SubscriptionReadinessGate`. **Decision: rename to `SignedInDataProvider`**, one file.
- "financial space" wording outside SQL: `src/constants/names.ts:1` (comment),
  `src/common/hooks/data/__tests__/useDataLayer.test.ts:570` (test title),
  `src/pages/settings/components/__tests__/TransactionRulesSection.test.tsx:128,148` (test titles) and
  `src/common/hooks/useOfflineSync.ts:195` (an error message). **Decision: fix the first three groups. Leave
  `useOfflineSync.ts`**: plan 024 and the "Offline claim and replay" packet rewrite that file. SQL names
  (`private.can_access_financial_space`, migrations, `docs/schema-map.md`, `docs/architecture.md:133`) stay,
  `CLAUDE.md` documents the predicate.

### Finding 5: stale comments (CONFIRMED, line numbers corrected, two more found)

- `src/constants/dataCache.ts:60-62` says "Exported so DataContext's fetch pipeline uses the identical window". The
  constant under it, `RECENT_MONTHS` (line 63), is not exported. `getRecentCutoff` (line 65) is, and it is used by
  `common/hooks/data/dataHistory.ts` and `dataRefresh.ts`, not by `DataContext`.
- `dataCache.ts:73` (audit said 69) says "`lib/dates.ts`". There is no `src/lib/`. The module is
  `src/constants/dates.ts`.
- `src/common/components/csvImport/utils/csvValues.ts:191`: "stricter than `lib/utils.ts`". It is
  `src/constants/utils.ts` (the de-DE comma rule is in `parseCurrencyInput`, lines 64-70).
- Same `lib/` mistake, found while grepping, same fix: `src/constants/currencies.ts:44` ("`lib/money.ts`", real file
  `src/constants/money.ts`) and `src/pages/transaction/components/TransactionMeta.tsx:39` ("`lib/expenseTags`", real
  file `src/constants/expenseTags.ts`).
- `src/common/hooks/dataOps/helpers.ts:49`: "delete two goals, have the first fail". Goals no longer exist.
- `vite.config.ts:305-308` and `:323`: comments say PDF generation chunks move into a runtime cache. There is no PDF
  code, dependency or cache rule left (`grep -rniI pdf src vite.config.ts package.json` finds only those comments
  and locale strings).

Other history-flavoured wording in these same comments (for example "this was the one place still answering it
separately", "what these used to do") is plan 031's job. Do the minimum here.

### Finding 6: invariant tests guarding things that no longer exist (CONFIRMED)

All four read migrations under `supabase/migrations/`. Migrations are history and never edited.

1. `src/test/invariants/removedFeaturesMigration.test.ts:33-41`. `KEPT_COLUMNS` lists `debt_id`, `goal_id`,
   `financial_connection_id`, `external_transaction_id`, `linked_account_id` under the comment "Old PWA bundles still
   send and select these ... Only their foreign keys are dropped". The test only checks the first migration
   (`20261129100000_drop_removed_features.sql`). The follow-up `20261129200000_drop_dead_objects.sql:190-196` drops
   the first four (`DROP COLUMN IF EXISTS debt_id, goal_id, financial_connection_id, external_transaction_id,
   savings_allocation_amount, created_by`). Only `recurring_expenses.linked_account_id` is still in production.
2. `src/test/invariants/preferencesFeedbackSecurity.test.ts` checks RLS and policies of `user_ui_preferences`, a table
   `20261129100000_drop_removed_features.sql:367` drops. Its `feedback_reports` half is live, but it points at the
   original `20260826160000_add_ui_preferences_and_feedback.sql` insert policy, which
   `20261112100000_guard_remaining_password_session_paths.sql` replaced:

```sql
ALTER POLICY "Users can submit their own feedback"
  ON public.feedback_reports
  WITH CHECK (
    (SELECT private.is_passwordless_session())
    AND (SELECT auth.uid()) = user_id
  );
```

3. `src/test/invariants/householdReceiptSecurity.test.ts` reads `20260904113851_share_household_receipts.sql`. Its
   "update policy" test (lines 28-36) and its "5 predicate matches" test describe policies that
   `20261121100000_canonical_receipt_folders.sql` re-created: that file holds the live `Household can insert receipts`
   and `Household can update receipts` (USING plus WITH CHECK, canonical lower-case folder, quota check). Only
   `Household can read receipts` and `Household can delete receipts` still come from `20260904113851`.
4. `src/test/invariants/supabaseMaintenance.test.ts:6-12,44-50` points at
   `20260904120958_optimize_household_policy_and_checkout_window.sql` for `consume_checkout_attempt`. The latest
   definition is in `20261121100000_canonical_receipt_folders.sql:84-122` (adds the passwordless guard, keeps
   `v_window CONSTANT INTERVAL := INTERVAL '10 minutes'`, `pg_catalog.pg_advisory_xact_lock`,
   `SET search_path = ''`). The newest-migration pattern to copy is `receiptFolderQuota.test.ts` (last test,
   "is the newest migration that defines a receipts write policy").

## House rules for this change

- No ternaries, no optional chaining `?.`, no `let`, no `&&` in JSX. Yoda on non-boolean comparisons
  (`null === value`, `-1 === index`). Explicit booleans when writing.
- Positive checks, only a top-of-function null guard may return early. Where you rewrite a branch, use `if/else`
  with returns in each arm, as `getDateLabel` is specified below. Blank line before `return` when other statements
  precede it.
- Default exports for components, direct imports with the `@/` alias, no barrel files. Helpers go below what uses
  them.
- Only the props used now: a prop passed at every call site is required (`tone` in `SectionShell`).
- Comments: only a library quirk or a domain-format note. Short plain sentences, comma splices over semicolons,
  "do not" over "don't", no em or en dashes. House rules apply to the lines you write, not the lines around them,
  and untouched code stays as it is.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` (it is `tsc -b`, never `tsc --noEmit`) | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- <path>` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743/1,743, this plan adds cases and removes one) |
| Format | `bunx prettier --write <files you changed>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |

Never run `bun run build`, `sync:agents`, or anything that rewrites generated files for this plan.

## Suggested executor toolkit

`style-check` before reporting done. Use `supabase` skill knowledge only to read SQL, never apply anything.

## Scope

**In scope** (the only files you may modify, create or delete):

Create:
- `src/constants/removedFeatureStorage.ts`
- `src/constants/__tests__/removedFeatureStorage.test.ts`
- `src/test/invariants/feedbackReportsSecurity.test.ts`
- `src/test/invariants/receiptStorageBoundary.test.ts`

Delete:
- `src/test/invariants/preferencesFeedbackSecurity.test.ts`
- `src/test/invariants/householdReceiptSecurity.test.ts`

Modify:
- `src/main.tsx` (one import and one call, nothing else)
- `src/locales/en/translation.json`, `src/locales/el/translation.json`
- `src/pages/activity/utils/dateGrouping.ts`, `src/pages/activity/utils/__tests__/dateGrouping.test.ts`
- `src/common/hooks/useAmountPad.ts`
- `src/pages/landing/components/SectionShell.tsx`
- `src/common/hooks/useMonthlyPosition.ts`
- `src/pages/analytics/hooks/useCashFlowData.ts`
- `src/common/hooks/useIsMobile.ts`
- `src/common/contexts/AuthenticatedProviders.tsx`
- `src/constants/csvExport.ts`, `src/constants/__tests__/csvExport.test.ts`,
  `src/common/components/csvImport/utils/__tests__/csvImport.test.ts`
- `src/constants/names.ts` (comment line 1 only)
- `src/common/hooks/data/__tests__/useDataLayer.test.ts` (one test title only)
- `src/pages/settings/components/__tests__/TransactionRulesSection.test.tsx` (two test titles only)
- `src/constants/dataCache.ts` (comments at lines 60-62 and 73 only)
- `src/common/components/csvImport/utils/csvValues.ts` (comment line 191 only)
- `src/constants/currencies.ts` (comment line 44 only)
- `src/pages/transaction/components/TransactionMeta.tsx` (comment line 39 only)
- `src/common/hooks/dataOps/helpers.ts` (comment line 49 only)
- `vite.config.ts` (comments at lines 305-308 and 323 only)
- `src/test/invariants/removedFeaturesMigration.test.ts`
- `src/test/invariants/supabaseMaintenance.test.ts`

**Out of scope** (do not touch, even though they look related):
- Plan 007's files: `DataContext.types.ts`, `dataReducer.ts`, `dataSession.ts`, `dataHistory.ts`, `dataFetch.ts`,
  `dataRefresh.ts`, `useDataSlices.ts`, `useOnDemandHistory.ts`, `useDataLifecycle.ts`, `ActivityView.tsx`,
  `AnalyticsView.tsx`, `analytics/utils/readiness.ts`. If a stale comment lives in one of them, leave it and
  mention it in your report.
- `src/common/hooks/useOfflineSync.ts` (the "financial space" error message, see Finding 4).
- `src/constants/forecast.ts` and its importers (rename deferred, see Maintenance notes).
- `src/pages/today/hooks/useTodayGuidance.ts` (plan 026).
- Any migration under `supabase/migrations/`, `docs/`, `CLAUDE.md`, `AGENTS.md`, `.gitignore`,
  `scripts/syncAgentDocs.ts`, `src/test/invariants/agentDocsParity.test.ts` (the owner has uncommitted edits there).
- `src/common/ui/` (vendored).
- History wording in comments that you are not told to change (plan 031 owns it).
- Fixing the same defect in files this plan does not list.

## Steps

### Step 1: Delete the dead `localStorage` keys at boot (finding 1)

Create `src/constants/removedFeatureStorage.ts`:

```ts
// Keys written by features removed on 2026-11-29. The ones that belong to a
// user carry a ":<userId>" suffix, so every entry is matched as a prefix.
const REMOVED_KEY_PREFIXES = [
  'budgard_app_lock',
  'budgard_unlock_credential',
  'today-layout',
  'budgard-active-financial-space',
  'budgard_weekly_recap_dismissed',
];

export const clearRemovedFeatureStorage = (): void => {
  try {
    Object.keys(localStorage)
      .filter(isRemovedFeatureKey)
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // localStorage unavailable, nothing to clear.
  }
};

const isRemovedFeatureKey = (key: string): boolean =>
  REMOVED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
```

The `today-layout` prefix also covers `today-layout-sync-pending:<userId>`. `Object.keys(localStorage)` and
`.startsWith` are already used in `src/constants/authStore.ts:7-9`.

In `src/main.tsx` add `import { clearRemovedFeatureStorage } from '@/constants/removedFeatureStorage';` beside the
other `@/constants` import (`scheduleBackgroundWork`), and call `clearRemovedFeatureStorage();` once, on its own line
directly above the comment block that starts `// The Sentry SDK loads lazily`. Do not edit any comment in that file
(plan 031 owns `main.tsx:6`).

Create `src/constants/__tests__/removedFeatureStorage.test.ts` modelled on `upgradeIntent.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRemovedFeatureStorage } from '@/constants/removedFeatureStorage';

const USER_ID = 'user-123';

const REMOVED_KEYS = [
  'budgard_app_lock',
  'budgard_unlock_credential',
  `today-layout:${USER_ID}`,
  `today-layout-sync-pending:${USER_ID}`,
  `budgard-active-financial-space:${USER_ID}`,
  `budgard_weekly_recap_dismissed:${USER_ID}`,
];

const LIVE_KEYS = [
  'budgard-data-snapshot',
  'budgard-subscription-snapshot',
  'budgard-upgrade-intent',
  'sb-project-auth-token',
  'theme',
  'i18nextLng',
];

beforeEach(() => {
  localStorage.clear();
});

describe('clearRemovedFeatureStorage', () => {
  it('removes every key a removed feature wrote, including the PIN hash', () => {
    REMOVED_KEYS.forEach((key) => localStorage.setItem(key, 'x'));

    clearRemovedFeatureStorage();

    REMOVED_KEYS.forEach((key) => {
      expect(localStorage.getItem(key)).toBeNull();
    });
  });

  it('leaves every live key alone', () => {
    LIVE_KEYS.forEach((key) => localStorage.setItem(key, 'x'));
    REMOVED_KEYS.forEach((key) => localStorage.setItem(key, 'x'));

    clearRemovedFeatureStorage();

    LIVE_KEYS.forEach((key) => {
      expect(localStorage.getItem(key)).toBe('x');
    });
  });

  it('does not throw when storage refuses the removal', () => {
    localStorage.setItem('budgard_app_lock', 'x');
    const spy = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('denied');
      });

    expect(() => clearRemovedFeatureStorage()).not.toThrow();

    spy.mockRestore();
  });
});
```

Break-check each case before keeping it: delete `'budgard_app_lock'` from `REMOVED_KEY_PREFIXES` and see the first
case fail, restore. Change `key.startsWith(prefix)` to `key === prefix` and see the first case fail on the scoped
keys, restore. Change it to `key.includes('')` (matches everything) and see the second case fail, restore. Remove
the `try/catch` and see the third case fail, restore.

**Verify**: `bun run test -- src/constants/__tests__/removedFeatureStorage.test.ts` → 3 pass. Then
`grep -rn "clearRemovedFeatureStorage" src` → the definition, the test, and `src/main.tsx` (import plus one call).

### Step 2: Remove the ten unused translation keys (finding 2)

Run this from the repo root. It deletes the keys from both locales and lets prettier restore the repo's formatting:

```bash
for locale in en el; do
  node -e "
const fs = require('fs');
const path = 'src/locales/$locale/translation.json';
const root = JSON.parse(fs.readFileSync(path, 'utf8'));
const keys = [
  'today.tiles.budgetUsed', 'today.tiles.monthPace', 'today.tile.ofDaily',
  'today.tile.underAllowanceDays', 'landing.features.today.figure',
  'landing.features.today.caption', 'landing.features.activity.income',
  'landing.features.activity.expense', 'landing.features.plan.progress',
  'landing.features.trends.caption',
];
keys.forEach((key) => {
  const parts = key.split('.');
  const leaf = parts[parts.length - 1];
  const owner = parts.slice(0, -1).reduce((node, part) => node[part], root);
  if (!(leaf in owner)) { throw new Error('missing ' + key); }
  delete owner[leaf];
});
fs.writeFileSync(path, JSON.stringify(root, null, 2) + '\n');
"
done
bunx prettier --write src/locales/en/translation.json src/locales/el/translation.json
```

**Verify**:
- `git diff --numstat src/locales` → both files `6	16` (6 lines lose a trailing comma, 16 lines deleted). If the
  numbers are much larger, prettier did not restore the format: STOP.
- `grep -rnE "budgetUsed|monthPace|ofDaily|underAllowanceDays|features\.(today\.(figure|caption)|activity\.(income|expense)|plan\.progress|trends\.caption)" src` → no output.
- `bun run test -- src/test/invariants/i18nParity.test.ts src/pages/landing` → all pass.

### Step 3: Remove the unused params, props and return fields (finding 3)

Do each edit, then verify once at the end of the step.

1. `src/pages/activity/utils/dateGrouping.ts`: delete the `shouldShowFullDate?: boolean` parameter from both
   functions and the fourth argument in `groupExpensesByDate`'s call to `getDateLabel`. Rewrite the body of
   `getDateLabel` after `const parsed = parseISO(dateString);` as one chain, because the guard it sat in is gone:

```ts
  if (isToday(parsed)) {
    return t('dateGroup.today');
  } else if (isYesterday(parsed)) {
    return t('dateGroup.yesterday');
  } else {
    return format(parsed, 'EEEE, d MMM', { locale: dateLocale });
  }
```

   In `__tests__/dateGrouping.test.ts` delete the whole `it('skips today/yesterday labels when showFullDate is true',
   ...)` case (lines 41-47). The remaining cases cover today, yesterday, older and Greek.
2. `src/common/hooks/useAmountPad.ts`: `export const useAmountPad = (): UseAmountPadReturn => {` and
   `const [cents, setCents] = useState(0);`.
3. `src/pages/landing/components/SectionShell.tsx`: remove the `'inverted'` branch of `toneClass`, remove the
   `className` prop, make `tone` required, and drop the now unused `cn` import:

```tsx
type SectionTone = 'default' | 'muted';

type SectionShellProps = {
  id?: string;
  tone: SectionTone;
  children: ReactNode;
};

export const SectionShell = ({ id, tone, children }: SectionShellProps) => {
  return (
    <section id={id} className={toneClass(tone)}>
      ...unchanged inner div...
    </section>
  );
};
const toneClass = (tone: SectionTone) => {
  ...the existing comment, the 'muted' branch and the default return, without the 'inverted' branch...
};
```

   Keep the existing comment block inside `toneClass` as it is.
4. `src/common/hooks/useMonthlyPosition.ts`: the memo now returns only the position. Replace
   `const { position, upcomingBills } = useMemo(() => {` with `const position = useMemo(() => {`, keep
   `const upcomingBills = computeUpcomingRecurringThisMonth(...)` as a local (it feeds `committed`), return
   `buildMonthlyPosition({...})` directly instead of `{ upcomingBills, position: buildMonthlyPosition({...}) }`, keep
   the dependency array, and end the hook with `return { position };`. `monthKey` stays as a local.
5. `src/pages/analytics/hooks/useCashFlowData.ts`: delete the `const noData = ...` line (and its blank line) and
   return `{ monthlyData, yearTotals }`.
6. `src/common/hooks/useIsMobile.ts`: add `const MOBILE_BREAKPOINT = 640;` above the hook, make the signature
   `export const useIsMobile = (): boolean => {`, use `MOBILE_BREAKPOINT` in both comparisons and make the effect's
   dependency array `[]`.

**Verify**:
- `bun run typecheck` → exit 0.
- `bun run test -- src/pages/activity src/common/hooks/__tests__/useAmountPad.test.ts src/common/hooks/__tests__/useMonthlyPosition.test.ts src/common/hooks/__tests__/useTodayAllowance.test.ts src/pages/analytics src/pages/landing src/pages/plan` → all pass.
- `grep -rnE "shouldShowFullDate|initialCents|'inverted'|noData|position, upcomingBills" src` → no output.
- `npm run knip` → no findings.

### Step 4: Rename the removed-feature names (finding 4)

1. `src/common/contexts/AuthenticatedProviders.tsx`: rename `SpaceDataProvider` to `SignedInDataProvider` at both
   places (the JSX use at line 22 and the declaration at line 28).
2. i18n namespace. Run, from the repo root:

```bash
for locale in en el; do
  node -e "
const fs = require('fs');
const path = 'src/locales/$locale/translation.json';
const root = JSON.parse(fs.readFileSync(path, 'utf8'));
const renamed = {};
Object.keys(root).forEach((key) => {
  if ('annualExport' === key) {
    renamed.csvExport = root.annualExport.csv;
  } else {
    renamed[key] = root[key];
  }
});
fs.writeFileSync(path, JSON.stringify(renamed, null, 2) + '\n');
"
done
bunx prettier --write src/locales/en/translation.json src/locales/el/translation.json
sed -i '' 's/annualExport\.csv/csvExport/g' src/constants/csvExport.ts src/constants/__tests__/csvExport.test.ts src/common/components/csvImport/utils/__tests__/csvImport.test.ts
```

   (`sed -i ''` is the macOS form.) The object keeps its position in the file. `csvExport.test.ts:236` becomes
   `'csvExport.date,csvExport.type,...'` and `csvImport.test.ts` reads `locale.csvExport` and slices
   `'csvExport.'.length`.
3. Test titles and one comment, text only:
   - `useDataLayer.test.ts:570`: `'discards optional data after switching financial spaces'` becomes
     `'discards optional data after switching accounts'`.
   - `TransactionRulesSection.test.tsx:128`: `...from the previous financial space` becomes `...from the previous
     account`. Line 148: `...out of the next financial space` becomes `...out of the next account`.
   - `names.ts:1`: `unique per financial space in the database` becomes `unique per user in the database`.

**Verify**:
- `grep -rn "annualExport" src` → no output. `grep -rn "SpaceDataProvider" src` → no output.
- `grep -rniE "financial.?space" src --include='*.ts' --include='*.tsx'` → only the `useOfflineSync.ts:195` message and
  the SQL-name assertions in `src/test/invariants/` (`can_access_financial_space`, `financialSpacePolicyHoist`, ...).
- `grep -n '"csvExport"' src/locales/en/translation.json src/locales/el/translation.json` → one hit per file
  (line numbers moved up by about 4 because of step 2).
- `bun run typecheck` → exit 0.
- `bun run test -- src/constants/__tests__/csvExport.test.ts src/common/components/csvImport src/test/invariants/i18nParity.test.ts src/common/hooks/data src/pages/settings/components/__tests__/TransactionRulesSection.test.tsx` → all pass.

### Step 5: Fix the stale comments (finding 5)

Edit comment text only, one line each unless stated. Use plain sentences, no dashes.

- `dataCache.ts:60-62`. Replace the three lines that start "Exported so DataContext's fetch pipeline" with
  `// The fetch code shares getRecentCutoff below, so the cache and the network trim to the same horizon (a mismatch would make rows flicker on boot).`
  wrapped at 80 columns like its neighbours. Keep the two lines above it.
- `dataCache.ts:73`: `lib/dates.ts` becomes `constants/dates.ts`. Change nothing else in that comment block.
- `csvValues.ts:191`: `lib/utils.ts` becomes `constants/utils.ts`.
- `currencies.ts:44`: `lib/money.ts` becomes `constants/money.ts`.
- `TransactionMeta.tsx:39`: `lib/expenseTags` becomes `constants/expenseTags`.
- `helpers.ts:49`: `delete two goals, have the first fail` becomes `delete two rows, have the first fail`. Leave "what
  these used to do" (plan 031).
- `vite.config.ts:305-309`. Replace the five-line comment above `globIgnores` ("PDF generation and telemetry are
  optional ...") with:

```ts
        // Telemetry is best-effort. Preloading its JavaScript during
        // service-worker install slows every update, so it stays network-only.
```

  and at line 323 change `Same rule as the PDF and OCR runtimes above` to `Same rule as the OCR runtime above`.

**Verify**:
- `grep -rnE "(^|[^a-zA-Z/@.])lib/[a-zA-Z]" src` → no output.
- `grep -rniE "pdf" vite.config.ts src --include='*.ts' --include='*.tsx'` → no output.
- `bun run lint` → exit 0, 0 warnings.
- `git diff -U0 -- src/constants/dataCache.ts src/constants/currencies.ts src/common/hooks/dataOps/helpers.ts vite.config.ts | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' | grep -vE '^[+-]\s*(//|\*|/\*)'` → no output (comment-only diff).

### Step 6: Point the four invariant tests at live SQL (finding 6)

Edit or replace each file as below. For every test you keep or change, run its **break-check**: temporarily edit the
guarded migration line named below, see the test fail, edit it back (never `git stash`, never `git checkout`), and
confirm `git status --short supabase` is empty afterwards.

**6a. `removedFeaturesMigration.test.ts`**. Replace the `KEPT_COLUMNS` block and its `it.each` with:

```ts
// The first migration drops foreign keys only. These plain columns went with
// the dead objects migration.
const DROPPED_COLUMNS = [
  'debt_id',
  'goal_id',
  'financial_connection_id',
  'external_transaction_id',
];

// Old PWA bundles still select this column, and a missing column turns a
// write into a PGRST204 error. Drop it once those bundles age out.
const KEPT_COLUMNS = ['linked_account_id'];
```

```ts
  it.each(DROPPED_COLUMNS)('drops the plain column %s with the dead objects', (column) => {
    expect(deadObjectsSql).toMatch(
      new RegExp(`DROP COLUMN IF EXISTS ${column}\\b`),
    );
  });

  it.each(KEPT_COLUMNS)('keeps the plain column %s', (column) => {
    const dropPattern = new RegExp(`DROP COLUMN[^;]*${column}`);

    expect(sql).not.toMatch(dropPattern);
    expect(deadObjectsSql).not.toMatch(dropPattern);
  });
```

Break-check: in `20261129200000_drop_dead_objects.sql` change `DROP COLUMN IF EXISTS goal_id,` to
`DROP COLUMN IF EXISTS goal_idx,` (first it.each fails), restore. Add `, DROP COLUMN IF EXISTS linked_account_id` to
the `ALTER TABLE public.expenses` statement (second it.each fails), restore.

**6b. Replace `preferencesFeedbackSecurity.test.ts`** with a new `src/test/invariants/feedbackReportsSecurity.test.ts`
and delete the old file (`rm`, not `git rm`):

```ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve(__dirname, '../../../supabase/migrations');

const readMigration = (file: string): string =>
  readFileSync(path.join(MIGRATIONS, file), 'utf8');

const createSql = readMigration('20260826160000_add_ui_preferences_and_feedback.sql');
const passwordGuardSql = readMigration(
  '20261112100000_guard_remaining_password_session_paths.sql',
);

describe('feedback report database boundaries', () => {
  it('enables RLS on the reports table', () => {
    expect(createSql).toContain(
      'ALTER TABLE public.feedback_reports ENABLE ROW LEVEL SECURITY',
    );
  });

  it('keeps feedback append-only for authenticated clients', () => {
    expect(createSql).toContain(
      'GRANT INSERT ON TABLE public.feedback_reports TO authenticated',
    );
    expect(createSql).not.toContain(
      'GRANT SELECT ON TABLE public.feedback_reports TO authenticated',
    );
    expect(createSql).not.toContain(
      'ON public.feedback_reports FOR SELECT\n  TO authenticated',
    );
  });

  it('binds the live insert policy to the owner and a passwordless session', () => {
    const start = passwordGuardSql.indexOf(
      'ALTER POLICY "Users can submit their own feedback"',
    );
    const statement = passwordGuardSql.slice(
      start,
      passwordGuardSql.indexOf(';', start),
    );

    expect(start).toBeGreaterThan(-1);
    expect(statement).toContain('private.is_passwordless_session()');
    expect(statement).toContain('(SELECT auth.uid()) = user_id');
  });
});
```

Run `bunx prettier --write` on it. Break-check: in `20261112100000_guard_remaining_password_session_paths.sql`
change `(SELECT auth.uid()) = user_id` inside the feedback policy to `true`, and separately delete
`(SELECT private.is_passwordless_session())` from it, see the third case fail each time, restore. In
`20260826160000_add_ui_preferences_and_feedback.sql` change `GRANT INSERT ON TABLE public.feedback_reports TO
authenticated` to `GRANT SELECT, INSERT ...` (second case fails), restore.

**6c. Replace `householdReceiptSecurity.test.ts`** with `src/test/invariants/receiptStorageBoundary.test.ts` (delete
the old file):

```ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve(__dirname, '../../../supabase/migrations');

const readMigration = (file: string): string =>
  readFileSync(path.join(MIGRATIONS, file), 'utf8');

// The read and delete policies still come from the first migration, the insert
// and update policies were re-created by the canonical folders migration.
const sharedReceiptsSql = readMigration('20260904113851_share_household_receipts.sql');
const canonicalFoldersSql = readMigration('20261121100000_canonical_receipt_folders.sql');
const legacyDropSql = readMigration('20260925140000_drop_legacy_receipt_policies.sql');

const LIVE_POLICIES = [
  { name: 'Household can read receipts', sql: sharedReceiptsSql, operation: 'FOR SELECT' },
  { name: 'Household can insert receipts', sql: canonicalFoldersSql, operation: 'FOR INSERT' },
  { name: 'Household can update receipts', sql: canonicalFoldersSql, operation: 'FOR UPDATE' },
  { name: 'Household can delete receipts', sql: sharedReceiptsSql, operation: 'FOR DELETE' },
];

const statementFrom = (sql: string, policy: string): string => {
  const start = sql.indexOf(`CREATE POLICY "${policy}"`);

  return sql.slice(start, sql.indexOf(';', start));
};

describe('receipt Storage boundary', () => {
  it.each(LIVE_POLICIES)(
    '$name uses the shared financial-space predicate',
    ({ name, sql, operation }) => {
      const statement = statementFrom(sql, name);

      expect(statement).toContain(operation);
      expect(statement).toContain('private.can_access_financial_space(');
    },
  );

  it('checks both sides of an update so objects cannot move across spaces', () => {
    const statement = statementFrom(canonicalFoldersSql, 'Household can update receipts');
    const withCheck = statement.slice(statement.indexOf('WITH CHECK ('));

    expect(statement).toContain('USING (');
    expect(withCheck).toContain('private.can_access_financial_space(');
  });

  it.each(LIVE_POLICIES)(
    '$name rejects malformed owner folders before the UUID cast',
    ({ name, sql }) => {
      const statement = statementFrom(sql, name);

      expect(statement).toContain('CASE');
      expect(statement).toContain('ELSE NULL');
      expect(statement).toMatch(/\[0-9a-f\]\{8\}.*\[0-9a-f\]\{12\}/);
    },
  );

  // Permissive policies OR together: one dashboard-made policy that checks
  // only the folder owner re-opens everything the shared predicate closes.
  it('drops the dashboard policies that sat beside the shared predicate', () => {
    expect(legacyDropSql).toContain(
      'DROP POLICY IF EXISTS "Users can view own receipts" ON storage.objects;',
    );
    expect(legacyDropSql).toContain(
      'DROP POLICY IF EXISTS "Users can upload receipts to own folder" ON storage.objects;',
    );
    expect(legacyDropSql).toContain("NOT LIKE '%can_access_financial_space%'");
    expect(legacyDropSql).toContain('RAISE EXCEPTION');
  });
});
```

Run `bunx prettier --write` on it. The last test is the old one, unchanged. Break-check: in
`20261121100000_canonical_receipt_folders.sql` rename the update policy's `WITH CHECK (` to `WITH CHEK (` (the
both-sides case fails), restore. In the same file change the insert policy's `ELSE NULL` to `ELSE gen_random_uuid()`
(the insert malformed-folder case fails), restore. In `20260904113851_share_household_receipts.sql` change
`FOR DELETE` to `FOR ALL` (the delete policy case fails), restore.

**6d. `supabaseMaintenance.test.ts`**. Rename the `MIGRATION` constant to `CHECKOUT_MIGRATION`, point it at
`20261121100000_canonical_receipt_folders.sql`, update its one use (the `serializes checkout limits...` test keeps
all three assertions, they all hold in the new file), add `readdirSync` to the `node:fs` import, and add one test
copied from `receiptFolderQuota.test.ts`'s last case:

```ts
  it('reads the newest definition of the checkout counter', () => {
    const migrations = path.join(ROOT, 'supabase/migrations');
    const definitions = readdirSync(migrations)
      .filter((file) => file.endsWith('.sql'))
      .filter((file) =>
        readFileSync(path.join(migrations, file), 'utf8').includes(
          'CREATE OR REPLACE FUNCTION public.consume_checkout_attempt()',
        ),
      );
    const newest = [...definitions].sort().pop();

    expect(newest).toBe('20261121100000_canonical_receipt_folders.sql');
  });
```

Break-check: in `20261121100000_canonical_receipt_folders.sql` change `INTERVAL '10 minutes'` to
`INTERVAL '5 minutes'` (the window test fails), restore. For the newest-definition test, change the expected string
in the test to the old file name, see it fail, change it back. Never create or leave a file under `supabase/`.

**Verify**: `bun run test -- src/test/invariants/removedFeaturesMigration.test.ts src/test/invariants/feedbackReportsSecurity.test.ts src/test/invariants/receiptStorageBoundary.test.ts src/test/invariants/supabaseMaintenance.test.ts src/test/invariants/receiptFolderQuota.test.ts` → all pass. `git status --short supabase` → no output.

### Step 7: Final gates

Run the full set from the Commands table: `bun run typecheck`, `bun run lint`, `bun run test`,
`bunx prettier --check` on every file you changed or created (and `bun run format:check`), `npm run knip`,
`npm run knip:production`, `~/.agents/house-style/bin/house-lint`, then the `style-check` skill.

**Verify**: every command exits 0 with no findings; `git status --short` lists only files from the Scope section
(deleted files show as ` D`), plus the pre-existing owner edits (`.gitignore`, `AGENTS.md`, `CLAUDE.md`,
`scripts/syncAgentDocs.ts`, `src/test/invariants/agentDocsParity.test.ts`), which you did not touch.

## Test plan

- New: `removedFeatureStorage.test.ts` (3 cases: removes every removed-feature key, leaves live keys, survives a
  storage error), `feedbackReportsSecurity.test.ts` (3 cases), `receiptStorageBoundary.test.ts` (the read, insert,
  update and delete policies each checked for the predicate and the malformed-folder guard, plus the both-sides update
  check and the legacy-drop check). Each is break-checked against the exact line named in its step.
- Changed: `removedFeaturesMigration.test.ts` (KEPT split into dropped and kept), `supabaseMaintenance.test.ts`
  (re-pointed plus a newest-definition guard), `dateGrouping.test.ts` (one case removed, because the behaviour it
  pinned no longer exists).
- Model after `src/constants/__tests__/upgradeIntent.test.ts` for storage tests and
  `src/test/invariants/receiptFolderQuota.test.ts` for migration-reading tests.
- Verify: `bun run test` → all pass.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0
- [ ] `bun run lint` exits 0 with 0 warnings
- [ ] `bun run test` passes, new tests present, every new or re-pointed test was break-checked
- [ ] `bun run format:check` and `npm run knip` and `npm run knip:production` exit clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `grep -rnE "annualExport|SpaceDataProvider|shouldShowFullDate|initialCents|'inverted'|noData" src` prints nothing
- [ ] `git status --short supabase` prints nothing, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts, or a listed line number is off by more than a few lines.
- `bun run test -- src/test/invariants/i18nParity.test.ts` fails after step 2 or 4, or the locale diff in step 2 is
  far larger than `6	16` per file.
- A test you re-point does not fail on its break-check. That means it guards nothing: report it, do not keep it.
- You find a live reader of any of the six dead keys (`grep -rn "budgard_app_lock\|today-layout\|budgard-active-financial-space\|budgard_weekly_recap_dismissed\|budgard_unlock_credential" src e2e public`
  must show only the new module and its test).
- A removed param or field turns out to be used (typecheck fails in a file outside the Scope list).
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.
- The fix seems to need an out-of-scope file (for example a stale comment in a plan 007 file).

## Maintenance notes

- `removedFeatureStorage.ts` is a migration shim. Once old installs have all booted on a build that contains it
  (the PWA updates within days, so about three months), delete the module, its test and the `main.tsx` call. If
  another feature is ever removed, add its key prefixes to the list instead of writing a second module.
- Deferred on purpose: renaming `src/constants/forecast.ts` (it holds `computeUpcomingRecurringThisMonth`, a
  recurring-bills helper, so `upcomingRecurring.ts` fits). Five files import it, one is `useTodayGuidance.ts` which
  plan 026 rewrites. Do the rename in or right after 026. The audit's wish to "fold it" is not worth it, it is one
  cohesive 30-line function.
- Deferred on purpose: the `useOfflineSync.ts:195` message ("missing its financial space") and any
  `financial space` doc text. The offline replay packet owns that file. SQL and `docs/schema-map.md` names stay.
- `linked_account_id` is still a live column. It is dropped when the old bundles that select it age out, a
  database change outside this plan. When it is dropped, move it from `KEPT_COLUMNS` to `DROPPED_COLUMNS` in
  `removedFeaturesMigration.test.ts`.
- The broader unused-key scan (every key in `en/translation.json` searched in `src`) turned up only dynamic-key
  false positives beyond the ten removed here, so there is no second batch. A reviewer should check the six landing
  keys were really unused by loading the landing page once.
- Left for plan 031: history phrasing in the comments this plan touches (`dataCache.ts:74` "this was the one place
  still answering it separately", `helpers.ts:48` "what these used to do").
