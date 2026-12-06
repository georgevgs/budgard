# Plan 011: Signing out removes the cached financial data and never fails silently

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat a7c0d91 -- src/constants/authStore.ts src/common/api/authApi.ts src/pages/settings/hooks/useSettingsHandlers.ts src/pages/settings/hooks/useSecuritySettings.ts src/locales`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `a7c0d91`, 2026-12-06

## Why this matters

Budgard keeps two snapshots in `localStorage` so the next launch paints instantly: `budgard-data-snapshot` (12 months
of expenses and incomes with descriptions and amounts, categories, budgets, recurring items) and
`budgard-subscription-snapshot`. The only code that deletes them runs inside providers that are already unmounted at
sign-out, so after "Sign out" or "Delete account" the whole history stays readable in the browser. On a shared or
borrowed device the next person can read it.

Second, `supabase.auth.signOut()` defaults to `scope: 'global'`, and on a network error, timeout or 5xx it returns
`{ error }` **without** removing the session. The app ignores that result, so signing out while offline (a normal case
in this offline-first PWA) silently leaves the user signed in, and "Sign out everywhere" can fail while the user
believes their lost phone was cut off.

## Current state

- `src/App.tsx:44-52` renders `<AuthenticatedApp />` only while `session` exists, otherwise `<PublicApp />`. The data
  and subscription providers live only inside the authenticated tree, so they unmount at sign-out and never observe an
  empty user id.
- `src/common/hooks/data/useDataLifecycle.ts:44-46`: `if ('' === userId) { clearDataSnapshot(); return; }`. Dead in
  practice for the reason above. Leave it alone.
- `src/common/hooks/useSubscriptionState.ts:56` and `:83`: the same unreachable `clearSubscriptionSnapshot()`. Leave it.
- `src/constants/dataCache.ts:151` exports `clearDataSnapshot()`; `src/constants/subscriptionCache.ts:100` exports
  `clearSubscriptionSnapshot()`. Both only call `localStorage.removeItem` inside a try/catch. Keys:
  `'budgard-data-snapshot'` (`dataCache.ts:43`) and `'budgard-subscription-snapshot'` (`subscriptionCache.ts:22`).
- `src/common/hooks/data/useDataSnapshot.ts`: saves on a 2s debounce timer that its effect cleanup clears on
  unmount. There is no save on unmount, so clearing before the tree unmounts is enough.
- `src/constants/authStore.ts` owns the auth state. The `onAuthStateChange` listener (from line 63) ends a session in
  exactly three places: the recovery `.then` else branch, the recovery `.catch` branch (a rejected refresh), and the
  end of the listener. Two of them:

```ts
// authStore.ts ~line 93, inside the iOS recovery timer, refresh failed:
            _lastKnownSession = null;
            notify({ session: null, isLoading: false });

// authStore.ts ~line 117, the end of the listener:
  _intentionalSignOut = false;
  _lastKnownSession = null;
  notify({ session, isLoading: false });
});
```

  `markIntentionalSignOut()` (line 59) sets `_intentionalSignOut = true`; there is no way to unset it.

- `src/common/api/authApi.ts:33-52`:

```ts
  // The push row is released first, while the session can still delete it.
  async signOut() {
    markIntentionalSignOut();
    await releaseDevicePush();

    return supabase.auth.signOut();
  },

  // Revokes every refresh token for the account, not just this browser's.
  // ...
  async signOutEverywhere() {
    markIntentionalSignOut();
    await releaseAccountPush(getCurrentUserId());

    return supabase.auth.signOut({ scope: 'global' });
  },
```

- Installed `@supabase/auth-js` (`node_modules/@supabase/auth-js/dist/module/GoTrueClient.js`, `_signOut` near line
  3449): with `scope: 'local'` the stored session is removed **before** the revoke request is sent, so this-device
  sign-out never depends on the network. With `global` a failed request returns `{ error }` and keeps the session.
- `src/pages/settings/hooks/useSettingsHandlers.ts:79-85`:

```ts
  const handleSignOut = async () => {
    try {
      await authApi.signOut();
    } catch {
      // Supabase clears local session even on network failure
    }
  };
```

- `src/pages/settings/hooks/useSecuritySettings.ts` (whole file):

```ts
import { useState } from 'react';
import { authApi } from '@/common/api/authApi';

export const useSecuritySettings = () => {
  const [isConfirmingSignOutAll, setIsConfirmingSignOutAll] = useState(false);

  return {
    isConfirmingSignOutAll,
    setIsConfirmingSignOutAll,
    handleSignOutEverywhere: async () => {
      setIsConfirmingSignOutAll(false);
      await authApi.signOutEverywhere();
    },
  };
};
```

- Toasts: `useSettingsHandlers.ts:10,24` uses `import { useToast } from '@/common/hooks/useToast'` then
  `const { toast } = useToast();` and `toast({ title: t('...'), variant: 'destructive' })`. Copy that.
- Translations: `src/locales/en/translation.json` and `src/locales/el/translation.json`. The `security.sessions`
  object (en ~line 1497) holds `label`, `description`, `signOutEverywhere`, `signOutConfirm`.
  `src/test/invariants/i18nParity.test.ts` fails if a key exists in one locale only.
- Account deletion (`src/common/hooks/dataOps/useSettingsOps.ts:84-93`) calls `authApi.signOut()` after the server
  deleted the user, so it inherits the fix. Do not edit it.

## House rules for this change

- No ternaries, no optional chaining `?.`, no `let`, no `&&` in JSX. Yoda comparisons on non-booleans:
  `null !== result.error`.
- Positive checks; no early return except a top-of-function null guard.
- Blank line before `return` when other statements precede it.
- Every user-facing string goes through `t()`.
- Comments only for a library quirk, short plain sentences, no em dashes.
- Full rules: `~/.agents/AGENTS.md`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Narrow tests | `bunx vitest run src/constants/__tests__/authStore.test.ts src/common/api/__tests__/authApi.test.ts src/pages/settings/hooks/__tests__` | all pass |
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | exit 0, 0 warnings |
| All tests | `npm run test` | all pass |
| Format check (touched files only) | `bunx prettier --check <files you changed>` | all formatted |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Scope

**In scope** (the only files you may modify):
- `src/constants/authStore.ts`
- `src/common/api/authApi.ts`
- `src/pages/settings/hooks/useSettingsHandlers.ts`
- `src/pages/settings/hooks/useSecuritySettings.ts`
- `src/locales/en/translation.json`, `src/locales/el/translation.json` (one new key each)
- `src/constants/__tests__/authStore.test.ts`
- `src/common/api/__tests__/authApi.test.ts`
- `src/pages/settings/hooks/__tests__/useSecuritySettings.test.ts` (create)

**Out of scope**:
- `useDataLifecycle.ts`, `useSubscriptionState.ts`, `dataCache.ts`, `subscriptionCache.ts`: their unreachable
  branches stay; removing them is a separate clean-up.
- The offline queue (`src/constants/offlineQueue.ts`): kept across sign-out on purpose, scoped per user.
- `useSettingsOps.ts`, `SecuritySection.tsx`, `ConfirmDestructiveDialog.tsx`.

## Steps

### Step 1: Clear both snapshots wherever the auth store ends a session

In `src/constants/authStore.ts`:
- import `clearDataSnapshot` from `@/constants/dataCache` and `clearSubscriptionSnapshot` from
  `@/constants/subscriptionCache`.
- add, below the existing module-level helpers, a small arrow helper:

```ts
// The snapshots outlive the providers that write them, so the session end
// clears them here, before the signed-in tree unmounts.
const clearSignedInSnapshots = () => {
  clearDataSnapshot();
  clearSubscriptionSnapshot();
};
```

- call `clearSignedInSnapshots();` immediately before **all three** `notify({ session: null, ... })` sites listed in
  "Current state" (the recovery `.then` else branch, the recovery `.catch` branch, and the end of the listener). Do not call it in the `if (session)`
  branch or before the recovery timer is armed (the iOS spurious `SIGNED_OUT` must keep the data).

**Verify**: `grep -n "clearSignedInSnapshots" src/constants/authStore.ts` → one definition and three calls.

### Step 2: Sign out this device locally first, and allow undoing the intent flag

In `src/constants/authStore.ts` add next to `markIntentionalSignOut`:

```ts
export const clearIntentionalSignOut = () => {
  _intentionalSignOut = false;
};
```

In `src/common/api/authApi.ts`:
- `signOut()` returns `supabase.auth.signOut({ scope: 'local' })`. Replace the comment above it with one plain line:
  `// Local scope removes this device's session before the request, so it works offline.` (keep the existing push
  comment line too).
- `signOutEverywhere()`: await the result; if `null !== result.error`, call `clearIntentionalSignOut()` (import it)
  so the iOS refresh recovery keeps working for the still-valid session. Return the result either way. Shape:

```ts
  async signOutEverywhere() {
    markIntentionalSignOut();
    await releaseAccountPush(getCurrentUserId());
    const result = await supabase.auth.signOut({ scope: 'global' });
    if (null !== result.error) {
      clearIntentionalSignOut();
    }

    return result;
  },
```

Note: "Sign out" now ends only this device's session (Supabase's documented meaning); the Settings "Sign out
everywhere" action remains the way to end all sessions.

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Report a failed "Sign out everywhere"

In `src/locales/en/translation.json` add `"signOutEverywhereFailed": "Could not sign out of your other devices. Check your connection and try again."`
inside `security.sessions`. Add the Greek translation under the same key in `src/locales/el/translation.json`
(natural Greek, same meaning).

Rewrite `src/pages/settings/hooks/useSecuritySettings.ts` so `handleSignOutEverywhere` checks the returned error and
shows a destructive toast:

```ts
    handleSignOutEverywhere: async () => {
      setIsConfirmingSignOutAll(false);
      const result = await authApi.signOutEverywhere();
      if (null !== result.error) {
        toast({
          title: t('security.sessions.signOutEverywhereFailed'),
          variant: 'destructive',
        });
      }
    },
```

using `useTranslation` from `react-i18next` and `useToast` from `@/common/hooks/useToast`.

In `src/pages/settings/hooks/useSettingsHandlers.ts` replace the wrong comment in `handleSignOut`'s catch with:
`// Local sign-out has already removed the session, a failed revoke request is not shown.`

**Verify**: `bunx vitest run src/test/invariants/i18nParity.test.ts` → pass.

### Step 4: Tests

- `src/constants/__tests__/authStore.test.ts`: follow the existing "signs out after failed recovery" and
  "markIntentionalSignOut prevents recovery attempt" tests (fake timers, `authChangeCallback`). Add:
  1. after `markIntentionalSignOut()` and a `SIGNED_OUT` with `null` session, `localStorage.getItem('budgard-data-snapshot')`
     and `localStorage.getItem('budgard-subscription-snapshot')` are `null` (seed both with `localStorage.setItem`
     first).
  2. after a failed recovery (the existing flow), both keys are gone; same when `refreshSession` rejects (the `.catch` path).
  3. a spurious `SIGNED_OUT` that recovers successfully keeps both keys.
- `src/common/api/__tests__/authApi.test.ts`: `signOut` calls `supabase.auth.signOut` with `{ scope: 'local' }`;
  `signOutEverywhere` calls `clearIntentionalSignOut` when the result has an error and not when it succeeds (add
  `clearIntentionalSignOut: vi.fn()` to the existing `vi.mock('@/constants/authStore', ...)`).
- Create `src/pages/settings/hooks/__tests__/useSecuritySettings.test.ts` modelled on `useSettingsHandlers.test.ts`
  (mock `authApi` and `useToast` the same way): failure shows the destructive toast with the new key, success shows
  none.

Before keeping each new test, break the line it covers (remove the `clearSignedInSnapshots()` call, or the error
check) and confirm the test fails, then restore the line.

**Verify**: the narrow test command → all pass, including the new tests.

## Done criteria

- [ ] `npm run typecheck`, `npm run lint`, `npm run test` exit 0
- [ ] `bunx prettier --check` on every changed file passes
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed

## STOP conditions

- The `notify({ session: null ...})` sites in `authStore.ts` are not the three described, or there is a fourth one.
- `supabase.auth.signOut` in `node_modules/@supabase/auth-js` does not remove the session before the request for
  `scope: 'local'` (read `_signOut`).
- Importing the cache modules into `authStore.ts` creates an import cycle that breaks tests.
- A house-lint finding looks wrong. Name the rule and stop.

## Maintenance notes

- `releaseAccountPush` still runs before a "Sign out everywhere" that may fail, so push rows can be deleted while
  sessions survive. The user re-enables push from Settings; acceptable, noted for the reviewer.
- The unreachable clears in `useDataLifecycle.ts` and `useSubscriptionState.ts` are now redundant; delete them in a
  later clean-up.
