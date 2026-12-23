# Architecture

> **`CLAUDE.md` / `AGENTS.md` in the repo root is the authority.** They are the
> same generated rulebook and every agent loads one of them. This document is
> the expanded form of one of its sections — if the two ever disagree, the
> rulebook wins and this file is the one to fix.

This document defines how the application is structured.  
Follow these patterns when adding or modifying features.

---

## Overview

Budgard is a **PWA expense tracker** built with:

- React 19 + TypeScript + Vite
- Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- TailwindCSS + shadcn/ui

Deployed on Netlify.

---

## High-Level Architecture

The app follows a **client-driven architecture** with:

- Context-based global state
- Service layer for all external calls
- Hooks for business logic
- Feature-based component structure

---

## Routing

The signed-out router is defined in `src/App.tsx`; authenticated route objects,
guards and the keep-alive tab layout live under `src/common/components/routing/`.
Every lazy page is declared once. The signed-in pages are in
`routing/lazyRouteModules.ts`. The tab module loaders and the first-tab preload
(`loadInitialTab`) are in `routing/tabLoaders.ts`, and the four public pages are
in `routing/publicPages.ts`. Those two files are small on purpose: `App.tsx`
imports only them, because importing `lazyRouteModules.ts` would pull the whole
signed-in page graph into the entry chunk. The tab paths, the legacy redirects
and the legal paths are listed once in `src/constants/routes.ts`, and both
routers read them. The two route tables stay separate for the same reason, the
signed-out shell must not import the signed-in router.

- All routes are **lazy-loaded**
- Route protection handled via wrappers:

### Route Guards

- `PrivateRoute`
  - Redirects unauthenticated users → `/`
- `PublicRoute`
  - Redirects authenticated users → `/today`

### Routes

The four main tabs live in `src/constants/routes.ts` (`MAIN_TAB_PATHS`) because more
than one place has to know exactly which routes are tabs. `MainTabsLayout`
mounts each tab when first visited and hides inactive tabs. The tab elements
are module constants, so a navigation does not re-render the hidden tabs. It lives in
`AuthenticatedLayout` beside the route outlet, so opening a secondary screen
also preserves tab filters and loaded rows. `common/components/routing/hooks/useRouteScrollRestoration` records
scroll positions while each route is visible and restores them on navigation.
`getOwningTab` in `src/constants/routes.ts` supplies both the dock's active section
and the Back button's fallback when a secondary screen is opened directly.

| Route                            | Component             | Access          |
| -------------------------------- | --------------------- | --------------- |
| `/`                              | LandingPage           | Public          |
| `/privacy`, `/terms`, `/contact` | legal pages           | Public          |
| `/today`                         | TodayView             | Protected (tab) |
| `/activity`                      | ActivityView          | Protected (tab) |
| `/plan`                          | PlanView              | Protected (tab) |
| `/trends`                        | AnalyticsView         | Protected (tab) |
| `/t/:id`                         | TransactionDetailView | Protected       |
| `/review`                        | ReviewQueueView       | Protected       |
| `/recurring`                     | RecurringExpensesList | Protected       |
| `/plan/payday`                   | PaydayView            | Protected       |
| `/plan/start`                    | StartPlanView         | Protected       |
| `/plan/review`                   | ReviewPlanView        | Protected       |
| `/settings`                      | SettingsView          | Protected       |

`/expenses`, `/income` and `/analytics` are the pre-redesign paths. They stay
as permanent `LegacyRedirect`s to `/today`, `/activity` and `/trends` — old
push notifications and home-screen shortcuts still point at them, so they have
to keep resolving indefinitely.

---

## State Management

Uses the **React Context API**. Providers live in separate files from their
contexts so fast refresh keeps working: `*Provider.tsx` holds the component,
`*Context.tsx` holds `createContext` plus the consumer hooks.

### Root Composition

```
RootProvider
  └── AuthProvider                 # always mounted

AuthenticatedProviders             # behind the auth boundary only
  └── SubscriptionProvider
      └── UpgradeDialogProvider
          └── DataProvider         # remounts when the signed-in user changes
```

Data and billing have no consumers on the landing or legal pages, so their
providers sit behind the authenticated boundary — a signed-out visitor never
downloads or evaluates the data layer.

---

### AuthProvider (`common/contexts/AuthProvider.tsx`)

Responsible for:

- Managing the Supabase authentication session
- Listening to `onAuthStateChange`
- Backing `useAuth()`, exported from `contexts/AuthContext.tsx`, which also
  exposes `userId` (the session user's id, or `''` when signed out)

---

### DataProvider (`common/contexts/DataProvider.tsx`)

Holds global app state and fetches it after login. Every read is explicitly
scoped to `useAuth().userId`, which also keys the local snapshot cache. The
consumer hooks live in `contexts/DataContext.tsx`.

`useDataLayer` composes the reducer, session lifecycle, snapshot persistence,
and memoised context slices. `useDataLifecycle` owns one mutable request
session per signed-in user; its helpers read that session only in effects
and action callbacks. Disposing it aborts primary, secondary and history reads
and invalidates late refresh results and retry actions. The public setters and
action identities stay stable while data changes.

Household sharing was removed from the app and the database: every finance
table is still scoped through `private.can_access_financial_space()`, which
now resolves to the caller's own id, and the user id the client supplies is
never an authorization decision.

#### Fetch Strategy

The provider boots categories, planning data, and the **last 12 months** of
transactions. Older transaction history is explicit and on demand: Activity
requests it for all-time search or an older month, while Pro Trends requests
it when it mounts. Concurrent requests share one
keyset-paginated fetch. `historyStatus` (`idle`, `loading`, `ready`, `error`)
tells consumers where it stands, and only `ready` means the tail is present.
It is never written to the snapshot and resets to `idle` with the session.
Screens start a request only from `idle`, so a failure waits for an explicit
retry or a foreground resume instead of looping through an effect. A request
cancelled while the app is hidden stays `loading` and restarts on foreground.
Pro Trends shows a loading state until `ready` and a retry card on `error`, the
free tier keeps its recent window. Activity keeps recent rows visible on
`error` and shows its empty state only when `ready` with no transactions.
Routine foreground refreshes stay bounded unless the tail was already loaded.

Financial summaries retain a 30-second foreground freshness window. Overlapping
automatic refreshes share a request; manual refresh supersedes it and refreshes
all previously requested data. Once transaction history has loaded, refreshes
include it too so edits and deletions on another device do not leave a stale tail.
The reducer keeps the previous object for every row a refresh returns
unchanged (`reuseUnchangedRows`, for the row arrays in `ROW_KEYS`), so a refresh
that changed nothing re-renders nothing and schedules no snapshot write.

Templates and notification settings are requested by
`OnDemandData` only when their form or screen opens. Each domain shares in-flight
reads and revalidates after 30 seconds on opening/resume or on reconnect. Their
loading/error boundaries prevent editable defaults and false empty histories;
known cached domains remain available offline. Snapshots record which optional
domains actually loaded, while accepting older snapshots that fetched all of
them during boot.

#### Consumer hooks

Prefer the narrow ones — they re-render only when their own slice changes:

- `useDataConfig()` — slow-changing scalars (`isInitialized`, `monthlyBudget`,
  `defaultCurrency`, `defaultSavingsPct`)
- `useDataActions()` — stable setters and refresh callbacks
- `useExpensesData()`, `useIncomesData()`, `useCategoriesData()`,
  `useTagsData()`, and one per remaining domain

There is no combined `useData()` snapshot. Consumers subscribe to the narrow
slice they need so an unrelated data mutation does not re-render them.

---

## Data Mutations

All mutations go through the domain operation hooks in:

```
common/hooks/dataOps/
```

One hook per domain — `useExpenseOps`, `useIncomeOps`, `useCategoryOps`,
`useTagOps`, `useBudgetOps`, `useRecurringExpenseOps`,
`useRecurringIncomeOps`, `useTemplateOps`, `useSettingsOps`,
`useTransactionReviewOps`, `useTransactionRuleOps`, `useFeedbackOps`. Call the domain hook you
need directly; there is no composed `useDataOperations`.

### Responsibilities

- Perform CRUD operations
- Apply **optimistic updates**
- Roll back state on failure

### Flow

1. Update UI optimistically
2. Call service layer
3. If error → rollback previous state

### The shared shell: `useMutationRunner`

Every one of those writes is the same sequence, so it lives in one place —
`common/hooks/dataOps/useMutationRunner.ts` — and the domain hooks describe only what
differs. A mutation is declared, not spelled out:

```ts
runMutation({
  operation: 'createTag', // Sentry tag
  shouldSkip: !isInitialized, // the initialization guard
  errorMessage: t('...'), // shown with a "Try again" action
  successMessage: t('...'), // omit for writes that shouldn't announce
  optimistic: () => prependOptimistic(setTags, optimisticTag), // returns its undo
  perform: () => dataService.createTag(tagData, ownerId),
  commit: (saved) => setTags((prev) => replaceById(prev, temp.id, saved)),
});
```

The runner handles the rest: haptics, the Sentry tag, the rollback, the
retryable error toast, and rethrowing. The retry deliberately re-runs the
optimistic pass — by the time the user taps it, the rollback has already
happened.

Options that exist because real call sites need them:

- `successHaptic: 'none'` — settings scalars don't buzz; the control moving is
  the confirmation
- `isRetryable: false` — deleting an account or splitting an expense must not
  offer a one-tap re-run
- `offlineFallback` — return `true` to say the failure was handled (queued),
  so the runner resolves quietly instead of rolling back
- `commit` may be async when reconciling needs a follow-up read

The optimistic shapes, `prependOptimistic` and `removeOptimistic`, plus
`setScalarOptimistic` and `createLinkChange` (bills and categories moving
between allocations) live in `dataOps/helpers.ts`.
They capture the previous list **inside** the updater. Reducer updaters are
lazy, so rollback reads that captured value when its own updater runs.

Bulk imports use the runner with `isRetryable: false`. The import flow tracks
which expense/income half landed and owns the retry, so it cannot duplicate
rows from a successful half. Reconciliation failures are reported separately
and do not turn a completed insert into a failed import.

`useFeedbackOps` deliberately sits outside the runner: it reports with a plain
destructive toast, offers no retry, and carries an extra Sentry tag.

### Offline writes

When offline (or the server is down), writes are queued in IndexedDB and
reconciled on reconnect — see `constants/offlineQueue.ts`.

**Only expenses and incomes are queued.** `MutationType` in `offlineQueue.ts`
and the cases in `useOfflineSync` must stay in lock-step — a type queued with
no matching sync case is silently dropped — and `mutationEntity()` is written
for those two tables. Extending offline to another entity means adding its sync
case and its temp-id reconciliation, not just widening a union.

### PWA Cache Boundary

The service worker caches the app shell and immutable, content-versioned
assets. Supabase requests are always network-only: REST, Auth, Storage and Edge
Function responses can contain private, mutable data and Cache Storage is not
the source of truth for offline reads.

Offline data comes from the app-owned snapshot in `constants/dataCache.ts`, which is
scoped to the authenticated user. Never add a service-worker fallback for an
authorized API response; extend the user-scoped data cache instead.

---

## Service Layer

All external communication is centralized.

### Files

Sitewide, in `src/common/api/`:

- `dataService.ts` — the composed surface over every `<feature>Api.ts`
- `authApi.ts` — OTP request/verify and sign-out (sitewide: routing, settings,
  security and the login flow all call it)
- `receiptService.ts` — receipt upload/removal in Supabase Storage
- `feedbackService.ts` — append-only feedback/problem reports
- `subscriptionService.ts` — Stripe checkout/portal via edge functions
- `exchangeRateService.ts` — Frankfurter FX rates
- `transactionRuleService.ts` — merchant rules and review state
- `recurringSuggestionService.ts` — dismissals and import reconciliation
- `supabaseCrud.ts` — `rows` / `row` / `maybeRow` / `done`
- `keysetPagination.ts` — cursor paging for the transaction reads
- `categoriesApi.ts`, `tagsApi.ts`, `proApi.ts` — shared-module queries

At a feature root, one file per feature so an audit of what it reads and
writes is one file:

- `pages/<feature>/<feature>Api.ts` — expenses, income, recurring, review,
  settings
- `pages/plan/budgetApi.ts` — overall and per-category budgets
- `pages/plan/planApi.ts` — the optional full plan, see `docs/full-plan.md`
- `pages/settings/settingsApi.ts` also owns push-subscription persistence
- `pages/expenses/utils/ocr.ts` — Tesseract receipt scanning (Pro)

### Rules

- No direct Supabase calls outside a `<feature>Api.ts` or `common/api/` module
- These modules return typed data
- Errors must be propagated (not swallowed)

`supabaseCrud` owns only the tail every query shares: unwrap `{ data, error }`,
throw the error, cast the rows. It is deliberately **not** a query builder —
the Supabase chain stays spelled out at each call site, because the `select`
strings there name their foreign keys explicitly. A helper that assembled one
is exactly the bug that made the bare `tags` embed ambiguous and broke
months-stale PWA bundles with PGRST201.

## Transaction automation

Statement imports enter one pipeline:

1. Normalize the merchant and apply the highest-priority matching rule.
2. Mark the row `pending` and show it in `/review`.
3. Reconcile only exact recurring matches automatically; looser cadence
   patterns remain suggestions that require confirmation.

Settings → Imports and rules opens statement import
and lists owner-scoped transaction rules. Deletion uses `useTransactionRuleOps`
and the shared mutation runner; failure restores the removed row. The old
`/settings/connections` URL still resolves to this section.

## Product usage lifecycle

`productEventService` appends best-effort events with a fixed vocabulary. Feature
visits and completed OCR/import/export actions record no route parameters,
financial values, receipt text or free-form payloads. Clients cannot read the log.
The daily `prune-product-events-daily` cron deletes events older than 90 days via
the invoker-only private function. `bun run usage:report` (linked project)
returns rolling 30-day aggregates from `docs/product-usage-query.sql`; from an
unlinked checkout run the same query with `npx supabase db query --remote=<ref>`.
Missing events and zero surviving rows are not proof a feature was unused:
offline writes can be dropped and automatic recurring writes count as
transactions.

---

## Data Flow

1. User logs in (Supabase Auth)
2. `AuthProvider` updates session
3. `DataProvider` fetches the bounded boot dataset in parallel
4. Components consume state through the narrow slice contexts
5. User triggers mutation
6. The domain hook in `common/hooks/dataOps/`:
   - optimistic update
   - API call via service
   - rollback on failure

---

## File & Folder Structure

```
src/
  ├── assets/fonts/      # self-hosted woff2 faces
  ├── boot/              # pre-React guards + the inline head script
  ├── common/
  │   ├── api/           # dataService, query helpers, shared-module APIs
  │   ├── components/    # shared modules, each with private hooks/ and utils/
  │   │   ├── bento/     # BentoGrid / BentoTile / TileLabel
  │   │   ├── common/    # small shared pieces: page header, skeletons, 3D objects
  │   │   ├── charts/  categories/  csvImport/  pro/
  │   │   ├── layout/   # dock and shell controls
  │   │   ├── onDemandData/  # loading and retry wrapper for lazily loaded data
  │   │   ├── routing/  # routes, guards, tab persistence and shell hooks
  │   │   └── onboarding/  # shell-owned flow, not a route
  │   ├── contexts/     # Provider / Context pairs
  │   ├── hooks/        # shared hooks, data/ and dataOps/
  │   └── ui/           # vendored shadcn primitives
  ├── config/            # external integrations
  ├── constants/         # shared utilities and primitives
  ├── design/            # tokens, palette and generated styles
  ├── locales/           # en/ and el/ translation.json
  ├── pages/<feature>/   # view, components/, hooks/, utils/, validations, API
  ├── test/invariants/   # repo-wide guard tests
  ├── types/             # domain models
  ├── App.tsx            # public routes
  └── AuthenticatedApp.tsx
```

---

## Path Aliases

Configured in:

- `tsconfig.json`
- `vite.config.ts`

```
@/* → src/*
```

Use aliases for all internal imports.

---

## UI Layer

### Component Types

- **UI primitives**
  - Located in `common/ui/`
  - Generated via shadcn
  - Do not modify

- **Feature components**
  - Grouped by domain (expenses, categories, etc.)

---

### Styling

- TailwindCSS 4, configured **CSS-first** — there is no `tailwind.config.js`.
  The `@theme` block and custom variants live at the top of `src/index.css`.
- Themes: `dark` via the `.dark` class (`@custom-variant dark`), plus a
  `[data-theme='barbie']` accent theme.
- **Every colour comes from `src/design/tokens.ts`.** The generated CSS, the
  pre-paint script in `index.html`, the manifest colours and the CSP hash in
  `netlify.toml` are all built from it. Never hand-edit the generated outputs.

---

### Icons

- `lucide-react` (pinned version)

---

## Forms & Validation

- Schemas: `<feature>/validations.ts` or a shared module's `validations.ts`
- Shared primitives: `src/constants/validations.ts`
- Forms: `react-hook-form`
- Validation: `@hookform/resolvers/zod`

### Rules

- All forms must use Zod schemas
- Validation happens at input boundaries only
- RHF forms use `mode: 'onTouched'` and disable submit while invalid or submitting
- Dialog forms register `useDialogDirty` from inside `DialogContent`, which
  provides the context that protects drafts on implicit dismissal

---

## i18n

- Library: i18next
- Config: `src/config/i18n.ts`

### Files

```
src/locales/{en,el}/translation.json
```

Bundled with the app, not fetched at runtime. `src/test/invariants/i18nParity.test.ts`
fails the build if a key or an interpolation exists in one locale and not the
other.

### Behavior

- Auto-detect browser language

---

## Pro Gating

Everything the free plan limits is declared in one place: `constants/proGates.ts`.
Before it existed, the only way to answer "what exactly is gated?" was to grep
for `openUpgrade()`.

Two kinds of gate:

- a **cap** — allowed up to `limit`, then a toast naming it (`categories`,
  `recurringExpenses`, `tagsPerExpense`)
- **pro-only** — not on the free plan at all (`receiptScan`, `csvExport`,
  `categoryBudgets`)

Ask through `useProGate`, never by reading `isPro` and hand-rolling the upsell:

```ts
const { allow } = useProGate();

if (!allow('categories', categories.length)) {
  return;
}
```

`allow` returns true when the action may proceed. When it may not, it explains
the limit (where the gate has a message) and opens the upgrade flow. Pass
`{ onBlock }` to close a popover that would otherwise sit on top of the dialog.

Every gate names what was blocked before the dialog appears. The upgrade
dialog itself is generic ("Upgrade to Pro") and never mentions the feature the
user just tried, so a gate that stayed silent left them to infer it — the
`useProGate` test suite fails if any gate is added without a `messageKey`.

Read-only branching gets `isPro` from `useSubscription`.

---

## Database

Supabase PostgreSQL. Every table is RLS-protected and owner-scoped.

- Transactions: `expenses` (income and expenses share the table, discriminated
  by `type`), `expense_tags`, `tags`, `categories`, `expense_templates`
- Planning: `user_budgets`, `category_budgets`, `recurring_expenses`
- Full plan: `budget_plans`, `payment_sources`, `plan_allocations`,
  `plan_fundings`, `plan_snapshots`
- Platform: `subscriptions`, `checkout_attempts`, `push_subscriptions`,
  `feedback_reports`, `product_events`
- Dropped on 2026-11-29 by `20261129100000_drop_removed_features.sql`:
  `goals`, `no_spend_days`, `accounts`, `account_balances`, `debts`,
  `user_ui_preferences`, `household_shares`, `financial_connections*`.
- Dropped on 2026-11-29 by `20261129200000_drop_dead_objects.sql`: the plain
  columns `expenses.debt_id`, `goal_id`, `financial_connection_id`,
  `external_transaction_id` and `savings_allocation_amount`, the household
  actor columns (`expenses.created_by`, `dismissed_by`), and the
  `debt_payment` transaction type. `recurring_expenses.linked_account_id` stays
  until old bundles age out

Migrations are in `supabase/migrations/` and are append-only history — never
edit an applied one. Run `supabase migration list --remote` to see what is
applied.

New security-definer functions use an empty `search_path` with
schema-qualified objects; some older ones still pin `search_path = public`.
A new function in `public` revokes EXECUTE from PUBLIC and anon, and the SQL
security suite fails if one is left callable with the anon key.
Compatibility parameters in legacy RPCs must be validated rather than
silently ignored.

---

## Edge Functions

In `supabase/functions/`. Netlify only ships the frontend, so these must be
deployed by hand with the repo's pinned CLI:
`npx supabase functions deploy <name> --remote=<ref> --use-api`. `--use-api`
bundles server-side, so no Docker is needed; CLI v3 asks before every hosted
change and Enter answers No. Inside an agent session (Claude Code's `!`
included) it cannot ask and refuses instead, so add `--yes` there.

- `stripe-checkout`, `stripe-portal`, `stripe-prices`, `stripe-webhook` — Pro
  billing
- `send-push-notifications` — hourly cron; bill reminders, budget crossings
- `delete-account` — OTP-reauthenticated account deletion; clears receipt
  storage and immediately cancels a non-terminal Stripe subscription before
  removing the auth user

Functions that use Supabase JS import the local `supabase` specifier. Each
function's `deno.json` maps it to the same exact npm version so deployments do
not float to a new SDK release independently.

The hosted project uses email OTP rather than app passwords. Supabase's leaked
password check remains a useful defense-in-depth setting if password auth is
ever introduced, but it is available only on Supabase Pro and above.

The remaining CSP hardening task is to replace `https://*.sentry.io` in
`netlify.toml` with the exact ingest host from the configured Sentry DSN. The
host depends on deployment configuration; keep Sentry delivery working when
narrowing it.

The data provider boots with a bounded 12-month transaction window. Activity
requests the older tail for all-time search or an older selected month; Pro
Trends requests it when that screen mounts. Concurrent
requests share one fetch, and routine foreground refreshes remain bounded.

Recurring expense generation is **not** an edge function. It runs in Postgres:
`pg_cron` calls `process_all_recurring_expenses()`, which is service-role only.

---

## File Uploads (Receipts)

Handled via `receiptService.ts`

### Flow

1. Compress client-side (`browser-image-compression`)
2. Upload to the Supabase Storage bucket below, under the owner's user id
3. Read back through short-lived signed URLs (`useReceiptUrl`)

Pro users can also capture and scan a receipt from Quick Add or the full form
through `pages/expenses/utils/ocr.ts` (Tesseract, self-hosted under `/ocr/`) to
prefill the amount, date and merchant.

### Storage Bucket

```
receipts
```

---

## Key Architectural Rules

- No direct API calls inside components
- All business logic goes into hooks
- All external communication goes through services
- State must remain immutable
- Avoid prop drilling beyond 2 levels → use context
- Keep components focused on rendering

---

## Mental Model

- **Components** → render UI
- **Hooks** → contain logic
- **Services** → talk to backend
- **Context** → share state
