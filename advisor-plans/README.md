# Budgard advisor plans

Open plans and open findings from the 2026-11-24 audit of `main`, checked against the code on 2026-11-29. Evidence links point at current source and may have moved a few lines.

## Open plans

The [simplification roadmap](simplification-roadmap.md) records the 2026-11-24 scan against `fd2592e`. It covers the application, test fixtures, backend, build and release tooling, and the Swift brand renderer.

| Plan | Change | Priority | Effort / risk | Status |
| --- | --- | --- | --- | --- |
| [006](006-align-style-checks.md) | Align style guidance and CI checks | P1 | Small / low | Planned |
| [007](007-make-history-readiness-explicit.md) | Give transaction history one readiness status | P1 | Medium / medium | Planned |
| [009](009-own-the-receipt-preview-lifetime.md) | Give each receipt preview one URL lifetime | P1 | Small / low | Planned |
| [010](010-read-push-settings-once.md) | Reuse the push batch's notification settings | P2 | Small / medium | Planned |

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
