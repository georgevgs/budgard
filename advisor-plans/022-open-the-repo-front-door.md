# Plan 022: Open the repo front door and declare each route once

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/App.tsx src/common/components/routing src/constants/routes.ts docs/architecture.md README.md`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (Part B needs one owner action first, see "Owner action before Part B")
- **Category**: dx
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

A technical reader opens this repo and hits four walls in the first minute: no `.env.example`, a README with no way to
run the app and no link to the architecture docs, an architecture tree that names a folder that does not exist in git,
and a router whose lazy pages and path lists are written out two or three times, so a reader cannot tell which copy is
real. This plan fixes the first impression (Part B) and removes the route duplication (Part A) so each lazy page, tab
path, legacy redirect and legal path is declared in one place. Lazy loading and chunk behaviour must not change.

## Current state

### Route duplication (Part A), verified at `9e2e4aa`

`src/App.tsx` is the signed-out shell plus the boot sequence. `src/common/components/routing/` is the signed-in router.
They overlap in four ways:

1. **Lazy pages declared twice.** `src/App.tsx:24-27` declares `LandingPage`, `PrivacyPage`, `TermsPage`, `ContactPage`
   with `lazyWithRetry(() => import(...))`. `src/common/components/routing/lazyRouteModules.ts:23-33` declares the same four
   names with the same import specifiers.
2. **Tab modules imported twice in one file.** `lazyRouteModules.ts:3-10` declares `TodayView`, `ActivityView`,
   `PlanView`, `AnalyticsView`, then `mainTabPrefetches` (lines 37-43) repeats the same five `import('@/pages/...')`
   expressions as arrow functions (the fifth is `RecurringExpensesList`).
3. **Path to first-tab module table.** `src/App.tsx:131-148`:

```ts
const loadInitialTab = (pathname: string): Promise<unknown> => {
  // Installed PWAs start at `/`; the authenticated router immediately sends
  // that route to Today, so it is the initial tab too.
  if (pathname === '/' || pathname === '/today' || pathname === '/expenses') {
    return import('@/pages/today/TodayView');
  }
  if (pathname === '/activity' || pathname === '/income') {
    return import('@/pages/activity/ActivityView');
  }
  if (pathname === '/plan') {
    return import('@/pages/plan/PlanView');
  }
  if (pathname === '/trends' || pathname === '/analytics') {
    return import('@/pages/analytics/AnalyticsView');
  }

  return Promise.resolve();
};
```

   This restates the tab list (`MAIN_TAB_PATHS` in `src/constants/routes.ts:4`, not exported) and the three legacy
   redirects that `src/common/components/routing/AppRouteTree.tsx:69-71` declares (`/expenses` to `/today`, `/income`
   to `/activity`, `/analytics` to `/trends`). `AppRouteTree.tsx:65-68` also hand-lists the four tab paths.
4. **Legal paths listed twice.** `isLegalPath` (`src/App.tsx:127-129`) hard-codes `['/privacy', '/terms', '/contact']`.

One thing that looks like duplication but is not, leave it: `PublicApp` (`src/App.tsx:56-80`) and `AppRouteTree`
(`AppRouteTree.tsx:36-62`) both declare `/`, `/privacy`, `/terms`, `/contact`. The signed-out shell cannot reuse
`AppRouteTree`, because `AppRouteTree` imports `RouteGuards.tsx`, which statically imports `AuthenticatedLayout`
(`RouteGuards.tsx:3`). That would pull the whole signed-in shell into the entry chunk and break the landing budget.
The two tables stay, only their ingredients are shared.

Chunk constraints that bound this change:
- `scripts/bundleBudget.mjs` budgets: critical path 190 kB gzip, landing startup 220, authenticated startup 375,
  precache 565, largest precached chunk 86. It finds chunks by name prefix (`LandingPage-`, `AuthenticatedApp-`,
  `TodayView-`, `locale-en-`), so those lazy chunks must keep existing as separate chunks.
- `vite.config.ts:38-44` warns that rolldown hoists shared modules into existing named chunks. Only
  `react-vendor`, `supabase-vendor`, `sentry-core` and `locale-*` are named, app modules stay natural.
- `src/__tests__/App.test.tsx` mocks `@/AuthenticatedApp`, `@/pages/today/TodayView` and `@/pages/landing/LandingPage`
  and asserts signed-out visitors load only the public app. It has no mock for `lazyRouteModules`.
- Moving `lazyRouteModules.ts` into the entry (because `App.tsx` will import it) adds a few `import()` calls with
  their preload dependency lists to the entry. Expected cost is well under 1 kB gzip. Measure it, Step 4.

Vocabulary: "tab" is one of the four bottom-nav screens (`/today`, `/activity`, `/plan`, `/trends`). A "legacy
redirect" is a pre-redesign path that must keep resolving, old push notifications point at it.

### Front door (Part B), verified at `9e2e4aa`

- `git ls-files | grep -i env` lists only `.env.e2e`. There is no `.env.example`. On disk there are also `.env` and
  `.env.local`, which are private: **do not open any `.env*` file**.
- **`.gitignore:18-19` is `.env*` then `!.env.e2e`.** `git check-ignore -v .env.example` reports it ignored by line 18.
  A new `.env.example` would be silently untracked. The plan may not edit `.gitignore` (it holds owner edits).
- Variables the browser code reads (`grep -rn "import.meta.env" src`):

| Variable | Read in | Needed to run locally? |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `src/config/supabase.ts:3`, `common/api/proApi.ts:9`, `subscriptionService.ts:54`, `pages/settings/settingsApi.ts:129` | Required, the client cannot be created without it |
| `VITE_SUPABASE_ANON_KEY` | `src/config/supabase.ts:4` | Required |
| `VITE_TURNSTILE_SITE_KEY` | `CaptchaCheck.tsx:36` | Required to sign in: the "Send code" button stays disabled until Turnstile returns a token (`OtpRequestStep.tsx:91`, `disabled={isAuthLoading \|\| !turnstileToken}`) |
| `VITE_SENTRY_DSN` | `src/main.tsx:69`, `src/config/sentryClient.ts:14-15` | Optional, only used in production builds |
| `VITE_VAPID_PUBLIC_KEY` | `pages/settings/hooks/usePushNotifications.ts:106` | Optional, only for turning on push notifications |

  Build-time names read from `process.env` in `vite.config.ts` (`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`,
  `COMMIT_REF`) are deploy settings, not `.env` file values, keep them out of `.env.example`.
- Local backend: `supabase/config.toml` has the API on port 54321, Postgres 54322, a local mail viewer on 54324
  (`[local_smtp]`), `site_url = "http://127.0.0.1:5173"`, `additional_redirect_urls = ["http://localhost:5173"]`, no seed
  data (`[db.seed]` comment: "No seed data is maintained in this repository") and no captcha section, so local auth does
  not check the Turnstile token. The `supabase` CLI is a pinned dev dependency (`package.json`, `3.4.0`), run it with
  `bunx supabase`. CI starts it the same way (`.github/workflows/ci.yml`, `bunx supabase start ...`).
- Tooling versions: `.bun-version` is `1.3.14`, `.node-version` is `24`. `bunfig.toml` sets `frozenLockfile`.
  Vite's dev server uses its default port 5173 (`vite.config.ts` sets only `server.hmr`).
- E2E needs no backend: `playwright.config.ts` builds with `--mode e2e` against a placeholder host and intercepts every
  request. CI installs the browser with `bunx playwright install --with-deps chromium`.
- `README.md` sections today: What it does (22), Free and Pro (105), Tech (113) with `### Key architecture` (119-128),
  Scripts (130-156), License (158). There is **no "run locally" section** and no link to anything under `docs/`.
  The Scripts block already lists the dev, build, typecheck, lint, test, e2e, knip and budget commands.
- `docs/architecture.md:366-373`, the tree under "File & Folder Structure":

```
  │   ├── components/    # shared modules, each with private hooks/ and utils/
  │   │   ├── bento/     # BentoGrid / BentoTile / TileLabel
  │   │   ├── charts/  categories/  csvImport/  pro/
  │   │   ├── layout/   # dock and shell controls
  │   │   ├── routing/  # routes, guards, tab persistence and shell hooks
  │   │   └── onboarding/  security/  # shell-owned flows, not routes
```

  Reality (`ls src/common/components`, `git ls-files`): `bento categories charts common csvImport layout onDemandData
  onboarding pro routing`. `security/` exists only as an empty folder on this laptop (two empty subfolders, nothing
  tracked, so a clone never sees it). `common/` (a folder of small shared pieces: `PageHeader`, skeletons, `Emoji3D`,
  `ObjectTile`, `RetryCard`, ...) and `onDemandData/` (`OnDemandData.tsx`, a wrapper that shows loading or retry
  until a lazily loaded data domain arrives) are missing from the tree. The top-level `common/` entry itself
  (`src/common/`) is already in the tree, the audit note about it is out of date.
- `docs/architecture.md:38-40` describes the routers, `CLAUDE.md:65` says "Routes are lazy-loaded in `src/App.tsx`".
  After Part A the single owner of lazy declarations is `src/common/components/routing/lazyRouteModules.ts`.
  `CLAUDE.md` holds owner edits, **do not touch it**, see Maintenance notes.

Files a reviewer should open first (all verified to exist): `src/App.tsx`, `src/common/components/routing/AppRouteTree.tsx`,
`src/common/hooks/dataOps/useMutationRunner.ts` (the one shell every optimistic write shares),
`src/common/hooks/dataOps/useExpenseOps.ts`, `src/pages/expenses/` (`expensesApi.ts`, `hooks/`, `validations.ts`,
`components/`), `src/design/tokens.ts` (the one place every colour is defined).

## House rules for this change

- No ternaries, no `?.`, no `let`, no `&&` in JSX, no abbreviations. Yoda conditions on non-booleans (`null !== tabPath`).
  Functions returning `T | null` end in `OrNull`. Only a top-of-function null guard may return early, otherwise write
  `if/else`. Blank line before `return` when other statements precede it.
- Direct imports through the `@/` alias, no barrel files, no cross-directory relative imports, default exports for
  components (the existing named exports in these routing files stay as they are, do not convert them).
- Do not introduce constructs the codebase does not use. `.map`, spread of an array into an array, `.find`,
  `.includes`, `it.each` and `Record<K, V>` are all already used in `src`.
- Comments only for a library quirk or a domain fact, short plain sentences, comma splices over semicolons, no dashes,
  no emoji. README and docs prose may use normal punctuation but keep the existing tone: first person where the README
  already uses it, plain and direct.
- Do not run prettier on `README.md` or any file under `docs/`. `format:check` covers only `src`.
- Never open or edit a `.env*` file. You create `.env.example` from the text in Step 6, nothing else.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/constants/__tests__/routes.test.ts src/common/components/routing src/__tests__/App.test.tsx` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743/1,743, plus the new cases) |
| Build | `bun run build` | exit 0, and `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html` or `netlify.toml` |
| Bundle budgets | `npm run budget` | `All bundle budgets met.` (reads `dist/`, run right after a build) |
| Format | `bunx prettier --write <changed .ts/.tsx files>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |
| Ignore check | `git check-ignore -v .env.example` | no output and exit 1 once the owner action is done |
| E2E smoke | `bun run test:e2e -- e2e/boot.spec.ts e2e/scroll-navigation.spec.ts` | all pass |

## Suggested executor toolkit

`style-check` before reporting done. `web-perf` is not needed, the budget script is the gate.

## Scope

**In scope** (the only files you may modify):
- `src/constants/routes.ts`
- `src/constants/__tests__/routes.test.ts` (create)
- `src/common/components/routing/lazyRouteModules.ts`
- `src/common/components/routing/__tests__/lazyRouteModules.test.ts` (create)
- `src/common/components/routing/AppRouteTree.tsx`
- `src/App.tsx`
- `.env.example` (create, only after the owner action, Part B)
- `README.md`
- `docs/architecture.md`

**Out of scope** (do not touch, even though they look related):
- `CLAUDE.md`, `AGENTS.md`, `.gitignore`, `scripts/syncAgentDocs.ts`, `src/test/invariants/agentDocsParity.test.ts`: owner
  edits are in flight. Report the wording follow-ups instead, see Maintenance notes.
- `package.json` `"name": "expense-tracker"` and `bun.lock` line 6: lockfiles are protected, owner action.
- Whether `advisor-plans/` stays tracked: needs `.gitignore`, owner action.
- `src/common/components/routing/MainTabsLayout.tsx`, `RouteGuards.tsx`, `AuthenticatedLayout.tsx`: they already import
  from `lazyRouteModules` and keep working unchanged.
- The `PublicApp` route table in `App.tsx` and the public routes in `AppRouteTree.tsx`: stay as two tables, see above.
- Deleting the empty local `src/common/components/security/` folder: untracked, harmless, the owner can `rmdir` it.
- Any change to README feature lists, badges, pricing or license text.

## Owner action before Part B

Part B creates `.env.example`, which `.gitignore` line 18 (`.env*`) would hide from git. The owner must add one line
under `!.env.e2e` in `.gitignore`:

```
!.env.example
```

Part A does not depend on this. If it is not done when you reach Step 5, **do Part A (Steps 1-4) and the
`docs/architecture.md` edits (Step 8), skip Steps 5-7, and report that Part B is waiting on the owner action.**

## Steps

### Part A: declare each route once

### Step 1: Share the route lists from `src/constants/routes.ts`

Baseline first. Run `bun run build` then `npm run budget` on the untouched tree and write down the five numbers (critical
path, landing startup, authenticated startup, precache, largest chunk). You compare against them in Step 4.

In `src/constants/routes.ts`:
- change `const MAIN_TAB_PATHS` to `export const MAIN_TAB_PATHS` (the `MainTabPath` type below it is unchanged),
- add, below `isMainTabPath`:

```ts
type LegacyTabRedirect = { from: string; to: MainTabPath };

// Pre-redesign paths. Old push notifications and home-screen shortcuts still
// point at them, so they keep resolving.
export const LEGACY_TAB_REDIRECTS: readonly LegacyTabRedirect[] = [
  { from: '/expenses', to: '/today' },
  { from: '/income', to: '/activity' },
  { from: '/analytics', to: '/trends' },
];

export const LEGAL_PATHS: readonly string[] = ['/privacy', '/terms', '/contact'];

// Installed PWAs start at `/`, which the signed-in router sends to Today.
export const getInitialTabPathOrNull = (
  pathname: string,
): MainTabPath | null => {
  const legacy = LEGACY_TAB_REDIRECTS.find(
    (redirect) => pathname === redirect.from,
  );

  if ('/' === pathname) {
    return '/today';
  } else if (isMainTabPath(pathname)) {
    return pathname;
  } else if (undefined !== legacy) {
    return legacy.to;
  } else {
    return null;
  }
};
```

Create `src/constants/__tests__/routes.test.ts` (match the style of the neighbouring tests, `describe`/`it`/`expect` from
`vitest`) with these cases:
- `getInitialTabPathOrNull`: `'/'` gives `'/today'`, `'/plan'` gives `'/plan'`, `'/income'` gives `'/activity'`,
  `'/analytics'` gives `'/trends'`, `'/settings'` gives `null`, `'/t/abc'` gives `null`, `'/privacy'` gives `null`.
- Every `LEGACY_TAB_REDIRECTS` entry targets a main tab (`isMainTabPath(redirect.to)`) and none of the `from` paths is
  itself a main tab.

Break-check before keeping: change the `'/income'` redirect target from `'/activity'` to `'/plan'` and watch the
`'/income'` case fail, then restore.

**Verify**: `bun run test -- src/constants/__tests__/routes.test.ts` → all pass. `bun run typecheck` → exit 0.

### Step 2: One loader per module in `lazyRouteModules.ts`

Rewrite the top of `src/common/components/routing/lazyRouteModules.ts` so each page is imported through a named loader
declared once, above its use (they are evaluated at module load, so they must come first). Keep every existing export
name and keep `lazyWithRetry` as the only wrapper.

```ts
import { lazyWithRetry } from '@/constants/lazyWithRetry';
import { getInitialTabPathOrNull, type MainTabPath } from '@/constants/routes';

const loadTodayView = () => import('@/pages/today/TodayView');
const loadActivityView = () => import('@/pages/activity/ActivityView');
const loadPlanView = () => import('@/pages/plan/PlanView');
const loadAnalyticsView = () => import('@/pages/analytics/AnalyticsView');
const loadRecurringExpensesList = () =>
  import('@/pages/recurring/RecurringExpensesList');

export const TodayView = lazyWithRetry(loadTodayView);
export const ActivityView = lazyWithRetry(loadActivityView);
export const PlanView = lazyWithRetry(loadPlanView);
export const AnalyticsView = lazyWithRetry(loadAnalyticsView);
export const RecurringExpensesList = lazyWithRetry(loadRecurringExpensesList);
```

The other exports (`TransactionDetailView`, `SettingsView`, `ReviewQueueView`, `LandingPage`, `PrivacyPage`,
`TermsPage`, `ContactPage`, `OnboardingFlow`) stay exactly as they are. Replace the bottom of the file with:

```ts
export const mainTabPrefetches = [
  loadTodayView,
  loadActivityView,
  loadPlanView,
  loadRecurringExpensesList,
  loadAnalyticsView,
];

const MAIN_TAB_LOADERS: Record<MainTabPath, () => Promise<unknown>> = {
  '/today': loadTodayView,
  '/activity': loadActivityView,
  '/plan': loadPlanView,
  '/trends': loadAnalyticsView,
};

// Starts the module of the tab the first signed-in visit opens, so it loads
// in parallel with the signed-in shell.
export const loadInitialTab = (pathname: string): Promise<unknown> => {
  const tabPath = getInitialTabPathOrNull(pathname);

  if (null !== tabPath) {
    return MAIN_TAB_LOADERS[tabPath]();
  } else {
    return Promise.resolve();
  }
};
```

Create `src/common/components/routing/__tests__/lazyRouteModules.test.ts`. Mock the four tab modules so each resolves to
a distinct marker, then assert which one `loadInitialTab` returns:

```ts
vi.mock('@/pages/today/TodayView', () => ({ default: 'today-view' }));
vi.mock('@/pages/activity/ActivityView', () => ({ default: 'activity-view' }));
vi.mock('@/pages/plan/PlanView', () => ({ default: 'plan-view' }));
vi.mock('@/pages/analytics/AnalyticsView', () => ({ default: 'analytics-view' }));
```

Cases (`it.each` over `[pathname, marker]` pairs, `expect(await loadInitialTab(pathname)).toMatchObject({ default: marker })`):
`/`, `/today`, `/expenses` give `today-view`; `/activity`, `/income` give `activity-view`; `/plan` gives `plan-view`;
`/trends`, `/analytics` give `analytics-view`. One more case: `loadInitialTab('/settings')` resolves to `undefined`.
Break-check: swap two entries in `MAIN_TAB_LOADERS`, watch the cases fail, restore.

**Verify**: `bun run test -- src/common/components/routing src/constants/__tests__/routes.test.ts` → all pass.

### Step 3: Make `App.tsx` and `AppRouteTree.tsx` read the shared pieces

`src/App.tsx`:
- delete the four local `const LandingPage|PrivacyPage|TermsPage|ContactPage = lazyWithRetry(...)` declarations (lines 24-27),
- add `import { ContactPage, LandingPage, loadInitialTab, PrivacyPage, TermsPage } from '@/common/components/routing/lazyRouteModules';`
  and `import { LEGAL_PATHS } from '@/constants/routes';`,
- delete the local `loadInitialTab` function (lines 131-148) and its comment, `loadAuthenticatedApp` keeps calling the
  imported one,
- change the body of `isLegalPath` to `return LEGAL_PATHS.includes(pathname);`,
- keep `lazyWithRetry` for `AuthenticatedApp` and `AppToaster`, the comment above them, `PublicApp`, `renderLegalPage`,
  `renderAuthLoading` and `usePrefetchAuthenticatedShell` as they are.

`src/common/components/routing/AppRouteTree.tsx`, inside the `PrivateRoute` children, replace the four `{ path: '/today' }`
style entries and the three `LegacyRedirect` entries with:

```tsx
      ...MAIN_TAB_PATHS.map((path) => ({ path })),
      ...LEGACY_TAB_REDIRECTS.map((redirect) => ({
        path: redirect.from,
        element: <LegacyRedirect to={redirect.to} />,
      })),
```

and add `import { LEGACY_TAB_REDIRECTS, MAIN_TAB_PATHS } from '@/constants/routes';`. The `/t/:id`, `/recurring`,
`/settings/:section?` and `/review` entries stay as written.

**Verify**: `bun run typecheck` → exit 0. `bun run test -- src/__tests__/App.test.tsx src/common/components/routing src/common/contexts` → all pass.
`grep -n "lazyWithRetry(() => import" src/App.tsx` → exactly the `AppToaster` line (and the `AuthenticatedApp` one, which
uses `loadAuthenticatedApp`, so it does not match). `grep -rn "import('@/pages/today/TodayView')" src --include=*.ts --include=*.tsx | grep -v __tests__` → one line, in `lazyRouteModules.ts`.

### Step 4: Prove lazy loading and budgets did not move

```bash
bun run build
npm run budget
git status --short
```

Compare the five budget numbers with Step 1's baseline. Expected: all budgets met, critical path and landing startup grow
by under 1.5 kB gzip each, authenticated startup and precache change by under 1 kB. Then check the chunk shape:

```bash
ls dist/assets | grep -E "^(LandingPage|AuthenticatedApp|TodayView|ActivityView|PlanView|AnalyticsView|SettingsView|PrivacyPage)-"
```

Each of those must still be its own file. Finally run the route-level e2e smoke: `bun run test:e2e -- e2e/boot.spec.ts e2e/scroll-navigation.spec.ts`.

**Verify**: budget script prints `All bundle budgets met.`, the `ls` lists all eight chunk families, `git status --short`
shows no change to `src/design/tokens.generated.css`, `index.html` or `netlify.toml`, the e2e smoke passes.

### Part B: the front door

### Step 5: Gate on the owner action

Run `git check-ignore -v .env.example`.

- No output (exit 1): the owner action is done, continue with Step 6.
- It prints `.gitignore:18:.env*`: **skip Steps 5-7**, jump to Step 8 and report: "Part B waits on the owner adding
  `!.env.example` to `.gitignore`".

### Step 6: Create `.env.example`

Create `.env.example` in the repo root with exactly this content. Placeholder values only, never paste a value from any real
`.env*` file:

```
# Copy this file to .env.local for local development.
# Vite only exposes names that start with VITE_ to the browser, so none of these are server secrets.

# Required. The Supabase API URL and the anon (publishable) key.
# With a local stack (bunx supabase start) the CLI prints both.
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

# Required to sign in, the Send code button stays disabled until the check returns a token.
# This is Cloudflare's published always-pass test key, fine against a local Supabase.
# Use your own site key for a real deployment.
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA

# Optional. Error reporting, only used by production builds. Leave empty to turn it off.
VITE_SENTRY_DSN=

# Optional. Web Push public key, only needed to try push notifications in Settings.
VITE_VAPID_PUBLIC_KEY=
```

**Verify**: `git status --short .env.example` → `?? .env.example`. All five names are assigned:
`for name in VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY VITE_TURNSTILE_SITE_KEY VITE_SENTRY_DSN VITE_VAPID_PUBLIC_KEY; do grep -q "^$name=" .env.example && echo ok $name; done` → five `ok` lines).

### Step 7: README, "Run locally" and "Architecture at a glance"

Edit `README.md` only in these two places.

**(a)** Rename the heading `### Key architecture` to `### Architecture at a glance`. Keep its eight bullets exactly as
they are, then add this after the last bullet (`- **Offline**: ...`), separated by a blank line:

```markdown
Start reading here:

- `src/App.tsx` and `src/common/components/routing/` for the boot sequence, the signed-out and signed-in routers and how
  routes load lazily
- `src/common/hooks/dataOps/useMutationRunner.ts`, the one shell every optimistic write shares (guard, optimistic update,
  rollback, retry toast), and `useExpenseOps.ts` for a hook built on it
- `src/pages/expenses/` for one feature end to end: Supabase queries in `expensesApi.ts`, hooks, Zod schemas in
  `validations.ts` and the form components
- `src/design/tokens.ts`, the single source of every colour in the app

More detail: [architecture](docs/architecture.md), [code style](docs/style-guide.md) and [UI rules](docs/ui-rules.md).
```

**(b)** Insert this new section directly above `## Scripts`:

````markdown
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
````

Do not change the Scripts block, the badges or any other section.

**Verify**: `grep -n "^## \|^### " README.md` → shows `## Run locally` immediately before `## Scripts` and
`### Architecture at a glance` in place of `### Key architecture`. Every path named in the new text exists:
`for path in .bun-version .node-version supabase/config.toml .env.example src/App.tsx src/common/components/routing src/common/hooks/dataOps/useMutationRunner.ts src/common/hooks/dataOps/useExpenseOps.ts src/pages/expenses/expensesApi.ts src/pages/expenses/validations.ts src/design/tokens.ts docs/architecture.md docs/style-guide.md docs/ui-rules.md; do test -e "$path" && echo ok || echo MISSING $path; done` → no `MISSING`.

### Step 8: Fix `docs/architecture.md`

Two edits, no prettier.

**(a)** The tree, replace the six lines 368-373 under `components/` with:

```
  │   ├── components/    # shared modules, each with private hooks/ and utils/
  │   │   ├── bento/     # BentoGrid / BentoTile / TileLabel
  │   │   ├── common/    # small shared pieces: page header, skeletons, 3D objects
  │   │   ├── charts/  categories/  csvImport/  pro/
  │   │   ├── layout/   # dock and shell controls
  │   │   ├── onDemandData/  # loading and retry wrapper for lazily loaded data
  │   │   ├── routing/  # routes, guards, tab persistence and shell hooks
  │   │   └── onboarding/  # shell-owned flow, not a route
```

**(b)** The Routing intro (lines 38-40). Replace the paragraph "The signed-out router is defined in `src/App.tsx`; ... live
under `src/common/components/routing/`." with:

```
The signed-out router is defined in `src/App.tsx`; authenticated route objects,
guards and the keep-alive tab layout live under `src/common/components/routing/`.
Every lazy page is declared once, in `routing/lazyRouteModules.ts`, which also
owns the first-tab preload (`loadInitialTab`) and the tab prefetch list. The tab
paths, the legacy redirects and the legal paths are listed once in
`src/constants/routes.ts`, and both routers read them. The two route tables stay
separate on purpose: the signed-out shell must not import the signed-in router,
or the whole signed-in app would land in the entry chunk.
```

If Step 5 skipped Part B, still do this step. Leave the rest of the file alone, including the "Routes" table.

**Verify**: `grep -n "security/" docs/architecture.md` → no output. `grep -n "onDemandData\|lazyRouteModules" docs/architecture.md`
→ both appear. Every folder in the new tree exists in git: `git ls-files src/common/components | cut -d/ -f4 | sort -u`
→ `bento categories charts common csvImport layout onDemandData onboarding pro routing`.

### Step 9: Full gate

```bash
bun run typecheck
bun run lint
bun run test
bun run format:check
npm run knip
npm run knip:production
~/.agents/house-style/bin/house-lint
git status --short
```

**Verify**: each exits 0 with the expected result from the table. `git status --short` lists only in-scope paths.

## Test plan

- New: `src/constants/__tests__/routes.test.ts` (initial-tab resolution for tabs, root, legacy paths and non-tabs, plus
  the redirect list invariants) and `src/common/components/routing/__tests__/lazyRouteModules.test.ts` (each path loads
  the right tab module, a non-tab loads nothing). Both break-checked in Steps 1 and 2.
- Existing guards that must keep passing: `src/__tests__/App.test.tsx` (signed-out visitors load only the public app, the
  `/expenses` loading path), the routing and context test folders, and `npm run budget` for chunk shape.
- Docs steps are checked by `grep`/`test -e` commands in their Verify lines, there is nothing to unit test.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0
- [ ] `bun run lint` reports 0 errors and 0 warnings
- [ ] `bun run test` passes, including the new cases
- [ ] `bun run build` then `npm run budget` prints `All bundle budgets met.`, and the lazy chunk families still exist
- [ ] `bun run format:check` exits 0, `npm run knip` and `npm run knip:production` report no findings
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `grep -rn "import('@/pages/today/TodayView')" src` finds one non-test line, in `lazyRouteModules.ts`
- [ ] `README.md` has `## Run locally` and `### Architecture at a glance` with working paths, `docs/architecture.md` tree matches
      `git ls-files`
- [ ] `.env.example` exists and is not ignored, or the report says Part B waits on the owner's `.gitignore` line
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still `9e2e4aa`)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- Any bundle budget fails after Step 3, or the critical path grows by more than 3 kB gzip. Do not raise a budget. Report
  the before and after numbers and which chunk grew (the likely cause is the entry now carrying `lazyRouteModules`).
- A lazy chunk family from Step 4's `ls` disappears or merges into another chunk.
- `App.test.tsx` fails because importing `lazyRouteModules` from `App.tsx` pulls in a module it has to mock. Report which one.
- You are tempted to open an `.env*` file, edit `.gitignore`, `CLAUDE.md`, `package.json` or a lockfile. Do not.
- `git check-ignore -v .env.example` still reports ignored and you are about to create the file anyway. Skip Steps 5-7 as
  written instead.
- A fact in the README text does not match what you observe (a missing path, a script that no longer exists). Fix the
  README sentence to the observed fact and mention it in the report.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- **Owner follow-up, `CLAUDE.md` line 65** (and the generated `AGENTS.md`): it says "Routes are lazy-loaded in
  `src/App.tsx`". After this plan the lazy declarations live in `src/common/components/routing/lazyRouteModules.ts`, the
  signed-in route table in `AppRouteTree.tsx` and the signed-out one in `App.tsx`. The owner updates the sentence in the
  same edit session as their pending `CLAUDE.md` changes, then runs `npm run sync:agents`.
- **Owner actions, not in this plan**: (1) add `!.env.example` to `.gitignore` so Part B can land; (2) rename
  `package.json` `"name": "expense-tracker"` to `budgard`, which also changes `bun.lock` line 6, so it needs an explicit
  dependency-change go-ahead because lockfiles are protected; (3) decide whether `advisor-plans/` stays tracked, which
  needs a `.gitignore` edit.
- Verified claim to re-check if Cloudflare changes it: `1x00000000000000000000AA` is Cloudflare's documented always-pass
  Turnstile test site key. If it stops working locally, swap in the current one from Cloudflare's Turnstile "testing" docs.
- `bunx supabase start` output wording differs between CLI versions. The README text says "the API URL and anon key the
  CLI printed" on purpose, it avoids naming a key label that may change. The anon key may be labelled publishable.
- The two route tables (signed-out in `App.tsx`, signed-in in `AppRouteTree.tsx`) both still spell the `/privacy`,
  `/terms`, `/contact` route entries. Merging them would need a signed-in-free guard module, which is a bigger move and
  not worth it for three lines.
- `src/common/components/security/` is an empty folder on the owner's laptop only. It is why the tree once listed `security/`.
  `rmdir` it when convenient.
- The "Key architecture" bullets in the README are kept as they were. If they drift, `docs/architecture.md` is the
  authority and the README should link rather than restate.
