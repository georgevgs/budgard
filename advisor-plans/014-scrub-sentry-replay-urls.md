# Plan 014: Session Replay sends URLs with their path only, like every other Sentry payload

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`. When done, update
> this plan's row in `advisor-plans/README.md`, unless a reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat a7c0d91 -- src/config/sentryHeavy.ts src/config/sentryScrub.ts src/config/__tests__/sentryScrub.test.ts`

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `a7c0d91`, 2026-12-06

## Why this matters

`src/config/sentryScrub.ts` cuts every URL Sentry sends down to its path, because the query and fragment say whose data
it is (PostgREST filters, in-app filters like `/activity?category=<uuid>`). That scrub is wired to `beforeSend`,
`beforeSendTransaction`, `beforeSendSpan` and `beforeBreadcrumb` only. Session Replay (on for every error,
`replaysOnErrorSampleRate: 1.0`) builds its own payloads that never pass through those hooks:

- the replay event's `urls` list, taken from the full `location.href`,
- **custom** recording events (`type: 5`) with `data.payload` performance spans whose `description` is a URL and whose
  `data.previous` is the previous URL (navigation entries).

Supabase JS defaults to the implicit auth flow, so a magic-link landing URL carries tokens in its `#fragment`. A replay
captured around an error on that page can ship them to Sentry.

## Current state

- `src/config/sentryHeavy.ts` (whole file):

```ts
import { addIntegration, replayIntegration } from '@sentry/react';

export const initHeavySentryIntegrations = () => {
  // These are the SDK defaults today. They are spelled out so a future default
  // change cannot start recording balances, amounts or receipt images.
  addIntegration(
    replayIntegration({
      maskAllText: true,
      maskAllInputs: true,
      blockAllMedia: true,
    }),
  );
};
```

  Called from `src/main.tsx:82` after `Sentry.init`.
- `src/config/sentryScrub.ts`: exports `scrubUrl(value)` (cuts at the first `?` or `#`), `scrubEvent`,
  `scrubBreadcrumb`, `scrubSpan`. Private `scrubBag(bag)` maps values of `URL_KEYS = ['url', 'from', 'to', 'http.url',
  'url.full']` through `scrubUrl` and drops `QUERY_KEYS`. Uses `typeof x === 'string'` checks.
- Installed SDK (`node_modules/@sentry/replay/build/npm/esm/index.js`):
  - `replayIntegration({ beforeAddRecordingEvent })` (option typed in `build/npm/types/types/replay.d.ts:177`) is
    called only for **custom** recording events (`type: 5`, see `maybeApplyCallback` ~line 4659 and `isCustomEvent`
    ~line 4586); its parameter type is `ReplayFrameEvent`. rrweb meta events (`type: 4`, `data.href`) never pass through
    it and cannot be scrubbed with this hook. That residue is accepted, see Maintenance notes.
  - `prepareReplayEvent` (~line 5663) calls `client.emit("preprocessEvent", event, hint)` on the replay event (type
    `'replay_event'`, with `urls: string[]`) before sending; `beforeSend` is not called.
- `@sentry/react` exports `getClient()`; a client has `on('preprocessEvent', callback)`, and the callback mutates the
  event in place.
- Tests: `src/config/__tests__/sentryScrub.test.ts` uses low-entropy fixtures (see its comment about secret scanners)
  and `toEqual`. Follow it.

## House rules for this change

- No ternaries, no `?.`, no `let`, no `as any`. Yoda comparisons (`4 === event.type`, `'replay_event' === event.type`).
- Narrow unknown shapes with small type guards rather than casts.
- `undefined !== client` style explicit checks, no truthy checks.
- Comments only for a library quirk, short plain sentences. Full rules: `~/.agents/AGENTS.md`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Narrow tests | `bunx vitest run src/config/__tests__` | all pass |
| Typecheck / lint / tests | `npm run typecheck && npm run lint && npm run test` | exit 0 |
| Bundle budget | `npm run build && npm run budget` | within budgets |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Scope

**In scope**: `src/config/sentryScrub.ts`, `src/config/sentryHeavy.ts`, `src/config/__tests__/sentryScrub.test.ts`,
`src/config/__tests__/sentryHeavy.test.ts` (create).

**Out of scope**: `sentryClient.ts` options, replay sample rates, masking options, `netlify.toml`.

## Steps

### Step 1: Scrub recording events

In `sentryScrub.ts`:
- add `'previous'` to `URL_KEYS`.
- export `scrubRecordingEvent<T extends { type: number; data?: unknown }>(event: T): T` (if the SDK's
  `ReplayFrameEvent` type does not fit this generic, type the parameter with the SDK type instead, no casts):
  - `5 === event.type` and `data` is an object whose `payload` is an object → return a copy where `payload.description`
    (when a string) goes through `scrubUrl` and `payload.data` (when an object) goes through `scrubBag`.
  - anything else → return the event unchanged.
- export `scrubReplayUrls(event: { type?: string; urls?: unknown }): void` that, when `'replay_event' === event.type`
  and `Array.isArray(event.urls)`, replaces `event.urls` with the scrubbed strings (non-strings dropped). It mutates in
  place because `preprocessEvent` listeners must.

Add one short comment above the two exports: replay builds these payloads itself, `beforeSend` never sees them.

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Wire them in

In `sentryHeavy.ts` pass `beforeAddRecordingEvent: scrubRecordingEvent` to `replayIntegration`, and after
`addIntegration(...)` register the replay event hook:

```ts
  const client = getClient();
  if (undefined !== client) {
    client.on('preprocessEvent', (event) => scrubReplayUrls(event));
  }
```

If the `preprocessEvent` callback's event type does not accept the call without a cast, adapt `scrubReplayUrls`'s
parameter type to the SDK's `Event` type from `@sentry/react` instead of casting.

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Tests

- `sentryScrub.test.ts`: a custom event with `payload.description` `/activity?category=fixture` and
  `payload.data.previous` `/join?token=fixture` keeps paths only; a full-snapshot event (`type: 2`) is returned
  unchanged (same reference); `scrubReplayUrls` scrubs `urls` on a `replay_event` and leaves another event type alone.
  Assert `JSON.stringify(result)` does not contain `token` / `fixture` where relevant.
- `sentryHeavy.test.ts`: mock `@sentry/react` (`addIntegration`, `replayIntegration`, `getClient` returning
  `{ on: vi.fn() }`) and assert `replayIntegration` receives `beforeAddRecordingEvent: scrubRecordingEvent` and
  `client.on` is called with `'preprocessEvent'`.

Break `scrubRecordingEvent` (return the event unchanged) and watch the tests fail, then restore.

**Verify**: `bunx vitest run src/config/__tests__` → all pass.

## Done criteria

- [ ] typecheck, lint, test exit 0; `npm run build && npm run budget` within budgets (Sentry heavy chunk grows by bytes)
- [ ] `~/.agents/house-style/bin/house-lint` clean; `style-check` run
- [ ] `git status --short` shows only in-scope paths, nothing committed

## STOP conditions

- The installed `@sentry/replay` has no `beforeAddRecordingEvent` option or does not emit `preprocessEvent` for replay
  events (re-read the lines cited above).
- A type error can only be solved with `as any` or `@ts-ignore`.
- The bundle budget fails.

## Maintenance notes

- rrweb meta events (`type: 4`) keep the full `data.href`, the SDK offers no hook for them short of wrapping the
  transport. Magic-link tokens are not exposed this way in practice: replay is added in background work after Sentry
  loads (`src/main.tsx:79-84`), by which time supabase-js has already consumed and removed the URL fragment. In-app
  query strings in a meta event remain the residue. PKCE (below) closes it fully.

- Upgrading `@sentry/react` can rename recording event shapes; the new tests pin the current ones.
- Switching Supabase auth to the PKCE flow (`flowType: 'pkce'`) would remove tokens from URLs altogether; that is a
  larger auth change, deliberately not part of this plan.
