<div align="center">

# Budgard

A personal expense tracker that actually fits in your pocket.

[![Live App](https://img.shields.io/badge/Live-budgard.com-black?style=flat-square)](https://budgard.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue?style=flat-square)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square)](https://reactjs.org/)
[![License](https://img.shields.io/badge/License-Proprietary-red?style=flat-square)](#license)

</div>

---

I built Budgard because every expense app I tried was either too complicated or locked its basics behind a subscription. This one is just what I need: log an expense, see where the money went, move on with your day. The essentials are free for good — an optional Pro tier covers the power features and keeps the project running.

It's a PWA so it installs on your phone like a native app, syncs across devices, and works without an App Store.

**[budgard.com](https://budgard.com)** — sign in with your email, no password needed.

## What it does

**Expenses**

- Log expenses with amount, description, date, category, tag, and currency
- Attach receipt photos with drag-and-drop or tap-to-upload (compressed to WebP)
- Save expense templates for quick re-entry of frequent purchases
- Date-grouped feed with sticky headers (Today, Yesterday, or formatted date)
- Filter and search by category, tag, date range, or keyword
- Sort by date or amount, search across all months
- CSV import and export (export is Pro)
- Merchant normalization, reusable transaction rules, and an import review queue
- Statement imports and rule listing/deletion in Settings → Imports and rules
- Multi-currency support with live exchange rates
- Animated number transitions on totals

**Recurring Expenses**

- Set up recurring expenses (weekly, biweekly, monthly, quarterly, yearly) with start/end dates — 3 on the free plan, unlimited with Pro
- Automatic expense generation via the daily Postgres cron job
- Track next occurrence and overdue status
- Toggle active/inactive without deleting
- Preview estimated monthly cost

**Income**

- Log one-off and recurring income alongside expenses
- Net cash flow card (income − expenses) with savings rate
- Stored in a single transactions table with a `type` discriminator

**Analytics**

- Monthly spending snapshot with month-over-month comparison
- Interactive bar chart with clickable month drill-down — last 3 months free, full history with Pro
- Category breakdown with drill-down details
- Budget progress indicator with color-coded alerts
- Proactive insights: weekly category anomalies, daily budget remaining, spending pace, and month-end projection
- Cash flow trends and CSV export (Pro)

**Budget**

- Set a monthly total budget target
- Per-category budgets with their own 80% / 100% alerts (Pro)
- Real-time progress tracking with color-coded alerts at 80% and 100%
- Budget reference line on analytics chart

**Categories and Tags**

- Custom categories with user-chosen colors and emoji icons
- Categories can be marked Need, Want or Savings, and Savings stays out of spending pace and budget alerts
- Tags for finer-grained expense grouping
- Filter by category or tag in the expense list

**Imports and Automation**

- Import CSV, OFX, QFX, and QIF bank statements
- Review every imported row before trusting the automation
- Teach merchant/category/tag rules and apply them to matching history
- Detect recurring patterns and confirm suggestions instead of silently guessing

**Notifications**

- Bill reminders for recurring expenses due tomorrow
- Budget warning when monthly or per-category spend crosses 80%
- Budget exceeded when monthly or per-category spend crosses 100%
- Configurable daily reminder at the hour you choose
- Per-type toggles in settings; works across mobile and desktop

**Customization**

- Three themes: dark, light, and Barbie
- Eight accent colors: Fanta, Hot coral, Solar, Cyber lime, Neon mint, Electric blue, Ultra violet, Voltage
- English and Greek (auto-detected from browser)
- Default currency setting

**Other**

- Guided onboarding for new users
- Offline support with sync on reconnect
- PWA update detection with in-app prompt
- Installable on iOS, Android, and desktop
- Account deletion from settings

## Free and Pro

The core app is free — not a trial, not metered. The free plan includes unlimited expenses in 23 currencies, a monthly total budget, up to 3 recurring expenses, the last 3 months of analytics, and one tag per expense.

**Budgard Pro** — €1.99/month or €19.99/year — unlocks unlimited recurring expenses, full analytics history with cash flow trends, and CSV exports, plus early access to new features.

Payments run through Stripe as merchant of record; subscriptions are managed or cancelled anytime from Settings via the Stripe customer portal.

## Tech

React 19 + TypeScript + Vite on the frontend. Supabase handles auth (email OTP), the Postgres database, file storage for receipts, daily Postgres cron for recurring generation, and Edge Functions for push notifications, account deletion, and Stripe billing (checkout, webhook, customer portal, live prices). Deployed on Netlify.

UI components from shadcn/ui, charts hand-rolled as inline SVG in `src/common/components/charts/` (no charting library), forms from react-hook-form + Zod. State lives in React Context with optimistic updates (custom rollback pattern) so the UI never feels slow. Cloudflare Turnstile protects the auth flow. Errors are monitored with Sentry. Push notifications use the Web Push API with VAPID authentication.

### Architecture at a glance

- **State**: Context API — `AuthContext` for sessions and the user id, and narrow `DataContext` slices so consumers don't re-render on unrelated mutations
- **Data**: Supabase queries live at feature-root `*Api.ts` modules or `src/common/api/`; the last 12 months load first, with older history fetched on demand
- **Mutations**: Operation hooks in `src/common/hooks/dataOps/*` share `useMutationRunner` for guards, optimistic updates, rollback and retries
- **Validation**: Feature-local Zod schemas in `validations.ts`, shared primitives in `src/constants/validations.ts`, react-hook-form for forms
- **Routing**: Lazy-loaded routes with `PrivateRoute` / `PublicRoute` guards
- **Path alias**: `@/*` maps to `./src/*`
- **i18n**: i18next with browser language detection
- **Offline**: Expenses and incomes queue offline with automatic sync on reconnect

Start reading here:

- `src/App.tsx` and `src/common/components/routing/` for the boot sequence, the signed-out and signed-in routers and how
  routes load lazily
- `src/common/hooks/dataOps/useMutationRunner.ts`, the one shell every optimistic write shares (guard, optimistic update,
  rollback, retry toast), and `useExpenseOps.ts` for a hook built on it
- `src/pages/expenses/` for one feature end to end: Supabase queries in `expensesApi.ts`, hooks, Zod schemas in
  `validations.ts` and the form components
- `src/design/tokens.ts`, the single source of every colour in the app

More detail: [architecture](docs/architecture.md), [code style](docs/style-guide.md) and [UI rules](docs/ui-rules.md).

## Run locally

You need [bun](https://bun.sh) 1.3.14 (pinned in `.bun-version`), Node 24 (`.node-version`, a few scripts run on it) and
Docker if you want a local Supabase. The Supabase CLI is a dev dependency, run it with `bunx`.

```bash
bun install                  # respects the lockfile
bunx supabase start          # local Postgres, auth and storage, replays every migration
cp .env.example .env.local   # then put the API URL and anon key the CLI printed into it
bun run dev                  # http://localhost:5173
```

Sign-in is an email code. Locally the email lands in the Supabase mail viewer (the CLI prints its address, port 54324 in
`supabase/config.toml`), so no real email is sent. There is no seed data, a new account starts at onboarding.
`.env.example` says which variables are required and which are optional. The Turnstile key in it is Cloudflare's public
test key, so sign-in works without a Cloudflare account.

The end-to-end suite needs no backend, it builds the app against a placeholder host and intercepts every request. Install
the browser once with `bunx playwright install chromium`, then `bun run test:e2e`.

## Scripts

The package manager is **bun** (`bun.lock`; `bunfig.toml` sets
`frozenLockfile`, so `bun install` fails rather than silently resolving a
different tree). The `npm run` scripts below work with either runner.

```bash
bun install           # install (respects the lockfile)

bun run dev           # dev server
bun run build         # TypeScript compile + Vite production build
bun run typecheck     # TypeScript project-reference check (`tsc -b`)
bun run lint          # ESLint
bun run lint:fix      # ESLint with auto-fix
bun run test          # unit tests (Vitest)
bun run test:watch    # watch mode
bun run test:coverage # with coverage report
bun run test:e2e      # end-to-end tests (Playwright)
bun run knip:production # production reachability, excluding test-only usage
bun run backup:health # encrypted backup freshness and integrity
bun run usage:report  # linked-project aggregate usage over the last 30 days
bun run budget        # bundle-size budgets (reads dist/, run after build)
bun run sync:agents   # regenerate AGENTS.md from CLAUDE.md
```

`bun run format` reformats all of `src`. Format only the files you touched and
use `bun run format:check` to verify the full source tree.

## License

This project is **proprietary software**. The source code is available for reference and transparency, but copying, modifying, distributing, or using this software — in whole or in part — is not permitted without explicit authorization.

See [LICENSE](LICENSE) for full terms.

---

<div align="center">

Built by [George Vagdas](https://github.com/georgevgs)

</div>
