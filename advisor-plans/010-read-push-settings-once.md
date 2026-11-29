# Plan 010. Reuse the push batch's notification settings

**Planned against** `fd2592e` on 2026-11-24. P2, small effort, medium risk. Independent.

## Why

The hourly push worker reads notification preferences and explicitly configured daily reminder hours up front. Later in the same batch it queries those hours again. The second paginated read adds a serial network dependency and can select recipients from a different settings snapshot. [Settings read](../supabase/functions/send-push-notifications/index.ts#L220), [daily reminder read](../supabase/functions/send-push-notifications/index.ts#L526).

## Scope and rules

Edit `supabase/functions/send-push-notifications/index.ts` and `src/test/invariants/pushBatch.test.ts`. Use one typed settings shape, explicit null checks, and named callbacks with complete branches. Keep the existing arguments, time source, pagination helper, payloads, event priorities and delivery limits. A missing or null reminder hour uses the 08:00 UTC fallback for bills, debts and budget events. The daily reminder requires an explicit matching hour. Existing Edge dependencies and import maps are sufficient. Follow the repository's paired endpoint and device-cap rules.

Run `git diff --stat fd2592e -- supabase/functions/send-push-notifications src/test/invariants/pushBatch.test.ts` first. Check whether the two reads and fallback still match the cited behavior.

## Steps

1. Extend the batch test double to model paged settings and capture emitted event tags. Pin these cases using a fixed UTC hour: explicit matching hour and no other event yields a daily reminder, a different or missing hour yields none, null still allows the standard 08:00 batch if an event is due, and a bill/debt/budget event suppresses the daily nudge. Keep the existing opt-out settings read failure case. Run `bun run test -- src/test/invariants/pushBatch.test.ts`.
2. Build the in-memory settings once from the first read and use it for both kinds of scheduling. Iterate explicit hours in the existing user order, excluding users already represented in this batch. Fail the batch when the settings read fails, as it does today. Remove the second read and the type used only by that read. Add an assertion that the worker traverses a single settings query path and still delivers across multiple mocked pages.
3. Run `bun run test -- src/test/invariants/pushBatch.test.ts src/test/invariants/pushDelivery.test.ts` and `bun run edge:check`. Then run `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `bun run format:check`, `~/.agents/house-style/bin/house-lint`, and `git diff --check`. Expect all to pass and check that the lockfiles are clean.

## Acceptance

Each batch uses one settings snapshot and preserves recipient selection, opt-outs, failure behavior and precedence. The static endpoint and device-cap invariants still pass. Stop if product intent requires a snapshot change within a batch, or local verification would require a dependency, schema or deployment change. Leave work uncommitted and update the plan index.
