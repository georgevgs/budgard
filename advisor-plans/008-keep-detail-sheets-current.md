# Plan 008. Keep account and debt detail sheets current

**Planned against** `fd2592e` on 2026-11-24. P1, medium effort, medium risk. Independent.

## Why

The account and debt routes store the entire object that opened the detail sheet. The ledger can replace that object after a contribution or payment while the sheet still reads the older balance and update timestamp. The two history hooks also own almost identical request lifecycles, including cancellation flags that suppress late results while leaving network reads running. [Account selection](../src/pages/networth/NetWorthView.tsx#L41), [debt selection](../src/pages/debts/DebtsView.tsx#L32), [balance save](../src/common/hooks/dataOps/useAccountOps.ts#L90), [account history](../src/pages/networth/hooks/useAccountBalances.ts#L17), [debt history](../src/pages/debts/hooks/useDebtPayments.ts#L17).

## Scope and rules

Touch `NetWorthView.tsx`, `DebtsView.tsx`, `AccountDetailSheet.tsx`, `DebtDetailSheet.tsx`, their two local history hooks, and `src/pages/networth/utils/accountDetailSheetHelpers.tsx`. A shared `src/common/hooks/useRecordHistory.ts` can own the request lifecycle after both implementations demonstrate the same lifecycle. Include targeted unit/component tests and a browser case only if fixtures can exercise the real save path. Use the existing data provider as the authority for the live record. Keep the selected domain object as the user's selection, derive its current version by identity during render, and hand children the current object and event callbacks. Use a discriminated status, explicit checks, path aliases, and separate default-export components for changed render branches. The existing history APIs already accept a signal. Preserve dialog behavior, chart semantics, Pro gating, and operation-hook writes. [Account API](../src/pages/networth/networthApi.ts#L101), [debt API](../src/pages/debts/debtsApi.ts#L93).

Run `git diff --stat fd2592e -- src/pages/networth src/pages/debts src/common/hooks/useRecordHistory.ts` first, then search callers of both hooks. If another consumer has appeared, validate the scope before choosing the shared hook API.

## Steps

1. Characterize the stale-selection regression. Open an investment account's detail sheet, save a contribution, update the provider with the committed account, and confirm the open sheet consumes the new balance and timestamp. Exercise the equivalent debt payment. Model view-level providers after `src/pages/networth/__tests__/NetWorthView.test.tsx` and debt actions after `src/pages/debts/hooks/__tests__/useDebtDetailActions.test.ts`. Show each regression fails against the current wiring.
2. Derive the current account or debt from the corresponding route data before rendering the sheet. Close or withhold detail when the selected item is archived or removed from the active collection. Keep the active nested editor mounted across a valid update to the same item. Rerun the regression and confirm a second contribution uses the updated balance and both lists request new history after a committed update.
3. Move the duplicate history request control into one typed hook. Scope results to the active identity and version, abort on change, cleanup or retry, and publish only current results in `idle/loading/ready/error` states. Keep explicit retry and the local removal callback. Keep the account and debt rows typed at their own call sites. A loading or failed read must not feed another account's snapshots into the chart. Test delayed account A followed by B, abort on close, failed read followed by retry, and local removal while the returned record remains current. Run the new targeted tests and the feature suites with `bun run test -- src/pages/networth src/pages/debts`.
4. Run `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `bun run format:check`, `~/.agents/house-style/bin/house-lint`, and `git diff --check`. Expect all to pass.

## Acceptance

A saved contribution or payment updates the open sheet from the ledger. History requests abort or ignore obsolete responses and show a real retry on failure. Account and debt use the same request lifecycle while retaining their own domain rows and actions. Stop if saved responses do not advance the active domain record, or the two loaders require distinct behavior after characterization. Leave the work uncommitted and update the plan index.
