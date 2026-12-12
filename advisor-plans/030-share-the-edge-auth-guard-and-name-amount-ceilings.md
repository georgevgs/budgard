# Plan 030: Share the Edge auth guard and name the amount ceilings

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Never deploy an Edge Function, the owner does that by hand.
> Code style follows `~/.agents/AGENTS.md`, the rules that matter most here are inlined below. When done, update this
> plan's row in `advisor-plans/README.md`, unless a reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- supabase/functions/delete-account supabase/functions/stripe-checkout supabase/functions/stripe-portal supabase/functions/_shared src/test/invariants src/constants/validations.ts src/constants/__tests__/validations.test.ts src/pages/expenses/validations.ts src/pages/income/validations.ts src/pages/recurring/validations.ts src/pages/plan/validations.ts src/pages/expenses/utils/receiptParse.ts src/common/components/csvImport/utils/csvImport.ts src/pages/plan/hooks/useCategoryBudgetDrafts.ts`
> Plan 028 (hooks return values) edits `src/pages/plan/hooks/useCategoryBudgetDrafts.ts` and probably its test. This
> plan depends on it: if 028 has landed, the only expected difference is in that hook and its test, and the
> ceiling line you need is found by its text (`amount > 10000000`), not by line number. Any other difference from the
> excerpts below is a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: advisor-plans/028-*.md (hooks return values: both plans edit `useCategoryBudgetDrafts.ts`)
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

Two small duplications, one plan, two parts with no shared files (either can land alone).

**Part 1.** `stripe-checkout` and `stripe-portal` carry the same 25-line authentication block (read the header, build a
user-scoped client, call `getUser`, refuse), and `delete-account` carries a near copy. A fourth function would copy it
again, and one copy can drift from the others on the one thing that must not drift, which accounts are refused. One
shared helper does the identity step, while each function keeps its own explicit session-assurance check, so the
password-session rule stays visible and pinned in every caller.

**Part 2.** The transaction amount ceiling `1000000` is written in five places and the budget ceiling `10000000` in two,
next to error messages that print the same numbers (`1.000.000`, `10.000.000`) in two locales. Change one number and the
others silently disagree: the form would allow what import refuses, or tell the user a limit that is not the limit.
Naming each ceiling once, with a test tying the message text to it, makes that impossible.

## Current state

### Part 1: the auth block

`supabase/functions/stripe-checkout/index.ts:50-73` and `supabase/functions/stripe-portal/index.ts:32-55` (identical
apart from the function name in log lines):

```ts
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Missing authorization header' }, 401);
    }

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    // Budgard never issues password sessions; one here was registered through
    // the raw auth API against an address its holder may not control.
    if (!isPasswordlessSession(authHeader)) {
      return jsonResponse({ error: 'reauth_required' }, 403);
    }
```

`supabase/functions/delete-account/index.ts:33-77` is the same shape with manual `new Response(JSON.stringify(...))`
refusals instead of `jsonResponder`, a `supabaseServiceKey` it still needs afterwards, and a different session check:

```ts
    if (!isRecentlyAuthenticated(authHeader, REAUTH_WINDOW_SECONDS)) {
      return new Response(JSON.stringify({ error: 'reauth_required' }), { status: 403, headers: {...} });
    }
```

(`isRecentlyAuthenticated` itself refuses `password` and `anonymous` sessions, then also requires a recent sign-in,
`_shared/sessionAssurance.ts:59-77`.) Its `userClient` is used only for `getUser`, the later work uses `adminClient`.

`supabase/functions/_shared/` holds dependency-free TypeScript only (`cors.ts`, `sessionAssurance.ts`,
`stripeBilling.ts`, `stripeErrors.ts`, ...). None imports `'supabase'` or reads `Deno`, which is why vitest and
`tsc -b` can load them (`src/test/invariants/sessionAssurance.test.ts` imports `sessionAssurance.ts` directly,
`stripeCheckoutHandler.test.ts:2` imports `stripeErrors.ts` through `@/../supabase/functions/_shared/...`). The new
helper must keep that property: no `Deno`, no `'supabase'` import, the caller passes `createClient` in. Each function is
its own Deno project (`deno.json`, frozen `deno.lock`) and Deno imports are relative with extensions
(`'../_shared/cors.ts'`), there is no tsconfig alias there.

Invariants that pin this area, and what they need to keep passing:

- `src/test/invariants/edgeFunctionMethods.test.ts:51-62`, `%s refuses password sessions`, for `delete-account`,
  `stripe-checkout`, `stripe-portal`: the source must contain `from '../_shared/sessionAssurance.ts'` and match
  `/if \(!(isPasswordlessSession|isRecentlyAuthenticated)\(authHeader/`. This is why the helper below does NOT take
  over the session check: each function keeps that line, with a variable still called `authHeader`.
- `src/test/invariants/sessionAssurance.test.ts`: unit tests of `sessionAssurance.ts`, and a test that
  `UNTRUSTED_METHODS` equals the list in `supabase/migrations/20260925100000_reject_password_sessions.sql`. Do not edit
  `sessionAssurance.ts` or either file.
- `src/test/invariants/stripeCheckoutHandler.test.ts`: runs the real `stripe-checkout/index.ts` through
  `edgeFunctionHarness.ts` `loadEdgeHandler(name, bindings)`, which strips every `import` statement and supplies the
  imported names as `bindings` (`createClient`, `corsHeadersFor`, `jsonResponder`, `isPasswordlessSession`, ...).
  `Deno.env.get(...)` returns the string `'test-runtime-value'`. The `createClient` binding tells the user client from
  the admin client by argument count (3 args is the user client, 2 is the admin client, see `pickClient`). A new import
  in an `index.ts` needs a new binding in these tests.
- There is no handler test for `stripe-portal` or `delete-account` today, only the textual checks above and
  `accountDeletion.test.ts` for the deletion sequence. Part 1 adds them first, against the unchanged code.

CLAUDE.md, quoted: "Password sessions are refused in two places, in lock-step. ... `supabase/functions/_shared/sessionAssurance.ts`
(delete-account, Stripe checkout and portal) refuse any session whose `amr` names `password` or `anonymous`."

### Part 2: the ceilings

Verified occurrences (`grep -rn "1000000\|10000000\|1_000_000\|10_000_000" src`):

| File | Line | Code | Ceiling |
| --- | --- | --- | --- |
| `src/pages/expenses/validations.ts` | 18 | `return amount > 0 && amount <= 1000000;` message key `validation.amountMax1M` | 1M |
| `src/pages/income/validations.ts` | 18 | same, `validation.amountMax1M` | 1M |
| `src/pages/recurring/validations.ts` | 15 | same, `validation.amountMax1M` | 1M |
| `src/pages/expenses/utils/receiptParse.ts` | 46, 111 | `const MAX_AMOUNT = 1000000;` used in `value > MAX_AMOUNT` | 1M |
| `src/common/components/csvImport/utils/csvImport.ts` | 221, 269 | `const MAX_AMOUNT = 1_000_000;` used in `MAX_AMOUNT < amount`, message key `import.rowErrors.amountTooLarge` | 1M |
| `src/pages/plan/validations.ts` | 14 | `return amount > 0 && amount <= 10000000;` message key `validation.amountMax10M` | 10M |
| `src/pages/plan/hooks/useCategoryBudgetDrafts.ts` | 218 | `if (!Number.isFinite(amount) \|\| amount <= 0 \|\| amount > 10000000) {` inside `computeDiff` | 10M |

Locale texts that print the numbers (both `src/locales/en/translation.json` and `src/locales/el/translation.json`, same
lines): `validation.amountMax1M` at line 1427 ("Amount must be between 0 and 1.000.000"), `validation.amountMax10M` at 1428
("... 10.000.000"), `import.rowErrors.amountTooLarge` at 919 ("Amount must be less than 1.000.000"). The key names carry
the magnitude (`1M`, `10M`), leave the keys alone.

Not part of this plan:

- `src/constants/money.ts:144` `MAX_PLAUSIBLE_RATE = 1_000_000`: an exchange-rate bound, a different concept.
- `src/common/hooks/useAmountPad.ts:6` `const MAX_CENTS = 100_000_000;` is the same 1,000,000 ceiling counted in cents
  (the audit missed it). The house rules ask for a flat literal plus a one-line derivation comment for author-time
  arithmetic, not a computed constant, and `useAmountPad.test.ts:58,83` pins it at 1,000,000. Leave it, see
  Maintenance notes.
- The database has no matching CHECK on `expenses.amount`; the ceiling is client-side for transactions. `category_budgets`
  has none either (the 10M CHECK in `20250104165613_remote_schema.sql:141` is on a table dropped long ago).

Existing tests that already pin the rejection side: `validations.test.ts:78` (expense over 1M), `:263` (budget over 10M),
`csvImport.test.ts:300` (1000001), `receiptParse.test.ts:86` (2,000,000), `useCategoryBudgetDrafts.test.ts:201`
(99,999,999). Not pinned: the income and recurring schemas, the inclusive boundary (exactly the ceiling is accepted)
anywhere, and the number printed in the messages.

Repo conventions: shared validation primitives live in `src/constants/validations.ts` (CLAUDE.md: "`src/constants/validations.ts`
holds only the shared primitives they are built from"), next to `AMOUNT_PATTERN`. All five consumer files already import
from `@/constants/validations` or sit in a chunk that does (`csvValues.ts` imports it, `useReceiptUpload.ts` imports it),
so no new chunk edge is created.

## House rules for this change

- Yoda on non-boolean comparisons, constant on the left: `0 < amount && MAX_TRANSACTION_AMOUNT >= amount`,
  `MAX_BUDGET_AMOUNT < amount`. Explicit booleans: `false === Number.isFinite(amount)`, not `!Number.isFinite(...)`.
  Explicit null checks: `null !== error`, never `userError || !user`.
- Positive checks and if / else. The only negative early return is a top-of-function guard. The `instanceof Response`
  guard right after the method checks in each handler is that guard, write it exactly as shown.
- No ternaries, no `?.`, no `let`, no abbreviations (`request`, `error`, not `req` in new code you write inside the
  helper), blank line before `return`. Functions returning `T | null` end in `OrNull`.
- Edge Functions are Deno projects: relative imports with extension (`'../_shared/authenticateCaller.ts'`), no tsconfig
  alias, no `Deno` global and no `'supabase'` import in `_shared` files.
- Comments only for a library quirk or a domain-format construct, short plain sentences, no dashes.
- Every user-facing string stays as it is, no locale file changes.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/test/invariants src/constants/__tests__/validations.test.ts` | all pass |
| Part 2 tests | `bun run test -- src/constants src/pages/expenses src/pages/plan src/common/components/csvImport` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743 before your new cases) |
| Edge Functions | `npm run edge:check` | exit 0 for all six functions (frozen lock, no lockfile rewrite) |
| Build | `bun run build` | exit 0, `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html` or `netlify.toml` |
| Format | `bunx prettier --write <changed src files>` then `bun run format:check` | exit 0 (format check covers `src` only, so also keep the `supabase/functions` files in the style of their neighbours: single quotes, 2 spaces, trailing commas) |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

Do not run `npm run edge:lock`: no dependency changes, so no `deno.lock` may change. After `edge:check`,
`git status --short -- supabase/functions` must show only the files you edited.

## Suggested executor toolkit

`supabase` skill for Edge Function conventions, `style-check` before reporting done.

## Scope

**In scope** (the only files you may modify or create):
- `supabase/functions/_shared/authenticateCaller.ts` (create)
- `supabase/functions/delete-account/index.ts`
- `supabase/functions/stripe-checkout/index.ts`
- `supabase/functions/stripe-portal/index.ts`
- `src/test/invariants/authenticateCaller.test.ts` (create)
- `src/test/invariants/stripePortalHandler.test.ts` (create)
- `src/test/invariants/deleteAccountHandler.test.ts` (create)
- `src/test/invariants/stripeCheckoutHandler.test.ts` (one import and one binding)
- `src/constants/validations.ts`
- `src/constants/__tests__/validations.test.ts`
- `src/pages/expenses/validations.ts`, `src/pages/income/validations.ts`, `src/pages/recurring/validations.ts`,
  `src/pages/plan/validations.ts`
- `src/pages/expenses/utils/receiptParse.ts` and its test `src/pages/expenses/utils/__tests__/receiptParse.test.ts`
- `src/common/components/csvImport/utils/csvImport.ts` and its test
  `src/common/components/csvImport/utils/__tests__/csvImport.test.ts`
- `src/pages/plan/hooks/useCategoryBudgetDrafts.ts` and its test `src/pages/plan/hooks/__tests__/useCategoryBudgetDrafts.test.ts`

**Out of scope** (do not touch, even though they look related):
- `supabase/functions/_shared/sessionAssurance.ts` and `sessionAssurance.test.ts`: the session policy and its
  lock-step test with the migration.
- `src/test/invariants/edgeFunctionMethods.test.ts`: it must pass unchanged, that is the proof the session check
  stayed in every caller.
- `send-push-notifications`, `stripe-webhook`, `stripe-prices` (different auth: cron token, Stripe signature, public).
- `src/constants/money.ts` (`MAX_PLAUSIBLE_RATE`), `useAmountPad.ts` (`MAX_CENTS`), locale files, `deno.json`,
  `deno.lock`.
- Any `renderX` or style clean-up in the touched files beyond the lines named here.

## Steps

## Part 1: shared auth guard

### Step 1: Create the helper and its unit test

Create `supabase/functions/_shared/authenticateCaller.ts`:

```ts
// Identifies the caller of an Edge Function from its Authorization header.
//
// This is identity only. Whether the session is acceptable (never a password
// or anonymous one, see sessionAssurance.ts) stays an explicit check in each
// function, so it reads in the handler and the invariant tests can pin it.
//
// The Supabase client is passed in so this file imports nothing and runs
// under both Deno and the test runner.

type CallerUser = { id: string; email?: string };

type CallerClient = {
  auth: {
    getUser: () => Promise<{
      data: { user: CallerUser | null };
      error: unknown;
    }>;
  };
};

type CreateClient<Client> = (
  url: string,
  key: string,
  options: { global: { headers: { Authorization: string } } },
) => Client;

type JsonResponder = (
  body: Record<string, unknown>,
  status: number,
) => Response;

type AuthenticateCallerOptions<Client> = {
  request: Request;
  jsonResponse: JsonResponder;
  createClient: CreateClient<Client>;
  supabaseUrl: string;
  anonKey: string;
};

export type AuthenticatedCaller<Client> = {
  authHeader: string;
  user: CallerUser;
  userClient: Client;
};

export const authenticateCaller = async <Client extends CallerClient>({
  request,
  jsonResponse,
  createClient,
  supabaseUrl,
  anonKey,
}: AuthenticateCallerOptions<Client>): Promise<
  AuthenticatedCaller<Client> | Response
> => {
  const authHeader = request.headers.get('Authorization');

  if (null === authHeader || '' === authHeader) {
    return jsonResponse({ error: 'Missing authorization header' }, 401);
  } else {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data, error } = await userClient.auth.getUser();

    if (null === error && null !== data.user) {
      return { authHeader, user: data.user, userClient };
    } else {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
  }
};
```

This shape was type-checked against the real `createClient` from `@supabase/supabase-js@2.119.2` under the repo's strict
options, `userClient.from(...)`, `.rpc(...)` and `user.email` keep their real types at the call sites. The function
returns a `Response` for a refusal and the caller object otherwise, callers narrow with `instanceof Response`.

Create `src/test/invariants/authenticateCaller.test.ts` (import the helper as
`@/../supabase/functions/_shared/authenticateCaller.ts`, same form as `stripeCheckoutHandler.test.ts:2`). Use a
`makeRequest(authorization)` helper building `new Request('https://example.test', { method: 'POST', headers })`, a
`jsonResponse` stub returning `new Response(JSON.stringify(body), { status })`, and a fake client factory whose
`getUser` is a `vi.fn()`. Cases:

1. `refuses a request without an Authorization header`: status 401, body `{ error: 'Missing authorization header' }`,
   `createClient` not called.
2. `refuses an empty Authorization header the same way` (status 401, same body).
3. `refuses a token the auth server rejects`: `getUser` resolves `{ data: { user: null }, error: new Error('bad') }`,
   status 401, body `{ error: 'Unauthorized' }`.
4. `refuses when the auth server returns no user without an error`: `{ data: { user: null }, error: null }`, 401.
5. `returns the header, the user and the same client it built`: `getUser` resolves a user `{ id: 'u1', email: 'a@b.test' }`,
   result is not a `Response`, `result.authHeader` equals the header, `result.user` the user, `result.userClient` is
   the object the factory returned, and the factory was called with the URL, the anon key and
   `{ global: { headers: { Authorization: <header> } } }`.
6. `lets a failing lookup reach the handler's own error path`: `getUser` rejects, `await expect(...).rejects.toThrow()`.

Break-check, then restore: change `null === error` to `true` (case 3 fails), drop the `'' === authHeader` half (case 2
fails), return `Unauthorized` before building the client (case 5 fails).

**Verify**: `bun run test -- src/test/invariants/authenticateCaller.test.ts` → 6 pass; `bun run typecheck` → exit 0.

### Step 2: Pin the current behaviour of `stripe-portal` and `delete-account`

Write both handler tests now, against the unchanged functions, they must pass before Step 3. Model them on
`stripeCheckoutHandler.test.ts` (`loadEdgeHandler`, `vi.stubGlobal('fetch', ...)`, `afterEach(vi.unstubAllGlobals)`).
Use the real shared modules where they are dependency-free, imported through `@/../supabase/functions/_shared/...`:
`cors.ts` (`corsHeadersFor`, `jsonResponder`), `stripeBilling.ts` (`resolveStripeCustomerReference`),
`stripeErrors.ts` (`describeStripeError`) and the new `authenticateCaller` (the unchanged handlers do not use it, an
unused binding is harmless, the changed ones will). Fake only `createClient`, `isPasswordlessSession` /
`isRecentlyAuthenticated` and the effects.

`stripePortalHandler.test.ts`, bindings `{ createClient, corsHeadersFor, jsonResponder, isPasswordlessSession,
resolveStripeCustomerReference, describeStripeError, authenticateCaller }`, where `createClient` returns a user client
`{ auth: { getUser }, from: () => ({ select: () => ({ maybeSingle }) }) }` (`getUser` resolves
`{ data: { user: { id: 'user-1' } }, error: null }` by default). Cases:

1. `rejects a GET with 405` (status 405, `{ error: 'Method not allowed' }`).
2. `refuses a request without an Authorization header` (401, `Missing authorization header`, `fetch` not called).
3. `refuses a token the auth server rejects` (401, `Unauthorized`).
4. `asks a password session to sign in again` (`isPasswordlessSession` returns false: 403, `{ error: 'reauth_required' }`,
   the subscription query not run, `fetch` not called).
5. `says there is no subscription without a Stripe customer` (`maybeSingle` resolves `{ data: null, error: null }`: 404).
6. `opens the portal` (`maybeSingle` resolves `{ data: { stripe_customer_id: 'cus_123' }, error: null }`, stubbed
   `fetch` resolves `{ ok: true, json: async () => ({ url: 'https://billing.test/portal' }) }`: 200, body
   `{ url: 'https://billing.test/portal' }`, and the `fetch` call's `body` is a `URLSearchParams` holding
   `customer=cus_123` and `return_url=https://budgard.com/settings`).

`deleteAccountHandler.test.ts`, bindings `{ createClient, runAccountDeletion, corsHeadersFor, jsonResponder,
isRecentlyAuthenticated, emptyStorageFolder, cancelStripeSubscription, closeCheckoutSessionOrNull,
listLiveStripeSubscriptions, resolveStripeCustomerReference, authenticateCaller }`. `createClient` returns the user
client for 3 arguments and an admin client for 2 (`pickClient` as in the checkout test), `runAccountDeletion` is a
`vi.fn().mockResolvedValue(undefined)`. Cases:

1. `rejects a GET with 405`.
2. `refuses a request without an Authorization header` (401, `runAccountDeletion` not called).
3. `refuses a token the auth server rejects` (401, `runAccountDeletion` not called).
4. `asks for a fresh sign-in when the session is not recent` (`isRecentlyAuthenticated` returns false: 403,
   `{ error: 'reauth_required' }`, `runAccountDeletion` not called, and `isRecentlyAuthenticated` was called with the
   request's header and `600`).
5. `deletes through the full sequence for a recent email session` (`isRecentlyAuthenticated` true: 200, body
   `{ success: true }`, `runAccountDeletion` called once).
6. `answers 500 and leaves the account when the sequence throws` (`runAccountDeletion` rejects, silence
   `console.error` with `vi.spyOn(console, 'error').mockImplementation(() => undefined)`: 500, body
   `{ error: 'Internal server error' }`).

In `stripeCheckoutHandler.test.ts` add the real helper to the bindings now too:
`import { authenticateCaller } from '@/../supabase/functions/_shared/authenticateCaller.ts';` and
`authenticateCaller,` inside the `loadEdgeHandler('stripe-checkout', { ... })` object (after `describeStripeError`). Nothing else in
that file changes.

Break-check a few against the unchanged handlers, then restore: in `stripe-portal/index.ts` delete the
`isPasswordlessSession` check (portal case 4 fails), in `delete-account/index.ts` delete the `isRecentlyAuthenticated`
check (delete case 4 fails).

**Verify**: `bun run test -- src/test/invariants` → all pass against the unchanged functions, including 12 new handler cases.

### Step 3: Use the helper in the three functions

In each `index.ts` add `import { authenticateCaller } from '../_shared/authenticateCaller.ts';` next to the other
`_shared` imports (alphabetical position is fine either way).

**`stripe-checkout/index.ts` and `stripe-portal/index.ts`**: replace the block from `const authHeader = req.headers.get(...)`
through the `getUser` refusal (checkout `:50-67`, portal `:32-49`) with:

```ts
    const caller = await authenticateCaller({
      request: req,
      jsonResponse,
      createClient,
      supabaseUrl: Deno.env.get('SUPABASE_URL')!,
      anonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
    });
    if (caller instanceof Response) {
      return caller;
    }
    const { authHeader, user, userClient } = caller;
```

and leave the comment and the `if (!isPasswordlessSession(authHeader)) { return jsonResponse({ error: 'reauth_required' }, 403); }`
block that follows exactly as it is. In `stripe-portal` `user` is not used afterwards (the old code destructured it only
to test it), so destructure `{ authHeader, userClient }` there or the typecheck's unused-variable rule fails.
`createClient` stays imported in both files: `stripe-checkout` still builds `adminClient` at `:218`, and the
`createClient` import in `stripe-portal` is still the value you pass in.

**`delete-account/index.ts`**: change the cors import to `import { corsHeadersFor, jsonResponder } from '../_shared/cors.ts';`.
Replace `:33-64` (the header comment and check, the `supabaseUrl`, anon key and service key constants, `userClient`, the `getUser` refusal) with:

```ts
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const caller = await authenticateCaller({
      request: req,
      jsonResponse: jsonResponder(req),
      createClient,
      supabaseUrl,
      anonKey: supabaseAnonKey,
    });
    if (caller instanceof Response) {
      return caller;
    }
    const { authHeader, user } = caller;
```

Leave the `isRecentlyAuthenticated(authHeader, REAUTH_WINDOW_SECONDS)` block with its comment, the `adminClient`, and every
other manual `new Response(...)` in the file as they are. `jsonResponder(req)` produces the same headers
(`corsHeadersFor(req)` plus `Content-Type: application/json`) the removed manual responses had.

Do not add a ternary, an optional chain or a second `getUser` call. Do not move the session check into the helper.

**Verify**:
- `bun run test -- src/test/invariants` → all pass, including `edgeFunctionMethods.test.ts` (the textual
  `refuses password sessions` cases) and the 12 handler cases from Step 2, now running through the helper.
- `bun run typecheck` → exit 0.
- `npm run edge:check` → exit 0 for all six functions, and `git status --short -- supabase/functions` lists only
  `_shared/authenticateCaller.ts` and the three `index.ts` files (no `deno.lock` change).
- `grep -rn "getUser()" supabase/functions` → only `_shared/authenticateCaller.ts`.

### Step 4: Break-check the lock-step

Temporarily delete the `isPasswordlessSession` check from `stripe-checkout/index.ts` and confirm both
`edgeFunctionMethods.test.ts` (`stripe-checkout refuses password sessions`) and `stripeCheckoutHandler.test.ts`
(`asks a password session to sign in again`) fail. Restore it. Repeat for `stripe-portal` and `delete-account`.
This is the proof the helper did not weaken the rule.

**Verify**: `bun run test -- src/test/invariants` → all pass after restoring.

## Part 2: named amount ceilings

### Step 5: Pin the ceilings, then name them

First add tests that pass against the current code (the numbers are still literals), then do the replacement.

In `src/constants/__tests__/validations.test.ts` add (import `incomeSchema` from `@/pages/income/validations`,
`MAX_TRANSACTION_AMOUNT` and `MAX_BUDGET_AMOUNT` from `@/constants/validations` only after Step 5b, so write the
first version with the literals `'1.000.000'` and friends and switch to the constants in 5b):

1. `describe.each` over `[expenseSchema, incomeSchema, recurringExpenseSchema]` (use each schema's existing valid fixture
   plus `amount`): `accepts exactly the ceiling` (`'1.000.000'` succeeds), `rejects one cent over with the 1M message`
   (`'1.000.000,01'` fails and `result.error.issues[0].message` is `'validation.amountMax1M'`).
2. Budget: `accepts exactly 10 million` (`'10.000.000'`), `rejects over it with the 10M message`
   (`'10.000.000,01'`, `issues[0].message` is `'validation.amountMax10M'`).
3. `prints the ceiling the code enforces`: for `[english, greek]` imported as in `csvImport.test.ts:13-14`
   (`import english from '@/locales/en/translation.json'`, `import greek from '@/locales/el/translation.json'`), expect
   `locale.validation.amountMax1M` to contain `MAX_TRANSACTION_AMOUNT.toLocaleString('de-DE')` (`1.000.000`),
   `locale.import.rowErrors.amountTooLarge` to contain it too, and `locale.validation.amountMax10M` to contain
   `MAX_BUDGET_AMOUNT.toLocaleString('de-DE')` (`10.000.000`).

Add one boundary case to each of the other three existing test files:
- `csvImport.test.ts`: a row amount of exactly `1000000` parses with no error and `1000001` keeps its `amount` error
  (the 1000001 half exists at `:300`, add the accepted half beside it).
- `receiptParse.test.ts`: `parseReceiptText('TOTAL 1000000.00').amount` is `1000000` and `'TOTAL 1000000.01'` gives `null`.
- `useCategoryBudgetDrafts.test.ts`: after `act(() => r.current.updateDraft('c1', '10000000'))` and
  `await act(async () => { await r.current.handleSave(); })`, `ops.handleCategoryBudgetUpsert` was called with
  `('c1', 10000000)` and `r.current.error` is `null`; with `'10000001'` it is not called and the error is the
  `invalidAmountFor` key. (If plan 028 renamed the hook's methods, use its names, the behaviour is the same.)

**Verify**: `bun run test -- src/constants src/pages/expenses src/pages/plan src/common/components/csvImport` → all pass against the unchanged code.

### Step 5b: Add the two constants and use them

In `src/constants/validations.ts` add directly under `AMOUNT_PATTERN`:

```ts
export const MAX_TRANSACTION_AMOUNT = 1_000_000;
export const MAX_BUDGET_AMOUNT = 10_000_000;
```

Then replace each occurrence, importing the constant from `'@/constants/validations'` (extend the existing import list
where the file already imports from it: expenses, income, recurring and plan validations do; `receiptParse.ts` and
`csvImport.ts` need a new import line):

- `expenses`, `income`, `recurring` validations: `return amount > 0 && amount <= 1000000;` becomes
  `return 0 < amount && MAX_TRANSACTION_AMOUNT >= amount;`.
- `plan/validations.ts`: `return amount > 0 && amount <= 10000000;` becomes `return 0 < amount && MAX_BUDGET_AMOUNT >= amount;`.
- `receiptParse.ts`: delete `const MAX_AMOUNT = 1000000;` (`:46`), and `:111` becomes
  `if (Number.isNaN(value) || 0 >= value || MAX_TRANSACTION_AMOUNT < value) {`.
- `csvImport.ts`: delete `const MAX_AMOUNT = 1_000_000;` (`:221`), and `:269` becomes `} else if (MAX_TRANSACTION_AMOUNT < amount) {`.
- `useCategoryBudgetDrafts.ts`, in `computeDiff` (find it by the text `amount > 10000000`):
  `if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {` becomes
  `if (false === Number.isFinite(amount) || 0 >= amount || MAX_BUDGET_AMOUNT < amount) {`.

Switch the Step 5 tests to the imported constants where they used literals (the message-text test must use the
constants, that is what ties the number to the copy).

Break-check, then restore: set `MAX_TRANSACTION_AMOUNT` to `999_999` (the boundary cases in schemas, csv and receipt
fail), set `MAX_BUDGET_AMOUNT` to `9_999_999` (budget schema and drafts cases fail), set `MAX_TRANSACTION_AMOUNT` to
`2_000_000` (the locale text test fails, the message still says 1.000.000).

**Verify**: `bun run test -- src/constants src/pages/expenses src/pages/plan src/common/components/csvImport` → all pass;
`grep -rn "1000000\|10000000\|1_000_000\|10_000_000" src --include=*.ts --include=*.tsx` shows the two constants in
`validations.ts`, `MAX_PLAUSIBLE_RATE` in `money.ts`, `MAX_CENTS` in `useAmountPad.ts` (written `100_000_000`), and
test files only.

### Step 6: Full gates

Run in order: `bun run typecheck`, `bun run lint` (0 warnings), `bun run test` (baseline 1,743 plus your new cases),
`npm run edge:check`, `bun run build` (then `git status --short`: no change to `src/design/tokens.generated.css`,
`index.html`, `netlify.toml`), `bunx prettier --write` on every changed file under `src` then `bun run format:check`,
`npm run knip`, `npm run knip:production`, `~/.agents/house-style/bin/house-lint`. Optionally `npm run budget`: the
shared constant import adds no new chunk edge, expect no change.

**Verify**: all exit 0; `git status --short` lists only in-scope paths.

## Owner action (after review and merge, the executor never does this)

The three Edge Functions changed, and Netlify only ships the frontend, so production still runs the old code until you
deploy by hand:

```
supabase functions deploy delete-account stripe-checkout stripe-portal
```

After deploying, check the three sign-in dependent flows once: opening the billing portal, starting a checkout, and the
delete-account re-verify step (Settings, Data) up to the code prompt. `_shared/authenticateCaller.ts` is bundled into each
function at deploy time, there is nothing to deploy for it separately. Behaviour does not change, so there is no urgency,
the old deployed versions keep working until you redeploy.

## Test plan

- New: `authenticateCaller.test.ts` (6), `stripePortalHandler.test.ts` (6), `deleteAccountHandler.test.ts` (6), schema
  boundary and message cases in `validations.test.ts` (about 10), one accepted-boundary case each in the csv,
  receipt and drafts tests. Existing: `edgeFunctionMethods.test.ts` (untouched, the lock-step proof),
  `stripeCheckoutHandler.test.ts` (one binding added), `sessionAssurance.test.ts` (untouched).
- Every new case is break-checked (Steps 1, 2, 4, 5b). The handler tests were written green against the old code, so
  they prove the refactor kept behaviour.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, `bun run lint` 0 warnings
- [ ] `bun run test` passes, new cases exist and were break-checked, `edgeFunctionMethods.test.ts` and
      `sessionAssurance.test.ts` pass unmodified
- [ ] `npm run edge:check` exits 0 and `git status --short -- supabase/functions` shows no `deno.lock` change
- [ ] `grep -rn "getUser()" supabase/functions` prints only `_shared/authenticateCaller.ts`
- [ ] `isPasswordlessSession` or `isRecentlyAuthenticated` is still called in each of the three functions
- [ ] The grep in Step 5b shows no stray ceiling literal outside the named exceptions
- [ ] `bun run build` clean, `npm run knip` and `npm run knip:production` report nothing
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA), no function deployed
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts.
- A Step 2 handler test fails against the unchanged function: the test or the plan's reading of the behaviour is wrong.
- `npm run edge:check` fails on the helper (type or resolution error), or wants a `deno.lock` change. Do not run
  `edge:lock`.
- `edgeFunctionMethods.test.ts` fails after Step 3: the session check no longer matches
  `if (!isPasswordlessSession(authHeader` or `if (!isRecentlyAuthenticated(authHeader`, restore it, do not edit the test.
- The fix seems to need `sessionAssurance.ts`, a locale file, `deno.json` or `deno.lock`.
- A message key names a number that no longer matches its ceiling in a way the test cannot express.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it. This includes the `instanceof Response`
  guard if house-lint objects to the early return, report the rule and the line instead of restructuring the handler.

## Maintenance notes

- A new Edge Function that acts on the signed-in user calls `authenticateCaller` and then states its own session policy
  on the next lines (`isPasswordlessSession`, or `isRecentlyAuthenticated` for irreversible actions). Do not fold the
  policy into the helper: the explicit line is what `edgeFunctionMethods.test.ts` and CLAUDE.md's lock-step rule read.
- `useAmountPad.ts` keeps `MAX_CENTS = 100_000_000`, the 1,000,000 ceiling in cents, because the house rules want a flat
  literal with a derivation comment, not a computed constant. If `MAX_TRANSACTION_AMOUNT` ever changes, change it and
  its test (`useAmountPad.test.ts:58,83`) together. A one-line comment on `MAX_CENTS` naming the link is a fair follow-up.
- The ceilings are client-side. Nothing in the database stops a 5,000,000 expense, a CHECK would be a migration and a
  product decision, not part of this plan.
- `import.rowErrors.amountTooLarge` says "less than 1.000.000" while the code accepts exactly 1.000.000. Wording only,
  left alone, the new test pins the number, not the preposition.
- A reviewer should look hardest at the three `index.ts` diffs (the session check is still there and still reads
  `authHeader`) and at `authenticateCaller.ts`'s refusal bodies, which must be byte-identical to the old ones
  (`Missing authorization header`, `Unauthorized`, both 401).
