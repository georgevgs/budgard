# Plan 006. Align style guidance and CI checks

**Planned against** `fd2592e` on 2026-11-24. P1, small effort, low risk. Independent.

## Why

Budgard already requires `format:check`, but the CI verification job moves from ESLint directly to tests. Two ESLint messages also direct contributors toward early returns and JSX render helpers, which the house rules prohibit. Fix both sources of guidance before starting the larger cleanup. [CI verification](../.github/workflows/ci.yml#L37), [existing formatting script](../package.json#L14), [ESLint messages](../eslint.config.js#L76), [repository verification rules](../AGENTS.md).

## Scope and rules

Edit `.github/workflows/ci.yml` and `eslint.config.js`. Use the existing Bun command, ESLint selectors, and Prettier exclusions. Keep the global rules in `~/.agents/AGENTS.md` as the source of truth for explicit checks, grouped branches and component rendering. The local house linter and the repository checks cover different rules, so run both. Leave implementation work uncommitted and report it in the plan index.

Run `git diff --stat fd2592e -- .github/workflows/ci.yml eslint.config.js` first. If the check or messages have already changed, compare the current behavior before implementing.

## Steps

1. Update the `ConditionalExpression` message to recommend an explicit `if/else` or a value-returning helper with complete branches. Update the JSX child message to recommend a component that takes an `isVisible` boolean and renders content or returns null. Bring its nearby example in line with explicit boolean and empty checks. The selectors must match exactly the same syntax after this edit. Run `bun run lint` and expect exit 0.
2. Add a `Format` step immediately after the existing lint step in the `verify` job. Run `bun run format:check`, which already checks `src` and excludes the generated token stylesheet and vendored UI. Confirm the workflow diff contains that single added step and the command succeeds on a pristine source tree.
3. Run `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `bun run format:check`, `~/.agents/house-style/bin/house-lint`, and `git diff --check`. Expect each to pass. Review the two changed files and verify the build leaves protected generated files clean.

## Acceptance

CI runs the same existing format check required by the repo. Both diagnostic messages teach the house-approved correction. The existing syntax bans, CI jobs, build inputs, and dependency graph are preserved. Stop if reproducing the local formatting check requires changing its scope or dependencies.
