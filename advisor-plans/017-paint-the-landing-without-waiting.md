# Plan 017: The landing page paints its hero at once and loads sign-in and install dialogs on demand

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 4c6ef7e -- src/pages/landing scripts/bundleBudget.mjs`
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

The landing page (`/`) is a client-rendered route, so a first-time visitor sees nothing until its JavaScript has
loaded. Two things make that slower than it needs to be:

1. The sign-in dialog (`LoginModal`) and the iOS install dialog (`IosInstallModal`) are imported statically. They
   pull Zod, `input-otp`, Radix Dialog, Turnstile and sonner into the landing's startup graph, although they only
   appear after a tap. A trial build with both lazy-loaded cut the **landing startup from 280.6 to 217.2 kB gzip
   (-23%)** and left the authenticated startup unchanged (339.3 vs 339.5 kB).
2. The hero headline sits inside `Reveal`, which starts at `opacity-0` and fades in only after an
   IntersectionObserver fires post-mount, over 500 ms. Chrome does not count an `opacity: 0` element as a Largest
   Contentful Paint candidate (web.dev/articles/lcp), so the hero's LCP is pushed back by the observer plus the fade.
   Above-the-fold content should be visible on its first paint. The `Reveal` fade stays on every section below the
   fold.

Owner-visible change: the hero no longer fades and slides in. Everything below it still does.

## Current state

- `src/pages/landing/LandingPage.tsx`: the landing route. It owns `isLoginModalOpen` and renders the modal
  unconditionally:

```tsx
// src/pages/landing/LandingPage.tsx:1-4, 17-19, 30-39, 55
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { changeAppLanguage } from '@/config/i18n';
import { LoginModal } from '@/pages/landing/components/LoginModal';
...
const LandingPage = () => {
  const { i18n } = useTranslation();
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
...
  const handleGetStarted = () => {
    setIsLoginModalOpen(true);
  };

  const handleGetPro = (plan: ProPlanId) => {
    saveUpgradeIntent(plan);
    setIsLoginModalOpen(true);
  };
...
      <LoginModal open={isLoginModalOpen} onOpenChange={setIsLoginModalOpen} />
```

- `src/pages/landing/components/LoginModal.tsx`: named export `LoginModal({ open, onOpenChange })`. Leave the file
  unchanged.
- `src/pages/landing/components/Hero.tsx`: the hero. Lines 5-6 import `IosInstallModal` and `Reveal`. Lines 39-76
  wrap four blocks in `<Reveal>`, `<Reveal delay={100}>`, `<Reveal delay={180}>` and
  `<Reveal delay={180} className="mx-auto w-full max-w-[25rem]">`. Line 78 renders
  `<IosInstallModal open={isIosModalOpen} onOpenChange={setIsIosModalOpen} />` unconditionally. `InstallButton` at
  lines 83-110 is the render-or-null helper pattern to copy.
- `src/pages/landing/components/Reveal.tsx`: renders a `<div>` with the given `className` plus the opacity and
  transform classes. Replacing a `Reveal` with a plain `<div className=...>` keeps the layout identical.
- Lazy loading precedent, copy it: `src/common/components/layout/lazyFormModules.ts:18-22`:

```ts
export const FormsManager = lazyWithRetry<FormsManagerProps>(() =>
  import('@/common/components/layout/FormsManager').then((module) => ({
    default: module.FormsManager,
  })),
);
```

  `lazyWithRetry` (`src/constants/lazyWithRetry.ts`) wraps `React.lazy` and sends a stale-chunk failure to
  `/reset.html`. Always use it, never bare `lazy`.
- Idle prefetch precedent: `src/common/components/routing/AuthenticatedLayout.tsx:35` runs
  `useEffect(() => scheduleBackgroundWork([...]), [])`. `scheduleBackgroundWork` (`src/constants/backgroundWork.ts`)
  takes `ReadonlyArray<() => Promise<unknown>>`, skips Data Saver, slow networks and weak devices, and returns a
  cancel function, which works as the effect cleanup.
- `scripts/bundleBudget.mjs:27`: `landingStartupGzipKb: 288,` with a comment above it explaining past changes. The
  file's header (lines 2-12) says budgets are set with deliberate headroom above the measured size.

## House rules for this change

- No ternaries, no `&&` in JSX, no optional chaining, no `let`. Conditional rendering goes through a render-or-null
  helper that takes one `isVisible` boolean, written as `if (isVisible) { return (...); } return null;` (see
  `InstallButton` in `Hero.tsx`).
- Small helpers live inline below the component that uses them, with inline `{ prop: Type }` types.
- Explicit booleans: `false === value`, never `!value`.
- Blank line before `return` when other statements precede it.
- Comments only for a library quirk or a non-obvious constraint, in short plain sentences, no dashes.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | 0 errors, 0 warnings |
| Landing tests | `npx vitest run src/pages/landing` | all pass |
| All tests | `npm run test` | all pass |
| Build | `npm run build` | exit 0. It may rewrite generated token files; if `git status` then shows `src/design/tokens.generated.css`, `index.html` or `netlify.toml` changed, STOP |
| Bundle budgets | `npm run budget` (after build) | "All bundle budgets met." |
| Format check | `npx prettier --check src/pages/landing` | no warnings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Suggested executor toolkit

`style-check` before reporting done. `web-perf` only if you want to confirm LCP in a browser; it is not required.

## Scope

**In scope** (the only files you may modify):
- `src/pages/landing/LandingPage.tsx`
- `src/pages/landing/components/Hero.tsx`
- `src/pages/landing/__tests__/LandingPage.test.tsx` (create)
- `scripts/bundleBudget.mjs` (the `landingStartupGzipKb` value and its comment only)

**Out of scope** (do not touch, even though they look related):
- `LoginModal.tsx`, `IosInstallModal.tsx`, `OtpForm.tsx`: their content and named exports stay as they are.
- `Reveal.tsx` and every `Reveal` outside `Hero.tsx`: below-the-fold motion stays.
- `vite.config.ts` and its `manualChunks`: grouping packages there regressed the startup before.
- Style fixes in old code next to your change. House rules apply to the lines you write.

## Steps

### Step 1: Load `LoginModal` only after the first "Get started" tap, prefetch it at idle

In `src/pages/landing/LandingPage.tsx`:

1. Replace the static `LoginModal` import with a module-level lazy component plus a loader the prefetch can reuse:

```tsx
const loadLoginModal = () => import('@/pages/landing/components/LoginModal');

const LoginModal = lazyWithRetry(() =>
  loadLoginModal().then((module) => ({ default: module.LoginModal })),
);
```

2. Add `const [hasRequestedLogin, setHasRequestedLogin] = useState(false);`. Set it to `true` in both
   `handleGetStarted` and `handleGetPro`, next to `setIsLoginModalOpen(true)`. It never goes back to `false`, so the
   dialog stays mounted after its first open and Radix can play the close animation.
3. Prefetch at idle on capable devices: `useEffect(() => scheduleBackgroundWork([loadLoginModal]), []);`
4. Replace the `<LoginModal ... />` line with
   `<LazyLoginModal isVisible={hasRequestedLogin} open={isLoginModalOpen} onOpenChange={setIsLoginModalOpen} />` and
   add this helper below the default export:

```tsx
const LazyLoginModal = ({
  isVisible,
  open,
  onOpenChange,
}: {
  isVisible: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  if (isVisible) {
    return (
      <Suspense fallback={null}>
        <LoginModal open={open} onOpenChange={onOpenChange} />
      </Suspense>
    );
  }

  return null;
};
```

5. Imports: `Suspense`, `useEffect`, `useState` from `react`, `lazyWithRetry` from `@/constants/lazyWithRetry`,
   `scheduleBackgroundWork` from `@/constants/backgroundWork`.

**Verify**: `npm run typecheck` → exit 0, and `npx vitest run src/pages/landing` → all pass.

### Step 2: Same pattern for `IosInstallModal` in `Hero.tsx`

1. Replace the static import with `loadIosInstallModal` and a `lazyWithRetry` component, exactly as in Step 1.
2. Add `hasRequestedIosModal` state, set to `true` in `handleInstall` in the branch that calls
   `setIsIosModalOpen(true)`.
3. Replace line 78 with a `LazyIosInstallModal` render-or-null helper below `InstallButton`, same shape as
   `LazyLoginModal`.
4. Do not prefetch this one. It is for iOS Safari visitors who tap Install, and the tap can wait for one small chunk.

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Show the hero without the fade

In `Hero.tsx` replace the four `Reveal` wrappers (lines 39-76) with plain `<div>` elements, keeping
`className="mx-auto w-full max-w-[25rem]"` on the last one. Remove the `Reveal` import. Change nothing else in the
markup.

**Verify**: `grep -n "Reveal" src/pages/landing/components/Hero.tsx` → no output, and `npm run typecheck` → exit 0.

### Step 4: Test that the dialog still opens

Create `src/pages/landing/__tests__/LandingPage.test.tsx`. Model it on
`src/pages/landing/components/__tests__/LoginModal.test.tsx`, which mocks `OtpForm` and asserts translation keys
(the test setup returns keys as text). Cases:

- Before any tap, `screen.queryByText('auth.emailTitle')` is not in the document.
- After clicking the hero's primary button (`landing.hero.primaryCta`), `await screen.findByText('auth.emailTitle')`
  resolves: the lazy chunk loaded and the dialog opened.

Mock `OtpForm` like the existing test, plus any hook that touches the network or browser APIs jsdom lacks. If
rendering the whole `LandingPage` needs more than three mocks, test `LazyLoginModal`'s behaviour through `Hero` plus a
small wrapper instead, and say so in your report.

Break-check: temporarily change `isVisible={hasRequestedLogin}` to `isVisible={false}`, confirm the second case fails,
then change it back. Do not use `git stash`.

**Verify**: `npx vitest run src/pages/landing` → all pass, including the 2 new cases.

### Step 5: Measure and ratchet the landing budget

Run `npm run build` then `npm run budget`. The `landing startup` row should read about 217 kB (the trial build
measured 217.2). Set `landingStartupGzipKb` to the measured value rounded up plus about 3 kB of headroom (for example
`220` for 217.2), matching the header's rule. Add one line to the comment above it:
`// 220 after the sign-in and install dialogs became lazy (plan 017).` (use your number).

**Verify**: `npm run budget` → "All bundle budgets met.", and `landing startup` is under 225 kB.

## Test plan

- New: `src/pages/landing/__tests__/LandingPage.test.tsx`, two cases above, break-checked.
- Existing: `LoginModal.test.tsx` and `Faq.test.tsx` still pass unchanged.
- Budget: `npm run budget` is the regression guard for the bundle part.

## Done criteria

All must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm run lint` reports 0 errors and 0 warnings
- [ ] `npm run test` passes, including the 2 new cases
- [ ] `npm run build` and `npm run budget` pass, landing startup under 225 kB
- [ ] `npx prettier --check src/pages/landing` clean
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- `landing startup` after Step 5 is above 240 kB. Something else still pulls the dialog code in; report which chunk
  (`npm run budget` lists file counts, the chunk names in `dist/assets` show the rest).
- `authenticated startup` grows by more than 2 kB.
- The build rewrites `src/design/tokens.generated.css`, `index.html` or `netlify.toml`.
- A step's verification fails twice after a reasonable fix.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- Anything added to the landing page that imports from `@/constants/validations`, `@/common/ui/dialog` or
  `input-otp` statically will undo this. The lowered budget catches it.
- The first "Get started" tap on a device that skipped the idle prefetch (Data Saver, slow network) waits for the
  dialog chunk. That is the deliberate trade.
- Left out: preloading the hero's font face, and prerendering the landing to static HTML. Both are in the README's
  further findings.
