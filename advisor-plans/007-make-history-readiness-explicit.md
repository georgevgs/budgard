# Plan 007. Give transaction history one readiness status

**Planned against** `fd2592e` on 2026-11-24. P1, medium effort, medium risk. Independent. Land before changing transaction reconciliation.

## Why

When an older-history request fails, the reducer receives both `isHistoryLoaded: true` and `hasHistoryLoadError: true`. The session separately keeps its loaded flag false. Both Trends routes consult the loaded flag alone, so Pro charts can present the recent transaction window as complete. Annual export and Activity reassemble the intended state at their own call sites. [History settlement](../src/common/hooks/data/dataHistory.ts#L54), [Trends readiness](../src/pages/analytics/utils/readiness.ts#L13), [annual export](../src/pages/settings/components/AnnualExportSection.tsx#L43), [Activity](../src/pages/activity/ActivityView.tsx#L75).

## Scope and rules

Edit the history state path in `src/common/contexts/DataContext.types.ts` and `src/common/hooks/data/{dataReducer,dataSession,dataHistory,dataFetch,dataRefresh,useDataSlices,useOnDemandHistory,useDataLifecycle}.ts`. Update its consumers in `src/pages/activity/ActivityView.tsx`, `src/pages/analytics/{AnalyticsView,TrendsDeepDiveView}.tsx`, `src/pages/analytics/utils/readiness.ts` and `src/pages/settings/components/AnnualExportSection.tsx`. Include direct tests, a narrowly scoped Trends component test, and both locale files if adding history retry copy. Use string literal statuses, explicit positive checks, component branches and existing `RetryCard`. Put new components in PascalCase folders with default exports. Read `docs/architecture.md` and update the history section to match the confirmed resume behavior in this packet.

First run `git diff --stat fd2592e -- src/common/hooks/data src/common/contexts/DataContext.types.ts src/pages/activity/ActivityView.tsx src/pages/analytics src/pages/settings/components/AnnualExportSection.tsx`. Check current status fields and consumers if any path has drifted.

## Steps

1. Replace the two public fields and their setters with `historyStatus` and one setter. Use `idle`, `loading`, `ready`, and `error`. Pass that status through the data config slice and reset it with the financial-space session. Keep the snapshot payload compatible with existing installs by excluding request status from serialization, as `toSnapshot` excludes the current flags. Verify the reducer and snapshot cases in `bun run test -- src/common/hooks/data/__tests__/dataReducer.test.ts`.
2. Keep the session's abort controller, shared promise and requested marker as imperative request information. Derive successful completion from the same history status model. Publish `ready` after the older expense and income results are applied and `error` on a retryable read failure. Automatic consumer requests should start from `idle`, so a failure cannot cause an effect-driven retry loop. Recovery on foreground and explicit retry must still work, including a request aborted while hidden. Keep automatic refresh bounded and preserve manual refresh of a previously loaded older tail. Run `bun run test -- src/common/hooks/data/__tests__/useDataLayer.test.ts`. Add coverage for one shared request, error followed by retry, and a canceled or superseded request settling late.
3. Map incomplete Pro history to loading or localized retry on both Trends routes. Apply the existing secondary-data requirement to Deep Dive and preserve the recent-window Free experience. In Activity, keep recent rows visible during a history failure and reserve the true empty view for loaded history with zero transactions. Keep annual downloads gated on complete history. Extend `readiness.test.ts` and `AnnualExportSection.test.tsx` and add a Trends failure-and-retry component test with one recent row and one older row. Use `rg -n 'isHistoryLoaded|hasHistoryLoadError' src` to check for obsolete public fields and mocks.
4. Run `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `bun run format:check` and `~/.agents/house-style/bin/house-lint`. Expect all to pass. Run `bun run test:e2e -- e2e/offline.spec.ts e2e/charts.spec.ts` with the local Chromium setup. Verify English and Greek copy through the existing translation parity test.

## Acceptance

Failed Pro history is visibly retryable and cannot be presented as complete. Activity still shows usable recent data. Annual export still waits for successful history. Foreground and manual refresh keep their distinct fetch ranges. Stop if a proposed change would alter the snapshot schema, owner isolation, or cutoff policy. Leave source changes uncommitted and update the plan index.
