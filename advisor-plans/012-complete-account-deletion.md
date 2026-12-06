# Plan 012: Deleting an account closes its open checkout and removes every receipt

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat a7c0d91 -- supabase/functions/_shared/accountDeletion.ts supabase/functions/_shared/storageCleanup.ts supabase/functions/_shared/stripeBilling.ts supabase/functions/delete-account src/test/invariants/accountDeletion.test.ts src/test/invariants/storageCleanup.test.ts src/test/invariants/stripeBilling.test.ts`
> A mismatch with the excerpts below is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `a7c0d91`, 2026-12-06

## Why this matters

Account deletion only talks to Stripe when a `subscriptions` row exists. Two real paths leave a person billed after
their account is gone: (1) a Checkout Session left open in another tab is paid after deletion; (2) the person pays,
then deletes before the webhook has written the row. In both cases Stripe creates a subscription whose
`metadata.user_id` names a deleted user, nobody can open the billing portal any more, and €1.99/month keeps being
charged. The open session id is in `public.open_checkout_sessions`, which cascades away with the user, so it must be
read and acted on **before** the auth user is deleted.

Receipts (financial PII) can also survive deletion: cleanup lists only the top level of the lower-case `<uid>` folder,
while Storage policies still read and delete legacy upper-case folders, and an object at `<uid>/<sub>/<file>` is
accepted on upload. A Storage `list` returns sub-folders as entries with `id: null`, and removing that path deletes
nothing.

A companion change (plan 015) makes the webhook cancel a live subscription that names a deleted user. This plan covers
the deletion side only.

## Current state

- `supabase/functions/_shared/accountDeletion.ts` (70 lines) orchestrates deletion through injected steps:

```ts
type AccountDeletionSteps = {
  deleteReceipts: () => Promise<void>;
  loadSubscription: () => Promise<SubscriptionForDeletion | null>;
  listLiveSubscriptions: (
    subscription: SubscriptionForDeletion,
  ) => Promise<string[] | null>;
  cancelSubscription: (subscriptionId: string) => Promise<void>;
  deleteAuthUser: () => Promise<void>;
};

export const runAccountDeletion = async ({ ... }: AccountDeletionSteps): Promise<void> => {
  await deleteReceipts();

  const subscription = await loadSubscription();
  if (subscription) {
    const subscriptionIds = await collectCancellations(subscription, listLiveSubscriptions);
    for (const subscriptionId of subscriptionIds) {
      await cancelSubscription(subscriptionId);
    }
  }

  await deleteAuthUser();
};
```

  `collectCancellations` (line 49) returns the row's own id when not terminal plus every live id Stripe lists for the
  customer, de-duplicated with a `Set`.
- `supabase/functions/delete-account/index.ts:80-144` builds those steps with a service-role `adminClient`. The
  receipts step is `emptyStorageFolder(adminClient.storage.from('receipts'), user.id)`. Stripe steps read
  `const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');` and throw `new Error('Stripe billing is not configured')`
  when it is missing. Any throw leaves the account intact and the request retryable (the handler's catch returns an
  error response).
- `supabase/functions/_shared/stripeBilling.ts`: no imports. `STRIPE_API_BASE = 'https://api.stripe.com/v1'`,
  `STRIPE_API_VERSION`, a private `stripeHeaders(secretKey)` helper, `cancelStripeSubscription({ subscriptionId,
  secretKey, fetcher = fetch })` (idempotent: on a failed DELETE it GETs and accepts an already-canceled
  subscription), `listLiveStripeSubscriptions`, `shouldCancelStripeSubscription(status)`. Each takes an optional
  `fetcher` so tests inject a fake.
- `supabase/migrations/20261121110000_track_open_checkout_session.sql`: `public.open_checkout_sessions (user_id UUID
  PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE, stripe_session_id TEXT NOT NULL, created_at)`. Service role
  has SELECT, INSERT, UPDATE. The row is the user's **last** session; it is not removed when the session completes.
- `supabase/functions/_shared/storageCleanup.ts` (43 lines):

```ts
type StorageEntry = {
  name: string;
};
...
// Storage list results compact after every removal. Always read page zero:
// advancing an offset after deleting page one skips what used to be page two.
export const emptyStorageFolder = async (bucket, folder): Promise<void> => {
  while (true) {
    const { data: files, error: listError } = await bucket.list(folder, { limit: STORAGE_PAGE_SIZE, offset: 0 });
    if (listError) { throw listError; }
    if (!files || files.length === 0) { return; }

    const paths = files.map((file) => `${folder}/${file.name}`);
    const { error: removeError } = await bucket.remove(paths);
    if (removeError) { throw removeError; }

    if (files.length < STORAGE_PAGE_SIZE) { return; }
  }
};
```

- Stripe Checkout Session API: `GET /v1/checkout/sessions/{id}` returns `{ id, status: 'open' | 'complete' |
  'expired', subscription: string | null }`; `POST /v1/checkout/sessions/{id}/expire` closes an open session; a
  missing session answers 404.
- Tests (Vitest, imported straight from the Deno files): `src/test/invariants/accountDeletion.test.ts`,
  `storageCleanup.test.ts` (fake bucket built by `makeBucket`), `stripeBilling.test.ts` (fake `fetcher`). Follow their
  style.

## House rules for this change

- New lines only: no ternaries, no `?.`, no `let`, Yoda comparisons on non-booleans (`null === value`,
  `'open' === body.status`), explicit null checks (no truthy checks on strings or nullables).
- A function returning `T | null` ends in `OrNull`.
- Positive checks; the only early return is a top-of-function null guard. Blank line before `return` after other
  statements.
- Narrow `await response.json()` with a type guard, do not annotate it.
- Old lines you do not touch keep their style. Full rules: `~/.agents/AGENTS.md`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Narrow tests | `bunx vitest run src/test/invariants/accountDeletion.test.ts src/test/invariants/storageCleanup.test.ts src/test/invariants/stripeBilling.test.ts` | all pass |
| Edge dependency check | `npm run edge:check` | exit 0 (no new imports, so no relock) |
| Typecheck / lint / tests | `npm run typecheck && npm run lint && npm run test` | exit 0 |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Scope

**In scope**:
- `supabase/functions/_shared/stripeBilling.ts`
- `supabase/functions/_shared/accountDeletion.ts`
- `supabase/functions/_shared/storageCleanup.ts`
- `supabase/functions/delete-account/index.ts`
- `src/test/invariants/accountDeletion.test.ts`, `storageCleanup.test.ts`, `stripeBilling.test.ts`

**Out of scope**:
- `supabase/functions/stripe-webhook/**`, `stripe-checkout/**` (plan 015 edits them).
- Any migration, including the receipts insert policy (cleanup is made complete instead).
- `deno.json` / `deno.lock` files: no new imports are needed.

## Steps

### Step 1: A Stripe helper that closes the user's last checkout session

In `stripeBilling.ts` add and export:

```ts
type CloseCheckoutSessionArgs = {
  sessionId: string;
  secretKey: string;
  fetcher?: StripeFetch;
};

// An open session is expired so it can no longer be paid. A completed one
// returns its subscription, the caller cancels it with the rest.
export const closeCheckoutSessionOrNull = async ({ sessionId, secretKey, fetcher = fetch }: CloseCheckoutSessionArgs): Promise<string | null> => { ... };
```

Behaviour:
- `sessionId` not starting with `cs_` → throw `new Error('Invalid Stripe checkout session id')`.
- GET `${STRIPE_API_BASE}/checkout/sessions/${sessionId}` with `stripeHeaders(secretKey)`.
  - 404 → `null` (Stripe no longer has it).
  - other non-ok → throw `new Error(\`Stripe checkout lookup failed with status ${status}\`)` (keeps the account,
    retryable).
- Narrow the body with a type guard (`isCheckoutSession(value: unknown): value is { status: string; subscription:
  unknown }`), throw if it does not match.
- `'open' === status` → POST `${STRIPE_API_BASE}/checkout/sessions/${sessionId}/expire`; non-ok → throw; ok → `null`.
- `'complete' === status` and `'string' === typeof subscription` → return the subscription id.
- anything else → `null`.

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Run it before the subscription cancellation

In `accountDeletion.ts`:
- add a step `closeCheckoutSessionOrNull: () => Promise<string | null>` to `AccountDeletionSteps`.
- new order: `deleteReceipts()`, then `closeCheckoutSessionOrNull()`, then `loadSubscription()`, then cancel every id
  in one de-duplicated set made of the checkout subscription id (when not null) plus `collectCancellations(...)` (when
  a row exists), then `deleteAuthUser()`. `cancelStripeSubscription` already tolerates an id that is already
  canceled.
- Update the order comment to mention the checkout step in one short line.

In `delete-account/index.ts` implement the step with the existing `adminClient` and `stripeSecretKey`:
- `adminClient.from('open_checkout_sessions').select('stripe_session_id').eq('user_id', user.id).maybeSingle()`;
  an error → throw `new Error('Checkout session lookup failed')`; no row → `null`.
- a row and no `stripeSecretKey` → throw `new Error('Stripe billing is not configured')`.
- otherwise `closeCheckoutSessionOrNull({ sessionId: row.stripe_session_id, secretKey: stripeSecretKey })` (import it).

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Empty nested and upper-case receipt folders

In `storageCleanup.ts`:
- `StorageEntry` becomes `{ name: string; id: string | null }`. Storage returns folders as entries with `id: null`.
- `emptyStorageFolder` keeps the page-zero loop, and for each page: recurse into every folder entry
  (`${folder}/${entry.name}`), remove the file entries (`null !== entry.id`) by full path, and return when the page
  was shorter than `STORAGE_PAGE_SIZE`. To guarantee termination, have the recursive helper return how many objects
  it removed and return from the loop when a full page removed nothing. Keep the existing comment about page zero.
- Keep the exported signature `emptyStorageFolder(bucket, folder): Promise<void>` (wrap an inner counting helper if
  needed).

In `delete-account/index.ts` `deleteReceipts` empties both `user.id` and `user.id.toUpperCase()` (the policies still
accept legacy upper-case folders, see `supabase/migrations/20261121100000_canonical_receipt_folders.sql:10-12`).

**Verify**: `bunx vitest run src/test/invariants/storageCleanup.test.ts` → the existing tests fail only because
their fake entries lack `id`; give file entries an `id` (for example the name) in `makeBucket` and they pass.

### Step 4: Tests

- `stripeBilling.test.ts`: `closeCheckoutSessionOrNull` expires an open session (asserts the POST to `/expire`),
  returns the subscription id for a complete one, returns null on 404 and for an expired one, throws on a 500 lookup,
  throws on a failed expire, rejects a non-`cs_` id without calling the fetcher.
- `accountDeletion.test.ts`: update every existing call with the new step; add (a) the order is receipts, checkout,
  load subscription, cancel, delete user; (b) no subscription row but a completed checkout still cancels that
  subscription; (c) the checkout id and a row id that are equal cancel once; (d) a throwing checkout step keeps the
  auth user (deleteAuthUser not called).
- `storageCleanup.test.ts`: a folder with a sub-folder `a/` holding files removes them with full paths
  (`user-1/a/receipt-0`); a page of only empty folder entries terminates.

Break each new behaviour once (for example skip the recursion) and watch the matching test fail, then restore.

**Verify**: narrow tests → all pass.

## Done criteria

- [ ] `npm run typecheck`, `npm run lint`, `npm run test`, `npm run edge:check` exit 0
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run
- [ ] `git status --short` shows only in-scope paths, nothing committed

## STOP conditions

- The excerpts above do not match the live files.
- The fix needs a new import in a function's `deno.json` (that needs `npm run edge:lock`, out of scope here).
- You would need to touch `stripe-webhook` or `stripe-checkout`.
- A verification fails twice after a reasonable fix.

## Maintenance notes

- Deploying is manual: `supabase functions deploy delete-account` after review. Netlify does not ship Edge Functions.
- The receipts insert policy still accepts nested paths; cleanup now handles them. Restricting the policy is optional
  hardening, left out to avoid a Storage policy migration that cannot be tested without Docker.
- Reviewer: check the step order in `runAccountDeletion`, every Stripe failure must throw before `deleteAuthUser`.
