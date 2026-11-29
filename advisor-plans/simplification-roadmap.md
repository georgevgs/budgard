# Budgard codebase simplification roadmap

Audited `main` at `fd2592e` on 2026-11-24. The first packet aligns CI with the existing rules. The next packets simplify history readiness, account and debt details, receipt previews, and push scheduling. Use the working application and existing tests as the baseline for each packet.

## Inventory

The all-lines scan selected 935 tracked TypeScript and JavaScript paths. It reported 8,186 diagnostics across 705 files. A line can trigger several rules. The count measures existing lint findings, so use it to find clusters and track progress. A separate scan reported nine findings in the Swift brand renderer.

| Area | Diagnostics | First area to inspect |
| --- | ---: | --- |
| Application TypeScript and React | 6,596 | Shared hooks and components, then Net Worth, Today, Trends, Expenses, Activity, and Settings |
| Tests and fixtures | 994 | Vitest invariants and mocks, Playwright routes and fixtures |
| Supabase Edge Functions | 308 | Shared helpers, push worker, then each Stripe and account endpoint |
| Build, public and maintenance scripts | 288 | Backup helpers, Vite and plugins, then public recovery and worker scripts |
| Swift | 9 | Brand renderer argument validation and bitmap configuration |

The most frequent findings are early returns (1,983), comparison ordering (1,107), implicit negation (1,084), comment voice (803), and abbreviated names (714). The 420 render-helper diagnostics and 40 setter-argument diagnostics identify places to review component responsibilities. Check those sites alongside request ownership and duplicated logic. Start from the house rules in `~/.agents/AGENTS.md`, the [repo rules](../AGENTS.md), and the [component conventions](../docs/style-guide.md).

Reproduce the style inventory from the repo root. The scan is expected to report historical findings. Normal `house-lint` checks additions against Git and remains the gate for each packet.

```sh
git ls-files -z -- '*.ts' '*.tsx' '*.js' '*.jsx' '*.mjs' '*.cjs' |
  xargs -0 ~/.agents/house-style/bin/house-lint --all-lines
~/.agents/house-style/bin/house-lint --all-lines design/brand/render-svg.swift
```

## First five packets

| Order | Packet | Expected result | Main verification |
| --- | --- | --- | --- |
| 1 | [006. Align style guidance and CI checks](006-align-style-checks.md) | The formatter runs in CI and lint messages give house-approved fixes. | Existing format and lint commands |
| 2 | [007. Give transaction history one readiness status](007-make-history-readiness-explicit.md) | Pro Trends offers retry when older history fails. Activity retains recent rows and annual export waits for success. | Deferred read tests, Trends retry, export and offline regressions |
| 3 | [008. Keep account and debt detail sheets current](008-keep-detail-sheets-current.md) | Both sheets read the latest record and share the same abortable history lifecycle. | Consecutive saves, entity switches, late results and retry |
| 4 | [009. Give each receipt preview one URL lifetime](009-own-the-receipt-preview-lifetime.md) | Late downloads cannot leak an object URL. Reopening or retrying can recover from a decode error. | Viewer and storage-service tests |
| 5 | [010. Reuse the push batch's notification settings](010-read-push-settings-once.md) | One paged read drives preferences, event hours, and daily reminders. | Push batch and delivery tests, frozen Edge checks |

After 006, the others can run independently. Schedule Activity export and shared reconciliation after 007 because they use its status or history-loading path.

## Next packets with source evidence

| Priority | Proposed packet | Implementation and proof |
| --- | --- | --- |
| P1 | Activity export completeness | Use the history status and one derived period model for filtering, download eligibility, and filename. A Pro all-time or cutoff-crossing export currently downloads any rows already loaded. Test recent-only export, pending and failed old history, and completion after retry. [Period gate](../src/pages/activity/ActivityView.tsx#L47), [download handler](../src/pages/activity/hooks/useActivityCsvExport.ts#L20). |
| P1 | One transaction reconciliation path | Factor the repeated queue and local-write overlay from primary and targeted refresh. Keep full replacement, recent-window replacement, and older top-up as explicit modes. Prove with a delayed older read that a deleted transaction stays deleted and a concurrent edit survives. Land after 007. [Primary refresh](../src/common/hooks/data/dataFetch.ts#L74), [targeted refresh](../src/common/hooks/data/dataRefresh.ts#L30), [older top-up](../src/common/hooks/data/dataHistory.ts#L40). |
| P1 | Offline claim and replay | Write claim and reconciliation state in one IndexedDB transaction per entry. Once a create may have reached the server, keep later edits and deletes as dependent queue entries. Specify crash recovery, cross-tab claim ownership, stable UUID retries, and compatibility with older `__tempId` records before changing replay. Test a delayed create with each dependent action, two tabs, auth/owner scoping and reconnect. Keep the actor and ledger stamps, FIFO order and expense/income limit. Follow with a separate durable relaunch overlay packet. [Replay and acknowledgment](../src/common/hooks/useOfflineSync.ts#L110), [queue reconciliation](../src/constants/offlineQueue.ts#L267), [snapshot hydration](../src/common/hooks/data/useDataLayer.ts#L52). |
| P1 | Preserve category cap drafts during saves | Keep edited overrides against the live provider values, distinguish an empty clear from no edit, wait for every write to settle, and use per-category optimistic identity. Add tests for one failure while a sibling is pending, parallel new caps, and retry of failed edits. Keep `useMutationRunner`. [Draft reset](../src/pages/plan/hooks/useCategoryBudgetDrafts.ts#L39), [save lock](../src/pages/plan/hooks/useCategoryBudgetDrafts.ts#L111), [optimistic identity](../src/common/hooks/dataOps/useBudgetOps.ts#L37). |
| P2 | Pin remaining production embeds to foreign keys | Keep the feature-root query layout and current aliases. Replace shared bare category and nested tag embeds with table-specific selections that cite actual constraints. Update fixture recognition and verify response shape with local PostgREST against a fresh migration replay. Retain the legacy compatibility migration for cached bundles. [Shared selections](../src/common/api/dataAccess.ts#L10), [Review example](../src/pages/review/reviewApi.ts#L27), [legacy tag migration](../supabase/migrations/20260731165831_restore_legacy_tags_embed.sql). |
| P2 | Settings section ownership | Give each section a component that owns its hooks and side effects. The index currently starts push-state detection and settings handlers before resolving which route is needed. Preserve named paths, the connections alias, headers, and the notifications `OnDemandData` boundary. Verify with the preferences and statement-import journeys and assert the index leaves push lookup idle. [Route component](../src/pages/settings/SettingsView.tsx#L41), [push effect](../src/pages/settings/hooks/usePushNotifications.ts#L49). |
| P2 | Trends category aggregation | Reuse a feature-local category identity resolver, aggregate monthly totals and counts together, and derive the open drill-down total from current rows. Verify missing category IDs, refunds, and a live change to the open category. Keep spending and cash-flow populations distinct. [Yearly aggregation](../src/pages/analytics/hooks/useAnalyticsData.ts#L261), [monthly breakdown](../src/pages/analytics/components/MonthDrillDown.tsx#L51), [dialog data](../src/pages/analytics/components/AnalyticsDrillDownDialogs.tsx#L28). |
| P2 | Statement date policy | Parse CSV and QIF date parts once per row and infer the order once per file when an unambiguous date establishes it. Define the behavior for ambiguous and mixed files before changing the preview. Preserve ISO and OFX rules, supported QIF separators, export transaction types and amount-sign conventions. Audit the two amount parsers separately because their precision and sign contracts differ. [CSV date parsing](../src/common/components/csvImport/utils/csvValues.ts#L41), [QIF date parsing](../src/common/components/csvImport/utils/statementImport.ts#L217), [statement amount parsing](../src/common/components/csvImport/utils/statementImport.ts#L162). |
| P2 | Atomic multi-step writes | Plan expense splitting and teaching a rule as separate append-only SQL packets. Preserve amounts, row metadata and ownership and let one mutation-runner operation reconcile the returned rows. Add local SQL tests that fail a later write and verify rollback. For rule application, also verify retry identity and the reviewed state. [Expense split](../src/common/hooks/dataOps/useExpenseOps.ts#L409), [rule application](../src/common/api/transactionRuleService.ts#L23). |
| P2 | Share monthly alert totals | Use a new migration with one shared totals query behind the existing 80% and 100% RPC signatures. Verify exact thresholds, overlap suppression, date windows, excluded rows and service-role grants with executed SQL tests. Each existing RPC still runs independently. [Monthly budget alert queries](../supabase/migrations/20261112130000_count_loan_payments_in_budget_alerts.sql#L17). |
| P3 | Share the backup manifest contract | Share the existing format number and required paths between writer and verifier. Preserve format-1 archives, checksum verification, and offline recovery. Add one missing-file fixture and run the backup unit suite. [Manifest writer](../scripts/backup.mjs#L234), [archive verifier](../scripts/backup/verify.mjs#L13). |

## Roll out the rules across the rest of the repository

Each row is a series of reviewable packets. Finish one route, shared contract, worker, or tool per diff. For source where a full mechanical pass is worthwhile, run `house-lint --all-lines` on the named files and resolve findings in that scope. Separate mechanical changes from behavior changes when that makes the review easier. Later packets can use the measured baseline to choose the next cluster.

| Source surface | Order and checklist | Local proof |
| --- | --- | --- |
| `src/common/hooks`, `contexts`, `api`, `src/types` | Start with history and queue state. Move through operations one entity at a time, keeping the mutation runner, optimistic rollback, complete return types and explicit query dependencies. Preserve feature-owned API modules and the narrow data slices. | Data-layer, operation and service tests, `bun run audit:api`, offline and household journeys where available |
| `src/common/components` and routing, `src/App.tsx`, `src/AuthenticatedApp.tsx` | Start with components used by the active screen packet. Give render branches named default-export components and inputs value callbacks. Keep keep-alive tab mounting, scroll restoration, dialog close behavior, and the shared UI primitives' contract. | Component tests, `e2e/boot.spec.ts`, `e2e/scroll-navigation.spec.ts`, accessibility checks |
| `src/pages`, `src/constants`, `src/locales` | Activity and Expenses first, then Net Worth/Debts, Today/Trends, Plan/Recurring/Goals, Settings, and the lower-churn routes. Work in feature-local calculations, prop boundaries and ready/error/empty states. Keep formulas, Pro gates, route exits, token usage and translations covered by tests. | Feature suites and relevant journeys, paired English/Greek strings, use-case and rounding tests |
| `src/boot`, `src/config`, `public/*.js`, first-paint HTML | Treat boot, theme, recovery, push worker and cache versioning as linked behavior. Start from the source that generates each output. Check offline navigation and recovery before moving code across lazy boundaries. | Boot and worker suites, isolated build, bundle budgets, generated-file diff |
| `supabase/functions`, `supabase/migrations`, `supabase/tests` | Review each function with its Auth/RLS, grant, owner, and delivery contracts visible. Apply runtime style in the function being changed and put current SQL improvements in append-only migrations. Keep paired policy invariants and exact import maps. | Frozen Edge checks, invariant tests, CI's local Supabase replay and SQL suites |
| `src/test`, colocated tests, `e2e` | Migrate fixtures and test naming alongside a feature packet. Make failure assertions visible, use controlled deferred work for races, and keep fixtures representative of PostgREST and offline data. | Vitest, the relevant Playwright projects and precise failure checks for new regressions |
| `scripts`, `plugins`, root config and `.github/workflows` | Start with 006 and the backup manifest. Keep one owner for build, recovery and audit inputs. Review protected paths before refactoring each script and cache boundary. | Backup and audit tests, production reachability, API usage, bundle budgets and CI parity |
| `src/design`, `src/index.css`, `design/brand`, public assets | Review source tokens, generated CSS and brand artifacts as a pipeline. For the standalone Swift CLI, simplify branch-assigned values and validations using the Swift house rules. Keep its exit codes, dimensions and opaque/transparent output covered with temporary-file checks. | Token and brand invariants, Swift CLI smoke checks with temporary PNGs, generated-file diff |
| Documentation and static or generated inputs | Update architecture guidance as a contract changes. Apply generator rules to outputs, immutable-history rules to applied migrations, and vendoring rules to shadcn primitives. Track approved exemptions separately from application diagnostics. | Agent-doc parity, localization parity, clean generated diff, locked graph checks |

## Verification and limits

- Run `bun run typecheck`, `bun run lint`, `bun run test`, `SENTRY_AUTH_TOKEN= bun run build`, `bun run format:check`, `~/.agents/house-style/bin/house-lint`, and `git diff --check` for implementation packets. Format touched files. Run focused behavior checks for the paths being changed.
- Use `bun run edge:check` for Edge changes, CI's fresh local Supabase commands for SQL changes, `bun run test:backup` for backup changes, and `bun run budget` after any build or routing changes. Changes to protected generated files come through their generators.
- Record the scoped all-lines diagnostics before and after each cleanup packet. Finish the rollout when active source passes the applicable checks or each remaining exception points to a documented rule, such as vendored UI or applied migration history. Keep the existing local delta gate throughout.
- At `fd2592e`, the preceding change passed typecheck through the build, lint, format, house lint, 2,020 Vitest cases and seven offline/import Chromium cases. The audit reran 173 focused tests covering the first five packets. Knip reported configuration hints, and the API audit checked 99 members.
- The census covered tracked source and tooling. Manual tracing focused on the paths cited above. Hosted data, full browser and device behavior, actual notification delivery, backup restore drills, and local SQL replay were outside this scan.
