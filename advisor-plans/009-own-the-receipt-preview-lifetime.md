# Plan 009. Give each receipt preview one URL lifetime

**Planned against** `fd2592e` on 2026-11-24. P1, small effort, low risk. Independent.

## Why

The receipt service creates an object URL before the viewer knows whether the request is still useful. If a download finishes after close, the hook discards the URL without revoking it. The viewer also stores a decode-failure boolean that survives reopening or replacing the receipt. Move resource ownership into the active view request and use one state for what the viewer can display. [Service allocation](../src/common/api/receiptService.ts#L58), [hook cleanup](../src/pages/activity/hooks/useReceiptUrl.ts#L30), [viewer failure state](../src/pages/activity/components/ReceiptViewer.tsx#L25), [viewer mount](../src/pages/activity/components/ExpensesCardActions.tsx#L279).

## Scope and rules

Touch `src/common/api/receiptService.ts`, `src/pages/activity/hooks/useReceiptUrl.ts`, the Activity receipt viewer and its only production importer `ExpensesCardActions.tsx`, plus `receiptService.test.ts` and `ReceiptViewer.test.tsx`. Use a single request status, explicit optional checks, path aliases, and default exports in PascalCase folders for rewritten components. Keep the authenticated storage download, existing receipt paths, upload/cache policies and dialog dismissal behavior. Preserve all translation keys and accessible labels when moving the JSX.

Run `git diff --stat fd2592e -- src/common/api/receiptService.ts src/pages/activity` first. Confirm callers with `rg -n 'getReceiptUrl|useReceiptUrl|ReceiptViewer' src`.

## Steps

1. Extend `ReceiptViewer.test.tsx` with deferred completion after close, receipt A replaced by receipt B while the first read is pending, and a decode error followed by reopening the same receipt. With the original service mock, assert that a late URL is released even if the dialog closed. After moving allocation into the hook, assert that closing before the download settles skips allocation altogether. Check the close and reopen regressions against the original behavior. Keep the existing successful view, failed download, failed decode, and revoke-on-close assertions.
2. Have the service return the authenticated Blob through `downloadReceipt`. Update its direct test and viewer mock. Keep the same storage bucket/path and error propagation. Verify with `bun run test -- src/common/api/__tests__/receiptService.test.ts`.
3. Give each enabled preview request its own lifetime. Allocate its object URL only after an active download resolves and revoke the exact URL once when the request closes, changes or unmounts. A request identity check still matters when the underlying read completes late. Return a discriminated preview state for the current receipt and a retry callback. Scope image decode errors to that request so retry, reopening, and source changes clear them. Render the existing skeleton, image and localized error as explicit branches. Use the current close path and the shared translated retry label. Run `bun run test -- src/pages/activity/components/__tests__/ReceiptViewer.test.tsx src/common/api/__tests__/receiptService.test.ts`.
4. Run `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `bun run format:check`, `~/.agents/house-style/bin/house-lint`, and `git diff --check`. Expect all to pass.

## Acceptance

The viewer opens and retries the current receipt. A closed or superseded request leaves no allocated URL, and each displayed URL is revoked once. Dialog controls and the localized image label work as before. Stop if another production caller needs the old service contract or testing requires changing storage access rules. Leave source work uncommitted and update the plan index.
