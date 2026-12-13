# Budgard advisor plans

Open plans and open findings from the 2026-11-24 audit of `main`, checked against the code on 2026-11-29. Evidence links point at current source and may have moved a few lines.

## Dead code and readability plans (2026-12-12 audit of `9e2e4aa`)

Goal: simple, readable code that follows `~/.agents/AGENTS.md`, `CLAUDE.md` and the repo docs, for a reader who opens the repo cold. Baseline: typecheck 0, lint 0, 1,743/1,743 tests, knip and `knip --production` clean, no ternaries. House-lint reports 3,635 findings in old code (no-early-return 1,155, yoda 590, no-negation 588, comment-voice 424, no-render-call 229). Old code stays as it is, so those findings are not planned as a sweep. Four read-only audits ran: dead code, data layer, features, and first impression. Every finding was checked again against the code, and every plan's excerpts were checked against the live files.

The owner decided that half-width bento tiles are not coming back, so 021 deletes the two-column grid.

| Plan | Change | Priority | Effort / risk | Depends on | Status |
| --- | --- | --- | --- | --- | --- |
| [020](020-remove-feature-cut-leftovers.md) | Boot deletes the removed PIN lock's hash and five other dead localStorage keys. 10 unused i18n keys, unused params and fields, stale comments and four invariant tests that guard dropped SQL are fixed | P1 | M / low | none | DONE (`71fa9c7`) |
| [021](021-delete-the-unused-bento-columns.md) | Delete the two-column bento grid, `isWide`, the span CSS and the half-tile boot skeleton that makes Today jump | P2 | S / low | none | DONE (`f9c5270`), CLAUDE.md line left to the owner |
| [022](022-open-the-repo-front-door.md) | Each lazy route declared once, architecture tree fixed, `.env.example`, README "Run locally" and "Architecture at a glance" | P1 | S / low | owner action below, for Part B | Part A DONE (`5e64554`), Part B waits on `.gitignore` |
| [023](023-split-the-csv-import-dialog-into-steps.md) | CSV import dialog becomes step components, and the drop zone owns its drag state | P2 | M / med | none | DONE (`309ac43`) |
| [024](024-share-the-offline-write-path.md) | One offline write path for expenses and incomes, a `MutationType` union the compiler holds in lock-step, `withStore` for IndexedDB. Claim and replay unchanged | P2 | M / med | none | DONE (`5f6d78e`) |
| [025](025-one-receipt-ocr-hook.md) | One `useReceiptOcr()` owns the OCR run, both scan flows own their state, no setters passed in | P2 | M / med | none | DONE (`092b4c1`) |
| [026](026-compute-spending-pace-once.md) | Today computes pace once, with one threshold for the status chip and the pace insight (today +8 and +5 disagree). `useSpendingInsights` moves into `pages/today` | P1 | S / low | 020 | DONE (`7eab129`), threshold +8 by default |
| [027](027-one-overlay-state-for-card-actions.md) | Card actions get one overlay state and a shared menu handoff (9 copies). Three render-helper components become components | P2 | M / med | 009, run after 028 | DONE (`59bc3e1`) |
| [028](028-hooks-return-values.md) | Rules hooks own their state, the split, refund and budget dialogs stop wiping typed input on a refetch | P2 | M / med | none | DONE (`aa3992a`) |
| [029](029-one-list-of-data-state-keys.md) | One `FIELD_GROUPS` record places every `DataState` field, and the snapshot functions are complete by type | P3 | S / low | 007, 020 | DONE (`5c3a847`) |
| [030](030-share-the-edge-auth-guard-and-name-amount-ceilings.md) | Shared Edge `authenticateCaller` for three functions, named amount ceilings in place of seven literals | P3 | S / low | 028 | DONE (`4096103`), ceilings only, Edge helper dropped (see rejected) |
| [031](031-remove-history-comments.md) | Remove about 70 "used to / no longer" comments, keeping the current reason where one exists | P3 | S / low | 020-030 | DONE (`11edc41`), the comment inside the boot-guard script stays because it is hashed into the CSP |

### Order

Plans with no shared files can run at the same time:

1. **Wave 1**: 020, 021, 022, 023, 024, 025, 028. Start with the P1s: 020, then 022.
2. **Wave 2**: 026 (after 020), 027 (after 009 and 028), 029 (after 007 and 020), 030 (after 028).
3. **Wave 3**: 031. It runs last and reconciles its comment list against whatever the earlier plans left.

Why the dependencies exist:

- 026 needs 020: 020 trims `useMonthlyPosition`'s return value and removes `today.*` locale keys.
- 027 needs 009 and 028: 009 rewrites the receipt viewer inside `ExpensesCardActions.tsx`, and 028 changes `useCategoryBudgetDrafts`, which `CategoryBudgetsManager` reads.
- 029 needs 007 and 020: 007 replaces the history flags in the same files.
- 030 needs 028: both edit `useCategoryBudgetDrafts.ts`.
- 024 should land **before** the roadmap's "Offline claim and replay" packet. The typed union makes that packet smaller, and 024 leaves claim semantics alone.

### Owner actions (no plan may change these)

- Add `!.env.example` to `.gitignore`. `.gitignore:18` (`.env*`) ignores it today, so 022's README and `.env.example` steps wait on this. `.gitignore` has uncommitted owner edits.
- After 021: if `CLAUDE.md` still had uncommitted edits when 021 ran, change its "two columns, one full-span slab, half tiles below" line yourself, then run `npm run sync:agents`.
- After 022: `CLAUDE.md` says "Routes are lazy-loaded in `src/App.tsx`". After 022 every lazy page is declared in `routing/lazyRouteModules.ts`, so update that line too.
- After 010: deploy by hand with `supabase functions deploy send-push-notifications`. Netlify ships only the frontend.
- Decide: rename `package.json` "name" from `expense-tracker` to `budgard`. `bun.lock` line 6 repeats the name, so the change also touches the lockfile.
- Decide: keep `advisor-plans/` tracked in git, or ignore it. 15 files are tracked today.
- Decide on 026's threshold: the plan defaults to "ahead" above +8 points, today's status-chip rule. +5 is the insight's rule today. Both come from the same 2026-08-07 commit, and no doc or test chooses between them.

### New finding (not planned)

| Finding | User impact and next change | Effort / risk | Evidence |
| --- | --- | --- | --- |
| An expense deleted offline keeps its receipt image in storage | The online delete removes the receipt file after the row goes. The offline path queues only the row delete, replay calls `deleteExpense`, and no trigger cleans `storage.objects`. The image stays until account deletion. Queue the receipt path with the delete, or delete server-side by trigger. It touches 024's files, so do it after 024 | S–M / low | [offline delete](../src/common/hooks/dataOps/useExpenseOps.ts#L320), [online delete](../src/common/hooks/dataOps/useExpenseOps.ts#L334), [replay](../src/common/hooks/useOfflineSync.ts#L166) |

Found while executing (2026-12-13):

| Finding | User impact and next change | Effort / risk | Evidence |
| --- | --- | --- | --- |
| FIXED (`51ea520`): the date field cut long Greek dates at 28px | `screens-large-text.spec.ts` fails at 28px for `expense-form`, `income-form` and `transaction-edit` in all four looks, on `f94ebfc` before any of these plans and after them. The spec reports `"13 Δεκεμβρίου 2026"` as cut text, so it depends on the date: Greek December is one of the longest month names. Let the date button wrap (`h-auto min-h-* whitespace-normal`, the CLAUDE.md large-text rule for a Button whose label can grow) and pin it with a fixed long date in the spec | S / low | `e2e/screens-large-text.spec.ts`, failing at 28px on 2026-12-13 |

### Considered and rejected (2026-12-12)

- Renaming `src/common/components/common/`: about 100 importers. Moving out the five components only one feature uses is enough.
- Moving `src/constants/`: it is documented, and react-typescript-style-guide.com defines that folder as app-wide constants and utilities.
- A global move to PascalCase folders, or sweeping the 3,635 old house-lint findings: old code stays until it is touched.
- Rewriting the setter-taking optimistic shapes in `dataOps/helpers.ts`: they are the documented rollback contract.
- Rewriting `usePwaUpdate` or `usePullToRefresh`: risky, tested, and the update path has had incidents before.
- A generic list manager for tags and categories: there are only two cases.
- A typed Supabase client: L effort, worth a spike only.
- Renaming `src/constants/forecast.ts` (020): it is still live, with five importers including Today's guidance.
- Rewording "financial space" in SQL and in `useOfflineSync.ts`: the RLS predicate keeps its documented name, and 024 owns the offline file.
- The shared Edge auth helper (030, first half): every shape that shares the guard needs either an early return the house rules ban (house-lint flags a mid-function null guard too) or re-indented handler bodies, which makes every old line of the payment and account-deletion handlers count as new. Nine duplicated lines are cheaper. 030 kept the new handler tests that pin both session checks.
- Folding `useAmountPad`'s `MAX_CENTS` into 030's named ceilings: it is the same ceiling in cents, and the house rules want a flat literal there.

Not audited this round: runtime behaviour on a device, SQL suites against a fresh database, and the Swift brand renderer. None of the plans has been executed. The agents that wrote them ran reads and greps only, so every test and type snippet in them is unrun until an executor runs it.

## Open plans

The [simplification roadmap](simplification-roadmap.md) records the 2026-11-24 scan against `fd2592e`. It covers the application, test fixtures, backend, build and release tooling, and the Swift brand renderer.

| Plan | Change | Priority | Effort / risk | Status |
| --- | --- | --- | --- | --- |
| [006](006-align-style-checks.md) | Align style guidance and CI checks | P1 | Small / low | DONE (`7bc5772`) |
| [007](007-make-history-readiness-explicit.md) | Give transaction history one readiness status | P1 | Medium / medium | DONE (`1684761`) |
| [009](009-own-the-receipt-preview-lifetime.md) | Give each receipt preview one URL lifetime | P1 | Small / low | DONE (`ad84998`) |
| [010](010-read-push-settings-once.md) | Reuse the push batch's notification settings | P2 | Small / medium | DONE (`74ec40e`), deploy `send-push-notifications` by hand |

## Security plans (2026-12-06 audit of `a7c0d91`)

Four parallel read-only audits: Edge Functions and Stripe, database and RLS, frontend and PWA, supply chain and CI. No critical or high finding. RLS on all 17 tables, webhook signature, redirect URLs, CORS, CSV export escaping, source maps and backup encryption all hold.

| Plan | Change | Priority | Effort / risk | Status |
| --- | --- | --- | --- | --- |
| [011](011-clear-local-data-on-sign-out.md) | Sign-out removes cached financial data, failed sign-outs are reported | P1 | S / low | DONE |
| [012](012-complete-account-deletion.md) | Account deletion closes the open checkout and removes every receipt | P1 | M / med | DONE |
| [013](013-harden-database-triggers-and-grants.md) | Owner guard before definer triggers, category cap on retype, anon grant sweep | P1 | M / med | DONE |
| [014](014-scrub-sentry-replay-urls.md) | Session Replay URLs scrubbed like every other Sentry payload | P2 | S / low | DONE |
| [015](015-harden-stripe-functions.md) | Webhook cancels orphaned subscriptions, terminal status stays final, no PII in logs | P2 | M / low | DONE |
| [016](016-repo-and-header-hygiene.md) | Ignore secret-shaped files, drop CI token, SECURITY.md, Permissions-Policy, import size cap | P2 | S / low | DONE |

The six plans share no files and can run in parallel. 013 and 015 add migrations (`20261206100000`, `20261206110000`) that only CI can run, there is no Docker locally. 012 and 015 change Edge Functions that need a manual `supabase functions deploy`.

### Owner actions (settings no plan can change)

Done 2026-12-06:

- `main` ruleset "Protect main" blocks force-push and deletion. CodeQL default setup, Dependabot alerts, private vulnerability reporting and SHA-pinned actions are on.
- Netlify: fork deploy previews already require approval. `SENTRY_AUTH_TOKEN` is an organization token, which Sentry limits to releases and source maps.
- Cloudflare: the "Netlify Budgard" token went from 25 account-wide permissions to Cache Purge on budgard.com only. The next deploy purged successfully.
- The cron secret was rotated on 2026-09-25 at 13:01 UTC, right after the Vault migration. No `cron.job_run_details` row holds a credential, so nothing was deleted.
- The CSP `connect-src` names the Sentry project's ingest host instead of `https://*.sentry.io`.

Left off on purpose:

- Required status checks stay off the ruleset: work lands on `main` by direct push, and a required check would refuse every push before CI ran.
- PKCE stays off on purpose: a magic link opened in Mail lands in Safari, not the installed PWA, and PKCE would then fail the sign-in because the code verifier lives in the PWA's storage.

### Considered and rejected

- Webhook price allowlist: rotating or grandfathering a price would silently stop granting Pro to paying users, and the threat needs Stripe dashboard access.
- Atomic open-checkout-session swap: only the user can race their own two plan buttons, against their own card, inside a 5-per-10-minutes rate limit.
- Per-account cap on recurring income: a product decision, not a security fix.
- `/tmp` path in the backup-monitor installer: single-user Mac, the plists hold paths only.
- HSTS preload, `Cross-Origin-Resource-Policy`: a lasting commitment or a crawler risk for little gain.
- Rewriting every older definer function to an empty `search_path`: not reachable through PostgREST; 013 corrects the doc instead.

Run 006 first so later packets use consistent checks. The other three packets can be scheduled independently. Finish 007 before extending the Activity export gate or consolidating transaction reconciliation.

S is hours and M is roughly a day before review. Run each plan's drift and verification checks before updating its status. Leave implementation work uncommitted.

## Performance plans (2026-12-07 audit of `4c6ef7e`)

Measured, not guessed: a production build from an isolated copy, the bundle budgets, the live site, the Supabase performance advisor and the live row counts. Then two read-only code audits (React runtime, Supabase data layer), with every cited line re-read before it landed here. Checked against Supabase's RLS performance guide, web.dev on LCP, Vite 8, Astro's islands docs and Netlify's guidance on Cloudflare.

Verdict: the network and database are in good shape. The live HTML answers in about 100 ms and assets come from Cloudflare's cache in about 45 ms, Brotli, HTTP/2 and 3. Every RLS policy already uses the `(select ...)` initPlan form, and the advisor reports no `auth_rls_initplan` finding. The cost sits in the client: what the landing page loads before it can paint, and work the app redoes on every tab switch and resume.

| Plan | Change | Priority | Effort / risk | Status |
| --- | --- | --- | --- | --- |
| [017](017-paint-the-landing-without-waiting.md) | Landing hero paints without the JS fade, sign-in and install dialogs load on demand. Measured: landing startup 280.6 → 217.2 kB gzip | P1 | S / low | DONE |
| [018](018-stop-per-render-work-in-the-app-shell.md) | No snapshot parse per render, hoisted tab elements, cached number formatter, fixed insights memo, stable date within a band | P1 | S / low | DONE |
| [019](019-keep-unchanged-rows-on-refetch.md) | A resume refetch that changed nothing keeps row identity, re-renders nothing and skips the snapshot rewrite | P2 | M / med | DONE |

The three share no files and can run in parallel. 018 and 019 together cover most of what a resume costs today. None needs a migration or an Edge Function deploy.

Baseline at `4c6ef7e`: critical path 187.9 / 190 kB (99%), landing startup 280.6 / 288, authenticated startup 339.3 / 375, precache 490.6 / 565. Scale: 6 accounts, the largest with 933 expense rows (about 600 KB of JSON) in the 12-month window.

### Further performance findings (not planned yet)

| Finding | Next change | Effort / risk | Evidence |
| --- | --- | --- | --- |
| Activity rows re-render on every navigation and write | `memo` the row with id-taking handlers, clone in `normalizeType` only when `type` differs, set the two `view-transition-name`s only on the tapped row. Profile on an iPhone first | M / med | [ActivityFeed rows](../src/pages/activity/components/ActivityFeed.tsx#L176), [per-row names](../src/pages/activity/components/ActivityTransactionRow.tsx#L59), [row clone](../src/pages/activity/hooks/useActivityFeed.ts#L41) |
| Snapshot write is synchronous and can hit the quota | After 019, schedule the save at idle; later move the store to IndexedDB. A quota error silently deletes the snapshot and every launch boots network-first | M / med | [saveDataSnapshot](../src/constants/dataCache.ts#L131) |
| Full-history sorts with `localeCompare` for four recent rows | Plain `<` on ISO strings, a linear top-4 scan for Today, merge two sorted lists in Activity | S / low | [buildRecentActivity](../src/pages/today/hooks/useTodayGuidance.ts#L249), [feed sort](../src/pages/activity/hooks/useActivityFeed.ts#L255) |
| Activity search scans all time per keystroke | Precompute a lowercase key per row, `useDeferredValue` on the query, reset `visibleCount` on new results | S / low | [filter](../src/pages/activity/hooks/useActivityFeed.ts#L213) |
| Offline replay downloads the window twice | Merge the rows the replay already returns instead of `refreshExpenses` + `refreshIncomes`, which also race the visibility refetch | S–M / low–med | [reportSync](../src/common/hooks/useOfflineSync.ts#L24) |
| Saving with extra tags takes four sequential requests | Skip the no-op `expense_tags` delete on a create, drop the embed from a write that is re-selected anyway | S / low | [createExpense](../src/pages/expenses/expensesApi.ts#L93) |
| Pull-to-refresh with history loaded re-reads everything sequentially | Refresh the recent window, reconcile the tail in the background | M / med | [readWindowStart](../src/common/hooks/data/dataFetch.ts#L47), [paging](../src/common/api/dataAccess.ts#L100) |
| Fonts start after the JS render on a cold landing visit | Preload the display face's latin subset from the build, add metric-matched fallbacks. Greek subsets make the choice less obvious, so measure | S / low | [fonts.css](../src/design/fonts.css) |
| Teaching a rule rewrites every matching row, then refreshes everything | `IS DISTINCT FROM` guard in the RPC, patch local state from returned ids | S–M / low–med | [RPC](../supabase/migrations/20260831161403_add_transaction_review_and_rules.sql#L264), [refresh](../src/common/hooks/dataOps/useTransactionReviewOps.ts#L72) |
| Recurring expenses and incomes are two queries on one table at boot | One `.in('type', [...])` read split on the client | S / low | [recurringApi](../src/pages/recurring/recurringApi.ts#L9), [dataDeferred](../src/common/hooks/data/dataDeferred.ts#L10) |

**Re-checked after 2.20.3, all deferred.** None of the ten earns its change yet. 019 and 018 already remove most of what a resume or tab switch triggered, so the sorts, the Activity re-render and the snapshot write now run only when data really changes. Per item:

- Activity row memo: unmeasured. It needs id-taking handlers and per-tap transition names, so it is not a simple change. Profile on a phone before planning.
- Snapshot write: since 019 it only runs on a real change. The largest snapshot is about 600 KB, far from the roughly 5 MB quota.
- `localeCompare` sorts: about 1,000 rows, memoized, and recomputed only when data changes. A few milliseconds at most.
- Activity search: about 1,000 rows times a few string checks per keystroke, roughly a millisecond.
- Offline replay double fetch: rare (only after offline writes), and the fix needs temp-id reconciliation.
- Extra-tag saves: Pro-only and rare, and the delete is needed on a replayed create, so skipping it needs a new branch for one round trip.
- Pull-to-refresh full history: the largest account is about 1,200 rows in all, two pages.
- Font preload: `font-display: swap` already lets text paint before the font arrives. Preloading would need a build-time step for hashed URLs and a choice between subsets.
- Rule apply rewrite: a rare action, and the fix needs a migration.
- Two recurring queries: one request saved out of about eleven, which run in parallel.

Revisit when an account passes about 5,000 rows, or when an on-device profile shows one of these.

**Scale-dependent, not worth doing at 6 accounts.** Revisit at a few hundred: the hourly push batch computes every user's alerts and drops 23/24 of them in JS, and looks up devices one user at a time ([batch](../supabase/functions/send-push-notifications/index.ts#L263)); write-side `WITH CHECK` still calls `can_access_financial_space(user_id)` per written row ([policies](../supabase/migrations/20261129100000_drop_removed_features.sql#L74)); the keyset `.or()` cursor has no range bound for the index; the import reconciliation uses `abs(date - date)`; the receipt quota `LIKE` scan; `expenses_date_idx` and the three indexes the advisor reports unused; `checkout_attempts` has no primary key.

### Direction

- **Prerender the landing page.** It is client-rendered, so even after 017 a first visit downloads about 217 kB gzip before any content. Static HTML (an Astro site like the owner's other projects, or a build-time `react-dom/server` render of `LandingPage` into `index.html`) would paint on the HTML alone. The catch is that `/` is also the installed PWA's `start_url`. Installed users get the app shell from the service worker's `navigateFallback`, but a signed-in user opening `/` in a browser would see landing markup first. This touches the boot and update path that has had incidents before. Spike before planning.
- **Delta sync.** 019 stops the re-render. The 600 KB download per resume only goes away with an `updated_at` column (trigger-maintained) plus a change counter or delete tombstones, so a resume can ask "what changed since T". It is a migration plus offline-queue reconciliation work, L.
- **React Compiler.** `eslint-plugin-react-hooks` 7 already enforces the compiler's rules at error level, so the codebase is close to compiler-ready. It would make 018's hoisting and most of the Activity memo work automatic. Measure the bundle and render cost before adopting it.

### Considered and rejected (performance)

- Switching `minify: 'terser'` to Vite 8's default Oxc: build-time only. No published size comparison exists, and terser's `drop_console` is in use.
- Removing Cloudflare from in front of Netlify: Netlify discourages the proxy, but this setup is deliberate (404 cache rule, purge plugin), and the live numbers are good.
- Rewriting RLS read policies for initPlan caching: they already use it.
- New `manualChunks` groups: they regressed the critical path before (see the comment in `vite.config.ts`).
- Virtualizing Activity: rows reveal 20 at a time. Memoize rows first, then measure.
- Zod Mini: invasive schema rewrite. 017 takes Zod off the landing, and the 24 kB it adds to the authenticated startup serves quick-add, which must not wait on a chunk.

Not audited: Settings, Review, onboarding and the CSV import UI at runtime, service-worker runtime behaviour, and on-device profiling. Every millisecond figure above is an estimate from code, not a trace.

## Further findings

| Finding | User impact and next change | Effort / fix risk | Evidence |
| --- | --- | --- | --- |
| Preserve edits made during offline replay | Replay deletes a queued create using the ID it read before sending the request. An edit can be merged into that same entry during the request and then be lost, or a delete can be canceled locally while the create still lands. Claim entries atomically and retain dependent operations after a create has been claimed. The newer client UUIDs already make retries of the create idempotent. | M / Medium | [Replay acknowledgment](../src/common/hooks/useOfflineSync.ts#L112), [queue reconciliation](../src/constants/offlineQueue.ts#L267), [idempotent creation](../src/pages/expenses/expensesApi.ts#L88). Source trace. |
| Reapply pending work after relaunch | Boot hydrates a trimmed, debounced snapshot. A queued change can disappear, revert, or reappear in the wrong state if that snapshot predates it. Use queue operations as the durable overlay for the active actor and owner. | M / Medium | [Snapshot hydration](../src/common/hooks/data/useDataLayer.ts#L46), [snapshot trim](../src/constants/dataCache.ts#L140), [current merge](../src/common/contexts/dataContextHelpers.ts#L34). Source trace. |
| Infer statement date order once per file | CSV and QIF can interpret `03/14/2026` as March 14 and `03/04/2026` as April 3 in the same file. Infer one order from reliable rows and offer a choice when dates are ambiguous. | M / Medium | [CSV date parsing](../src/common/components/csvImport/utils/csvValues.ts#L41), [QIF date parsing](../src/common/components/csvImport/utils/statementImport.ts#L217). Reproduced. |
| Save a transaction rule and its effects together | Teaching a rule inserts it, applies it to history, and marks the source reviewed in separate requests. A later failure can leave an active rule while the unique matcher blocks the exact retry. Make the action atomic and give retries a stable identity under existing RLS. | M / Medium | [Insert and apply](../src/common/api/transactionRuleService.ts#L23), [review action](../src/common/hooks/dataOps/useTransactionReviewOps.ts#L55), [unique matcher](../supabase/migrations/20260831161403_add_transaction_review_and_rules.sql#L25). Source trace. |
| Show cash flow for income-only ledgers | Pro Trends exits early on an empty expense list. Income can be present while cash flow sits behind a first-expense prompt. Derive section readiness and year choices from the relevant transactions. | M / Low–medium | [Trends overview](../src/pages/analytics/AnalyticsView.tsx#L47), [year list](../src/pages/analytics/hooks/useAnalyticsData.ts#L87). Source trace. |
| Correct the documented history refresh behavior | The architecture guide says routine refresh includes previously loaded history. The current implementation intentionally re-fetches the recent window and retains the older tail unless the user manually refreshes. Update the two conflicting descriptions when touching history docs. | S / Low | [Architecture guide](../docs/architecture.md#L145), [refresh bounds](../src/common/hooks/data/dataFetch.ts#L45). Source trace. |

## Product opportunities

- **Make import flow directly into Review.** Offer a visible link after a successful import and use the existing transaction editor for one-off corrections from Review. Keep “Teach a rule” for changes intended to affect future or matching past transactions. [Import completion](../src/common/components/csvImport/hooks/useCsvImportFlow.ts#L127), [review actions](../src/pages/review/components/ReviewTransactionRow/ReviewTransactionRow.tsx#L66).
- **Help users detect overlapping statements.** Capture the existing OFX/QFX transaction identifier when an account can be reliably identified. Show possible matches for CSV and QIF for confirmation so identical legitimate purchases remain valid. This protects re-imports across separate sessions. [OFX fixture](../src/common/components/csvImport/utils/__tests__/statementImport.test.ts#L14), [parser](../src/common/components/csvImport/utils/statementImport.ts#L65).
- **Add a self-contained recovery view for pending offline changes.** Surface items needing attention and explain which changes will sync. Today the UI exposes an aggregate count and replay can ultimately drop a failed entry. Design this after replay and relaunch handling are reliable. [Pending banner](../src/common/components/common/OfflineBanner.tsx#L7), [retry cap](../src/common/hooks/useOfflineSync.ts#L129).

## Verification and coverage

- Passed 2,005 Vitest tests across 236 files, 17 backup tests, and six dependency-audit tests. Typecheck, ESLint, Prettier, production reachability, and API usage checks passed.
- Production-mode build from an isolated source copy passed all bundle budgets. Landing startup measured 283.7 kB gzip against a 285 kB threshold. Authenticated startup measured 366.7 kB against 375 kB. Precache measured 552.7 kB against 565 kB. These are build measurements.
- Frozen dependency checks passed for all six Edge Functions. The registry audit reported zero blocking frontend advisories and no known advisory in the six Edge Function graphs. It reported three frontend tooling advisories.
- The audit traced daily budgeting, History, CSV imports and exports, Review, offline launch and replay, plus a sample of billing and backend boundaries. Browser journeys, real-device iOS behavior, local SQL integration suites, and production data and configuration remain unverified.

## Considered trade-offs

- Expanding offline writes to other domains is outside scope. The app's documented queue and replay contract covers expenses and incomes.
- Bank connectivity needs a configured provider, and the existing statement-import flow gives a grounded path to improve today.
