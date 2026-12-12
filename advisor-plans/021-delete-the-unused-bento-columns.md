# Plan 021: Delete the unused two-column bento grid

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/index.css src/common/components/bento src/common/components/common/TransactionsSkeletonBody.tsx src/pages/today src/pages/analytics/components/tiles/WhereItWentTile.tsx src/pages/landing/components/TodayPreview docs/ui-rules.md`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

The owner decided that half-width bento tiles are not coming back. Today every one of the six `BentoTile` call sites
passes `isWide`, so the two-column grid, the `.bento-wide` span class and the container query that collapses it to
one column all do nothing in the live app. They still cost a reader time (the CSS says "two columns", the docs say
"half tiles below"), and one place still draws the old layout: the boot skeleton shows half-width tiles, so the page
visibly jumps when the real full-width Today replaces it. After this plan the grid is one column, the skeleton matches
what it becomes, and the docs say what is true.

## Current state

Verified at `9e2e4aa`:

- `src/common/components/bento/BentoTile.tsx`: the `isWide` prop (line 12 type, line 28 default `false`), the
  `getSpanClassName(isWide)` call (line 41) and the helper (lines 98-104), which returns `'bento-wide'`.
- All six `BentoTile` call sites pass `isWide`, no site omits it:
  - `src/pages/landing/components/TodayPreview/TodayPreview.tsx:36`
  - `src/pages/today/components/tiles/SafeToSpendTile.tsx:36`
  - `src/pages/today/components/tiles/RecentActivityTile.tsx:31`
  - `src/pages/today/components/tiles/InsightTile.tsx:18`
  - `src/pages/today/components/tiles/UpcomingTile.tsx:34`
  - `src/pages/analytics/components/tiles/WhereItWentTile.tsx:55`
- `src/pages/today/components/TodayActions/TodayActions.tsx:19` uses the class directly, outside `BentoTile`:
  `className="bento-wide grid grid-cols-3 gap-2 pt-3 pb-5 [&+*]:mt-0"`.
- `src/index.css:732-753`, the column machinery:

```css
  .bento {
    container-type: inline-size;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
    align-content: start;
  }

  /* A module that needs the full width — the slab, a bill list, a legend. */
  .bento-wide {
    grid-column: 1 / -1;
  }

  /* One column once two 9rem tiles and the gap no longer fit. ... */
  @container (width < 18.625rem) {
    .bento > * {
      grid-column: 1 / -1;
    }
  }
```

  The comment block above `.bento` (lines 713-731) says "Two columns of modules the user can reorder and hide, sized
  by importance: one full-span slab, then half tiles" and "at six or seven modules across two widths". Both are stale
  (Today has no user arrangement, there is no second width). `container-type: inline-size` exists only so the
  `@container` query has something to measure. No `cqi`/`cqw` unit inside the grid resolves against `.bento`:
  `.type-slab`'s `22cqi` (`src/index.css:495`) sits inside `.tile-slab`, which is its own container (`src/index.css:780`).
- `src/common/components/common/TransactionsSkeletonBody.tsx:26-33`, the skeleton that still draws the old layout.
  It is reused by Today, Activity, Plan and transaction detail through `TransactionsLoading`:

```tsx
      <div className="bento mt-4">
        <Skeleton className="bento-wide h-38 rounded-[1.625rem]" />
        <Skeleton className="h-44 rounded-[1.375rem]" />
        <Skeleton className="h-44 rounded-[1.375rem]" />
        <Skeleton className="bento-wide h-30 rounded-[1.375rem]" />
        <Skeleton className="h-26 rounded-[1.375rem]" />
        <Skeleton className="h-26 rounded-[1.375rem]" />
      </div>
```

  The comment above the component (lines 8-12) says "the two-up modules under it".
- `src/common/components/bento/BentoGrid.tsx:9-10` comment says "The two-column module grid".
- The real Today is a stack: the slab (`SafeToSpendTile`), the action row (`TodayActions`), upcoming bills
  (`UpcomingTile`, bare tone), one insight row (`InsightTile`, small), recent activity (`RecentActivityTile`).
- Tests: `src/common/components/bento/__tests__/BentoTile.test.tsx` has two cases (link tap, button tap) and does not
  mention `isWide`. A repo-wide grep finds no other test, spec or doc that references `isWide` or `bento-wide`.
- Docs that say "two columns ... half tiles": `docs/ui-rules.md:154-155`. `CLAUDE.md:183` and `AGENTS.md:187` say
  the same, but see the last step, they hold owner edits.
- `src/test/invariants/planI18nLayout.test.ts:14` has a test title mentioning "a half tile". `PlanOverviewCard` is not a
  bento tile, so leave it alone.
- Precedent for repo-wide guard tests: `src/test/invariants/typeScale.test.ts` (walks `src` for `.tsx` files).

## House rules for this change

- Every CSS `grid` names its column track: the new `.bento` keeps `grid-template-columns: minmax(0, 1fr)` so a long
  word cannot push the page sideways (CLAUDE.md "Large text").
- No `h-*` or `w-*` on a box that holds text. The skeleton blocks hold no text, so fixed heights are fine there. Do not
  add one anywhere else.
- No ternaries, no `?.`, no `let`, no `&&` in JSX, no abbreviations. Blank line before `return` when other statements
  precede it. Only the props used now: after this change nothing may mention a "wide" prop.
- Comments only for a library quirk or a non-obvious constraint, short plain sentences, comma splices, no dashes. Delete
  the stale comments listed in the steps instead of rewording them into history ("used to be two columns" is a history
  comment, do not write one).
- Do not run prettier on any `.md` file. Format only the `.ts`/`.tsx` files you changed.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/common/components/bento src/test/invariants/bentoColumns.test.ts` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743/1,743, plus 2 new) |
| Format | `bunx prettier --write <changed .ts/.tsx files>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings on new lines |
| Contact sheet, Today and Trends | `bun run test:e2e -- e2e/screens.spec.ts -g "screenshot (today\|trends)"` | passes, writes `test-results/screens/today.png`, `today-dark.png`, `trends.png` |
| Large text sheet | `bun run test:e2e -- e2e/screens-large-text.spec.ts` | all pass, writes `.playwright/screens-large-text/` |

Both Playwright runs build the app in `--mode e2e` and start their own preview server on port 4173. Run the large-text
one in the background, it is slow. `test-results/` is emptied by every Playwright run, so copy pictures you want to keep
before the next run.

## Suggested executor toolkit

`style-check` before reporting done. The `ui-flows` skill is not needed, this change must not alter any rendered screen
except the boot skeleton.

## Scope

**In scope** (the only files you may modify):
- `src/common/components/bento/BentoTile.tsx`
- `src/common/components/bento/BentoGrid.tsx` (comment only)
- `src/index.css` (the Bento block only)
- `src/common/components/common/TransactionsSkeletonBody.tsx`
- `src/pages/today/components/TodayActions/TodayActions.tsx` (drop one class)
- `src/pages/today/components/tiles/SafeToSpendTile.tsx`, `RecentActivityTile.tsx`, `InsightTile.tsx`, `UpcomingTile.tsx`
  (drop the `isWide` line)
- `src/pages/analytics/components/tiles/WhereItWentTile.tsx` (drop `isWide`)
- `src/pages/landing/components/TodayPreview/TodayPreview.tsx` (drop `isWide`)
- `src/test/invariants/bentoColumns.test.ts` (create)
- `docs/ui-rules.md` (one bullet)
- `CLAUDE.md` and the regenerated `AGENTS.md`, only through the gated last step

**Out of scope** (do not touch, even though they look related):
- `src/common/components/bento/index.ts`: the barrel stays, `docs/style-guide.md` explains why.
- `src/test/invariants/planI18nLayout.test.ts`: its "half tile" test title is about Plan copy length, not this grid.
- `.bento-enter` rules in `src/index.css:1138-1160`: the entrance animation is unrelated to columns.
- `src/common/ui/`, `src/design/tokens.generated.css`, `index.html`, `netlify.toml`: protected.
- Any redesign of Today or Trends. This is a deletion, the rendered result must be unchanged.

## Steps

### Step 1: Take the "before" pictures

Run the two Playwright commands from the table. Then keep the pictures where the next run cannot empty them:

```bash
mkdir -p .playwright/bento-before
cp test-results/screens/today.png test-results/screens/today-dark.png test-results/screens/trends.png .playwright/bento-before/
cp -R .playwright/screens-large-text .playwright/bento-before/large-text
```

Open `today.png` and `trends.png` with the Read tool and look at them. Note how the slab, action row, upcoming bills,
insight and recent activity stack. You will compare against these in Step 8. `.playwright/` is gitignored.

**Verify**: `ls .playwright/bento-before` → `large-text`, `today-dark.png`, `today.png`, `trends.png`.

### Step 2: Remove `isWide` from `BentoTile` and its six call sites

In `src/common/components/bento/BentoTile.tsx`:
- delete the `isWide?: boolean;` prop and its doc comment from `BentoTileProps`,
- delete `isWide = false,` from the destructuring,
- change the shell to `cn(getToneClassName(tone), interactive, className)` (keep the existing comment above `shell`
  about the caller's `className` going last, it is still true),
- delete the whole `getSpanClassName` helper.

In the six call sites listed under "Current state", delete only the `isWide` prop. `SafeToSpendTile` and `InsightTile`
put it on its own line, the others inline. In `src/pages/today/components/TodayActions/TodayActions.tsx` delete the
`bento-wide` class so it reads `className="grid grid-cols-3 gap-2 pt-3 pb-5 [&+*]:mt-0"`.

In `src/common/components/bento/BentoGrid.tsx` change the comment to say what is true: "The single-column module grid
Today and Trends are built from. Nothing but the grid: what a tile is, and how loud it gets to be, is BentoTile's
business."

Run prettier on the changed `.tsx` files, a call site that became short enough may collapse to one line.

**Verify**: `grep -rn "isWide" src` → no output. `bun run typecheck` → exit 0.

### Step 3: Make the grid one column and delete the span and container rules

In the Bento block of `src/index.css`:
- replace the first paragraph of the block comment (the "Two columns of modules the user can reorder and hide" one)
  with: `The Today/Trends grid. One column of full-width modules, the slab first.`
- in the second paragraph change "at six or seven modules across two widths, a hairline alone" to "with several modules
  stacked on one page, a hairline alone",
- replace `.bento` with the version below and delete the `.bento-wide` rule, its comment, and the whole
  `@container (width < 18.625rem)` rule with its comment.

```css
  .bento {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
    align-content: start;
  }
```

`container-type: inline-size` goes with the query, nothing inside `.bento` measures it (checked in "Current state").
Leave `.tile`, `.tile-slab` and `.bento-enter` as they are.

**Verify**: `grep -n "bento-wide\|@container (width\|repeat(2" src/index.css` → no output.

### Step 4: Make the skeleton match the full-width tiles

In `src/common/components/common/TransactionsSkeletonBody.tsx` replace the grid block with three full-width blocks and
drop the `bento-wide` classes. Start from this, which mirrors the real stack (slab, upcoming bills, insight row), the
pill rows below it stand in for recent activity and stay as they are:

```tsx
      <div className="bento mt-4">
        <Skeleton className="h-38 rounded-[1.625rem]" />
        <Skeleton className="h-30 rounded-[1.375rem]" />
        <Skeleton className="h-14 rounded-[1.375rem]" />
      </div>
```

Change the comment above the component to: `Shaped like the grid it becomes: a header, the slab, the full-width modules
under it, then a stack of row pills.` Keep the sentence about a skeleton mirroring a layout the app no longer has.

Heights are a starting point, not a spec. Compare against the Step 1 `today.png` and adjust the three heights so the
slab, the first module and the start of the pills land where the real ones do. Keep them whole Tailwind steps the
repo already uses (`h-14`, `h-26`, `h-30`, `h-38`, `h-44`).

**Verify**: `grep -rn "bento-wide" src` → no output.

### Step 5: Add the guard test

Create `src/test/invariants/bentoColumns.test.ts`, modelled on `typeScale.test.ts`:

```ts
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const SRC = path.join(ROOT, 'src');
const STYLESHEET = path.join(SRC, 'index.css');

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return sources(full);
    } else if (/\.tsx$/.test(entry.name)) {
      return [full];
    } else {
      return [];
    }
  });

describe('the bento grid', () => {
  it('has no half-width tiles left to span', () => {
    const offenders = sources(SRC)
      .filter((file) => /\bbento-wide\b|\bisWide\b/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(ROOT, file));

    expect(offenders, 'every tile is full width, there is no span to ask for').toEqual([]);
  });

  it('lays the grid out as one column', () => {
    const stylesheet = readFileSync(STYLESHEET, 'utf8');

    expect(stylesheet).not.toContain('.bento-wide');
    expect(stylesheet).not.toMatch(/\.bento\s*\{[^}]*repeat\(2/u);
  });
});
```

Format it with prettier. Break-check both cases before keeping them: put `bento-wide` back on the `TodayActions` class
and watch the first case fail, then restore. Change `.bento`'s `minmax(0, 1fr)` to `repeat(2, minmax(0, 1fr))` and watch
the second case fail, then restore.

**Verify**: `bun run test -- src/test/invariants/bentoColumns.test.ts src/common/components/bento` → all pass, 2 new cases.

### Step 6: Update `docs/ui-rules.md`

Line 154-155 currently reads: "Today and Trends are bento grids: `BentoGrid` + `BentoTile`, two columns, one full-span
slab, half tiles under it. Tones are ..." Change only that clause to: "Today and Trends are bento grids:
`BentoGrid` + `BentoTile`, one column of full-width modules, the slab first. Tones are ..." Leave the rest of the bullet.
Do not run prettier on the file.

**Verify**: `grep -n "half tile\|two columns" docs/ui-rules.md docs/architecture.md docs/style-guide.md` → no output.

### Step 7: Full gate

Run, in order: `bun run typecheck`, `bun run lint`, `bun run test`, `bun run format:check`, `npm run knip`,
`npm run knip:production`, `~/.agents/house-style/bin/house-lint`. Then `bun run build` is not needed (the e2e runs
build), but check generated files: `git status --short` must not list `src/design/tokens.generated.css`, `index.html`
or `netlify.toml`.

**Verify**: every command exits 0 with the expected result from the table.

### Step 8: Look at the pictures

Run the Today/Trends contact sheet and the large-text spec again (large-text in the background).

Open with the Read tool, side by side with the Step 1 copies in `.playwright/bento-before/`:
- `test-results/screens/today.png` vs `.playwright/bento-before/today.png`
- `test-results/screens/today-dark.png` vs the before copy
- `test-results/screens/trends.png` vs the before copy
- two or three of `.playwright/screens-large-text/` (the Today and Trends pictures at 28px) vs `large-text/` in the before
  folder.

The real screens must look the same: same stack, same spacing between the slab, actions, upcoming, insight and recent
activity, same width. The pictures do not show the skeleton, so its check is Step 4's comparison against the real
Today structure.

**Verify**: `bun run test:e2e -- e2e/screens-large-text.spec.ts` → all pass, and the Today/Trends pictures match the
"before" ones.

### Step 9 (last, gated): Update the owner's rulebook

`CLAUDE.md` and `AGENTS.md` carry uncommitted owner edits, so this step runs only if they are clean. Run:

```bash
git status --short CLAUDE.md AGENTS.md
```

- If either file is listed (shows `M`), **skip this step entirely** and report: "CLAUDE.md line 183 still says 'two
  columns, one full-span slab, half tiles below', the owner finishes it." Do not edit either file.
- If both are clean, edit `CLAUDE.md` line 183-184 only: change "two columns, one full-span slab, half tiles
  below." to "one column of full-width modules, the slab first." Then run the one allowed sync and its parity test:

```bash
npm run sync:agents
bun run test -- src/test/invariants/agentDocsParity.test.ts
```

Never hand-edit `AGENTS.md`.

**Verify**: skipped with a report, or `git diff --stat CLAUDE.md AGENTS.md` shows both changed by the same one line and
the parity test passes.

## Test plan

- New: `src/test/invariants/bentoColumns.test.ts`, two cases (no `bento-wide` or `isWide` in any `.tsx`, the stylesheet
  has no span rule and no two-column track). Both break-checked in Step 5.
- Existing `BentoTile.test.tsx` has no `isWide` case, so no test needed updating. It must still pass.
- Behaviour check beyond unit tests: the e2e contact sheets in Steps 1 and 8, compared by eye.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0
- [ ] `bun run lint` reports 0 errors and 0 warnings
- [ ] `bun run test` passes, including the 2 new cases
- [ ] `bun run format:check` exits 0
- [ ] `npm run knip` and `npm run knip:production` report no findings
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `bun run test:e2e -- e2e/screens-large-text.spec.ts` passes and the Today and Trends pictures match the "before" ones
- [ ] `grep -rn "isWide\|bento-wide" src e2e docs` finds only `src/test/invariants/bentoColumns.test.ts`
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths (plus `CLAUDE.md`/`AGENTS.md` only if Step 9 ran), nothing committed
      (`git log -1 --format=%h` is still `9e2e4aa`)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts, or a `BentoTile` call site exists that does not pass `isWide`
  (then the grid is not dead, the owner's decision needs a second look).
- The "after" Today or Trends picture differs from the "before" one in spacing, width or order. The deletion must not
  move anything.
- Removing `container-type` from `.bento` changes the slab amount's size (the `.type-slab` `cqi` cap). Put
  `container-type: inline-size` back, report it, and keep the rest.
- A step's verification fails twice after a reasonable fix.
- `CLAUDE.md` or `AGENTS.md` is modified at Step 9: skip the step and report, do not stop the whole plan.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.

## Maintenance notes

- If a half-width tile is ever wanted again, it comes back as a deliberate design with a real second column, not as
  this dead path. `bentoColumns.test.ts` will fail on purpose when someone re-adds a span class, update it with the
  design.
- `CLAUDE.md` line 183 is the only rulebook text left stale if Step 9 is skipped. The owner changes it in the same edit
  session that holds their pending `CLAUDE.md` changes, then runs `npm run sync:agents`.
- The skeleton heights are eyeballed against Today. Plan, Activity and transaction detail share the same skeleton, which
  already approximated them loosely. A per-screen skeleton is a separate idea, not worth doing here.
- `src/test/invariants/planI18nLayout.test.ts` still says "half tile" in a test title. It is about Plan copy length, a
  rename belongs with whoever next touches that file.
