# AGENTS.md

<!-- GENERATED from CLAUDE.md — do not edit. Change CLAUDE.md and run -->
<!-- `npm run sync:agents`. src/test/invariants/agentDocsParity.test.ts -->
<!-- fails if the two drift, so every agent reads the same rules. -->

**Code style comes from the owner's global rules in `~/.agents/AGENTS.md`.**
They win wherever any doc in this repo disagrees. What they leave open comes
from <https://react-typescript-style-guide.com/>, condensed in-repo at
`docs/style-guide.md`, which already defers to the global rules. This file no
longer restates either of them.

What follows is only what the guide cannot know: the things that are load-bearing
in *this* repo and will break something real if you get them wrong.

## Stack

React 19, TypeScript (strict), Vite, TailwindCSS, shadcn/ui. Supabase for
backend and auth. PWA on Netlify. Zod, React Hook Form, i18next. Package manager
is **bun**.

---

## 🏛️ Data flow

- **Mutations** go through the operation hooks in `src/common/hooks/dataOps/*`,
  which own optimistic updates and rollback. A new write declares itself through
  `useMutationRunner` — it owns the guard, haptics, rollback, Sentry tag and
  retryable error toast that every mutation shares. Never hand-roll that shell
  again; the optimistic shapes (`prependOptimistic` / `removeOptimistic` /
  `setScalarOptimistic`) live in `dataOps/helpers.ts`.
  Some of these hooks have a single feature calling them, and the style guide
  would push each into that feature's `hooks/`; they stay here on purpose,
  because the shared runner and rollback contract are what make this one layer
  rather than twenty. That departure is recorded in `docs/style-guide.md`.
- **Offline queueing covers expenses and incomes only.** `MutationType` and
  `useOfflineSync`'s cases must stay in lock-step — widening one without the
  other silently drops writes.
- **The push endpoint allowlist is written twice and must stay in lock-step.**
  `supabase/functions/_shared/pushDelivery.ts` and the
  `push_subscriptions_endpoint_allowed` CHECK are the same rule in two
  languages: the constraint stops a hostile destination being stored, the
  guard stops the privileged worker requesting one that is already there.
  Loosening either alone re-opens the hole the other closes. The ten-device cap
  is paired the same way — a trigger enforces it, and the delivery query
  `.limit()`s to the same number.
- **Password sessions are refused in two places, in lock-step.** The app only
  signs in by email code or link, yet Supabase accepts `auth.signUp({ email,
  password })` from the anon key. `private.is_passwordless_session()` (ANDed
  into `can_access_financial_space`, `accessible_financial_space_ids` and the
  push, notification and subscription policies) and
  `supabase/functions/_shared/sessionAssurance.ts` (delete-account, Stripe
  checkout and portal) refuse any session whose `amr` names `password` or
  `anonymous`. It is a denylist on purpose: an allowlist that missed one of
  GoTrue's email methods would lock every user out. `sessionAssurance.test.ts`
  pins the two lists together.
- **Every figure of the full plan comes from `buildPlanMonth`**
  (`src/constants/budgetPlan.ts`), in integer minor units. Plan, Payday, Today,
  Trends and the PDF read its result and never add rows up themselves. The plan
  is optional: no enabled `budget_plans` row means the simple budget. The rules
  are in `docs/full-plan.md`.
- **Supabase queries** live at the feature root (`<feature>Api.ts`) and are
  composed into one `dataService` object by `src/common/api/dataService.ts`.
  A shared module has no feature root, so its queries sit beside `dataService`
  instead — `common/api/categoriesApi.ts`, `tagsApi.ts`, `proApi.ts`.
  Service methods end with `rows` / `row` / `maybeRow` / `done` from
  `src/common/api/supabaseCrud.ts`. Keep the query chain spelled out — **every
  embed names its FK explicitly, and that is load-bearing.** A bare embed name
  turned ambiguous once already (PGRST201, white screen on months-old bundles).
  Shared embeds and paging helpers are in `src/common/api/dataAccess.ts`.
- **Pro gating**: every free-tier limit is declared in
  `src/constants/proGates.ts` and asked through `useProGate().allow(...)`.
  Do not read `isPro` and hand-roll a toast + `openUpgrade()` at a new call site.
- **Routes** are lazy-loaded: every page is declared once under
  `src/common/components/routing/` (`lazyRouteModules.ts`, with `tabLoaders.ts`
  and `publicPages.ts` kept small for the entry chunk). A folder under `src/pages/` that
  no route owns is not a page: if several features or the router itself reach
  for it, it belongs under `src/common/`.

## 📂 Directory map

```
src/pages/<feature>/     a feature a route owns: view, components/, hooks/, utils/, <feature>Api.ts
src/common/components/   bento, charts, layout, routing, and genuinely shared components
src/common/components/<module>/
                         a shared module bigger than one file — categories, pro,
                         csvImport — with its own hooks/ and utils/ beneath it
src/common/ui/           shadcn primitives — vendored, do not modify
src/common/hooks/        cross-feature hooks, incl. data/ and dataOps/
src/common/contexts/     the Provider / Context pairs
src/common/api/          dataService composition, query helpers, shared-module APIs
src/config/              external integrations only: supabase, sentry, i18n, sw
src/constants/           app-wide utilities and constants
src/assets/fonts/        the self-hosted woff2 faces
supabase/tests/          SQL suites, run in CI against a fresh local database
src/design/              tokens and palette
```

- `src/common/components/bento`: `BentoGrid` / `BentoTile` / `TileLabel` — the
  grid language Today and Trends are built from. A new module goes in
  `<feature>/components/tiles/`, never inline in the view.
- Zod schemas live with their feature (`<feature>/validations.ts`) or with a
  shared module (`common/components/categories/validations.ts`);
  `src/constants/validations.ts` holds only the shared primitives they are
  built from — a schema reached from `common/` belongs there too.
- `src/design/tokens.ts`: **every colour in the app.** The only file to edit for
  a theme change — the generated CSS, the pre-paint script in `index.html`, the
  CSP hash in `netlify.toml` and the manifest colours are all built from it by
  `plugins/designTokens.ts`. Components use `bg-primary` / `text-income`, never
  a raw hue.
- `src/design/palette.ts`: the raw values and the written reasoning for each.
  `--border` in particular is set darker than a hairline needs because ~100 call
  sites draw inner rules at `border-border/40`–`/50`; lightening it silently
  deletes them.

## 🔒 Protected files

- Never hand-edit `src/design/tokens.generated.css`, the theme script in
  `index.html`, or the CSP sha256 in `netlify.toml`. Change `src/design/tokens.ts`
  and run `npm run build`; commit what it rewrites.
- Never hand-edit `AGENTS.md`. It is this file, generated for agents
  that do not read `CLAUDE.md`. Change **this** file and run
  `npm run sync:agents`; `src/test/invariants/agentDocsParity.test.ts` fails the
  build if the two drift.
- Do not edit `.env*` files unless the user explicitly requests an environment
  configuration change.
- Do not edit dependency lockfiles unless the user explicitly requests a
  dependency change. `bunfig.toml` sets `frozenLockfile = true` on purpose;
  flip it, install, flip it back.

---

## 🧠 UI/UX

`docs/ui-rules.md` is the long form and `docs/ux-principles.md` the conceptual
one. Read `src/design/palette.ts` before changing anything visual. The rules that
constrain new work:

- **A panel is a white object on a grey page.** The page is a 96% grey and a
  panel (`--tile`) is white with a soft grey shadow and no hairline, the iOS
  grouped style. `--tile-ring` is transparent except in the high-contrast
  themes, which bring the rim back. `.surface-card` for the single panel
  around a form or list, `.tile` for a module of a bento grid.
- **Lists sit on the page.** A feed (Activity) is rows under a day heading,
  not a card per day. A card holds a module, never a single row.
- **Links are ink, not accent.** "View all", "Manage", "Set up" are muted
  text that darkens on hover, with no trailing arrow. Orange is for the slab,
  the primary action and selection.
- **No ambient colour.** No washes behind a screen, no coloured glow, no tinted
  section bands. Depth is `.lift` (grey shadow). If you want to add coloured
  light somewhere, the answer is no.
- **Orange means three things only:** the screen's answer (the `.tile-slab`,
  Plan's gauge), the primary action (the + and a sheet's CTA) and selection
  (a picked chip, the selected chart bar, the part of a composition the user
  can act on). Never a warning, never a progress ring, never text on the page.
  One large orange fill per screen. A hue MIXED into a white surface is
  still banned.
- **A fill carries the label the token gives it**, never a hand-picked one.
  `bg-x` and `text-x-foreground` travel together. Green and red are one value
  each for fill and text, with white on the fill (`#00a862`, `#d92d20`). The
  yellow-green band (gold, lime, mint, warning) resolves to near-black,
  because white on those measures 1.2 to 2.3:1. `tokens.test.ts` pins every
  pairing at 2.3:1 minimum and every ink at APCA Lc 50 on the page.
- **White on the orange, in every mode.** Everything riding an accent fill is
  `text-primary-foreground`. APCA rates white on the brand orange Lc 53 and
  near-black Lc 55, perceptually equal, whatever WCAG 2's 2.47:1 says. White
  text on the orange is 16px / 650 or larger, a figure 24px or larger.
  Increase Contrast does not deepen it.
- **Over budget is stated, not coloured.** The slab is the brand fill in every
  state. When safe-to-spend goes negative the eyebrow is promoted to
  `.tile-badge` and the figure shows the SIZE of the overspend. Contrast and
  words do the work; do not reach for a second hue.
- **Never borrow a status token as a categorical colour.** `--info`, `--warning`,
  `--income` and `--destructive` mean information, caution, money in and danger.
  A composition chart takes `--foreground` for the bulk and `--primary` for the
  part the user can act on.
- **Greys stay achromatic.** Every value in the `neutral` and `ink` ramps is
  `0 0%`.

- **3D for things, line for actions.** Categories, planning tools and empty
  states draw a Fluent 3D object (`CategoryIcon`,
  `Emoji3D`, `ObjectTile`, map in `src/constants/emoji3d.ts`) on a quiet
  `.object-tile`, never a coloured one. Controls and the tab bar stay lucide
  line icons. See `docs/ui-rules.md`.

### Layout

- **There is no persistent header.** Every screen draws its own via `PageHeader`,
  which decides the back button **from the route** — a screen cannot ship without
  a way out by forgetting to pass one. The one strip under
  the status bar (`body::before` in `index.css`) is the page colour fading to
  nothing, so content fades out under the clock. A frosted band there washed
  the date out up to a hard line.
- Today and Trends are bento grids: one column, the slab first, full-width
  tiles below. Tones: `plain` / `slab` / `bare`. At most
  one `slab` per screen, and one `.tile-ink` panel.
- **Today is a fixed grid**: the slab with its actions, upcoming bills, one
  insight, recent activity. There is no user arrangement. A tile with nothing
  to say returns `null` and gives its cell back rather than leaving a hole in
  the grid.

### Type

- **Never write `font-display` in a component.** The display face is named in
  exactly one place — the `.type-*` scale in `index.css` — and
  `typeScale.test.ts` fails the build if a `.tsx` names it. Use `.type-slab` /
  `.type-figure-xl` / `.type-figure-lg` / `.type-figure` / `.type-figure-sm` for
  numbers, `.type-title` for a screen's name, `.type-heading` for a section's,
  and `TileLabel` for an eyebrow.
- **Do not override a scale class's weight or tracking.** Rank comes from weight;
  a `font-semibold` on top flattens the ladder. Size may be overridden.

### Sheets

- **Every bottom sheet has a drag handle and pill buttons.** `SheetHandle` for
  a padded sheet, button classes from `src/constants/sheetButton.ts`, title
  `text-xl`. Cancel is grey. No `mr-*` on a `Button` icon, the gap is built in.
- **The control a sheet exists for is pinned**, never below the fold. The
  quick-add keypad sits with Save, outside the scroll.

### Large text

Every rem grows with iOS Dynamic Type (17px default, 28px at the first
accessibility size), and Greek runs long single words. The long form is in
`docs/ui-rules.md` under "Large text and long words".

- **A row with a trailing figure reflows**: text `min-w-0 flex-[1_1_6rem]`,
  figure `ml-auto shrink-0`, inside `flex flex-wrap`. `TransactionRow` is the
  reference. A figure never truncates.
- **No `h-*` or `w-*` on a box that holds text**, `min-h-*` / `min-w-*` and
  padding instead. A radius is half the one-line height, never `rounded-full`
  on something that can wrap.
- **A Button with a label that can grow** overrides the vendored
  `whitespace-nowrap` and fixed height: `h-auto min-h-* whitespace-normal`.
  Footers of buttons are `flex flex-wrap`.
- **Every `grid` names `grid-cols-1`** below its breakpoint. A bare auto
  column grows to its widest word and pushes the page sideways.
- **No `hyphens: auto` on content-sized layouts.** It shrinks min-content and
  splits titles into syllables. `body` already breaks over-long words.
- `e2e/screens-large-text.spec.ts` renders every screen, sheet and the landing
  page in Greek at 23px and 28px, light and dark, with and without high
  contrast, and fails on spill, overlapping lines and cut text. Run it after a layout change and look at the
  pictures.

---

## ✅ Before you finish

- **I18n**: every user-facing string goes through `t()`, including `aria-label`s.
- **Forms**: Zod schema in the feature's `validations.ts`; disable submit while
  invalid or submitting.
- **A way out**: every modal and flow has a visible cancel or exit.
- **Empty states** explain how to get started; errors offer a retry.
- **Tests**: a test asserts behaviour or pins a regression. Before committing a
  new one, break the line it covers and watch it fail — a test that passes
  against broken code is worse than no test.
- Run `npm run lint`, `npm run test`, `npm run build` and
  `npm run format:check`. Format only the files being changed; vendored UI and
  generated token CSS are excluded by `.prettierignore`.
- **Adding or changing an Edge Function dependency needs `npm run edge:lock`.**
  Each function is its own Deno project with a frozen `deno.lock`, so a new
  import fails `npm run edge:check` until the lock is regenerated and committed.
  `npm run audit:dependencies` covers the frontend and all six backend graphs;
  `.github/workflows/security.yml` runs both daily and fails if either rewrites
  a lockfile. The audit fails only on a high or critical advisory in code that
  ships — the app's `dependencies` graph or an Edge Function; build, lint and
  test tooling is reported as a warning (`scripts/audit/triage.mjs`). Do not
  widen that back to plain `bun audit`: it was red every day over unfixable
  tooling reports, and an alarm nobody reads protects nothing. Deploys upload `deno.json` but not `deno.lock` — what pins the
  hosted runtime is the exact version in each import map, so keep them exact.
- `npm run knip` finds dead code, and its config is what makes it
  readable: ten live files (the service worker, the recovery page, the
  Deno edge functions, the realtime stub behind a vite alias) are
  entry points knip cannot infer, and five dependencies are declared in
  `netlify.toml` or CSS rather than imported. Every ignore in
  `knip.jsonc` says why it is there — add the reason with the entry, or
  the report goes back to being noise nobody reads. knip is an exact dev
  dependency, so CI runs the reviewed version from `bun.lock`.
- `npm run typecheck` runs `tsc -b`, and it has to stay that way. The root
  `tsconfig.json` is `"files": []` plus project references, so a plain
  `tsc --noEmit` compiles **nothing** and exits 0 on a codebase full of
  errors — it read clean for a long time while it was checking no files at
  all. Build mode is what actually walks the two projects.

## 📖 Reference docs

- `docs/style-guide.md` — the code style authority, condensed.
- `docs/architecture.md` — routes, provider tree, `dataOps`, services, schema,
  edge functions. Read before touching data flow.
- `docs/full-plan.md` — the optional full plan: rules, tables, edge cases.
- `docs/ui-rules.md` — the long form of the UI rules, including colour.
- `docs/ux-principles.md` — conceptual reference (Gestalt, heuristics).
- `docs/household-sharing-design.md` — household sharing was removed on
  2026-11-29. `private.can_access_financial_space()` is still the RLS predicate
  on every finance table and now resolves to the caller only. Read before
  touching RLS.
- `design/brand/README.md` — the authority for icons, launch screens and the
  brand mark.
