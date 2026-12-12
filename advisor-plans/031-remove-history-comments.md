# Plan 031: Remove comments that narrate history

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: this plan runs LAST, after plans 020 to 030 have rewritten many of the files below,
> so drift is expected and is NOT a stop condition. Run `git diff --stat 9e2e4aa -- src vite.config.ts | tail -1`
> to see how far the tree moved, then re-run the two greps in Step 1 and reconcile the tables below against the
> live output: a line number that moved is fine, a comment that is already gone is skipped, a new hit is classified
> with the rules in Step 1. Only the comment text counts, so a table row is matched by file and phrase, not by line.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: advisor-plans/020-remove-feature-cut-leftovers.md and the rest of 021-030 (this runs last so it
  does not fight their edits)
- **Category**: docs
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

About 70 comments in `src` tell the story of how the code used to be ("used to", "previously", "no longer",
"there was an accent haze", "this was a coloured bloom"). The house rules say code explains itself and a comment
carries only a library quirk or a domain-format note, history belongs in git. A comment that describes a state that
no longer exists makes the reader hold two versions of the code in their head, and it rots: several of these
already point at removed screens ("no app bar any more") or deleted designs. Removing the history and keeping the
current reason makes every comment true today. Comments only, no code changes, no behaviour change.

## Current state

The scan below ran at commit `9e2e4aa` over `src` and `vite.config.ts`, excluding `src/common/ui/` (vendored) and
`src/locales`. The two greps in Step 1 find about 110 candidate lines (a wider first pass found about 230, the extra were
noise), and reading every hit in context left the tables below.
Most hits are not history: "no longer" in a sentence about the current state ("a stale client asking for a chunk
the deploy no longer ships") and "was" in a bug explanation are fine. Classification:

- **D** delete: the sentence or paragraph is only history. Delete it, keep whatever current reason remains.
- **R** reword: the comment carries a current reason wrapped in history. Rewrite it in the present tense, keeping
  the reason. A test comment that says "X used to do Y" becomes "X must do Z".
- **K** keep: a real quirk or domain explanation that mentions the past in passing. Leave it.

Line numbers are the line holding the history phrase, the comment usually starts a few lines above. Targets are
guidance for the new wording, not text to paste blindly: keep the author's reason, drop the story.

### Comment rules the new text must follow (house rules, Comments section)

Short plain sentences, comma splices over semicolons, "do not" over "don't", simple verbs, no fancy words, no em
or en dashes, no emojis. If a line seems to need a comment, check whether the history removal leaves nothing worth
saying, then delete the whole comment. Do not turn a comment into a longer one.

### Table A: design, CSS and config

| File:line | Phrase | Action and target |
| --- | --- | --- |
| `src/design/palette.ts:49-56` | "There used to be a fourth role, `deep` ... It was dropped" | R. Keep: "This is the label at every size, the bento slab included. White on the orange is what the brand looks like, so the slab earns its legibility with weight and size, see `.tile-slab` and `.type-slab` in index.css." Drop the `deep` story. |
| `src/design/tokens.ts:32-39` | "There were four. `--x-deep` held a darkened hue ... The slab now carries" | R. "The slab carries `--x-foreground` like every other filled thing, white on the orange, the drinks-can read the whole palette is built around, and earns its legibility with weight and size rather than with depth. See `.tile-slab` and the `.type-*` scale in index.css." Drop the `--x-deep` story. |
| `src/design/palette.ts:71` | "These used to be warm greys sitting under a cream canvas ..." | R. "Dead neutral on purpose. Any hue left in this ramp would show up as a cast across every screen rather than as warmth. Colour in this app is a signal, the ground it sits on is not allowed to be one." |
| `src/design/palette.ts:182` | "the reason an earlier orange came out `#e67700`" | D the clause, end the sentence at "escape." |
| `src/design/palette.ts:353` | "There is no coloured bloom any more." | R. "No coloured bloom. A bloom is lighting, and lighting a white page in the accent hue is exactly the tint this palette exists to avoid, so depth is carried by grey and the hue is spent only on the shape throwing it." Keep the dark-alpha sentence. |
| `src/index.css:176-180` | "This was a coloured bloom drawn from --primary ..." | R. "Elevation from grey alone. A coloured bloom drawn from --primary would make the FAB read as lit, but a bloom is light thrown onto the page, and on a white page the accent's light is a tint. So the hue stops at the edge of the shape and depth is carried by a plain black shadow: one tight contact shadow, one wide soft one." Keep the `--lift-strength` paragraph. |
| `src/index.css:297-304` | "There were two fixed accent blooms ... both went with it" | R. "Light and dark carry no wash. Coloured blooms behind the page would be a tint on every screen of a tool people open several times a day. The app is white and the colour is in the content." Drop the cream canvas, `.aurora` and `.neon-ink` story. Keep the Barbie paragraph. |
| `src/index.css:450` | "now that no app bar does it" | R. "Clears the status bar itself, no app bar does it." |
| `src/index.css:745` | "no longer fit" | K (describes the current layout rule) |
| `src/design/__tests__/tokens.test.ts:177` | "no longer deepens" | R. "Increase Contrast does not deepen the orange." |
| `src/main.tsx:6` | "It no longer gates the mount" | R. "It does not gate the mount, see the comment in that file." |
| `src/main.tsx:90` | "chunk hashes that no longer exist" | K |
| `src/boot/bootGuard.ts:6-9` | "used to receive index.html", "netlify.toml now 404s" | R. "A stale client asking for a chunk the current deploy does not ship can receive index.html at status 200 under the immutable /assets/* cache header ... netlify.toml 404s those paths, but any future variant leaves the same symptom". |
| `src/boot/bootGuard.ts:59` | "/reset itself used to be mistaken for an app route" | R. "/reset itself can be mistaken for an app route by an older worker and served the same broken cached shell again." |
| `src/config/i18n.ts:36-40` | "main.tsx used to hold createRoot() ..." | R. "init() runs here, synchronously and with no bundle yet. That is the point: the tree mounts immediately and the locale arrives alongside the auth check, the shell chunk and the boot fetch, instead of those queueing behind a JSON file." |
| `vite.config.ts:22` | "the previous array form only captured ..." | R. "Function-form manualChunks matches on the package directory, so every module of a package is captured, including secondary entry points (for example react-dom/client's implementation, about 170 KB min) that an array form leaves in the entry chunk." Keep the "unmatched returns undefined" sentence. |
| `vite.config.ts:77` | "realtime stack is no longer part of that weight" | R. "The realtime stack is not part of that weight, the alias below swaps @supabase/realtime-js for src/config/realtimeStub.ts, but the rest of the client is." |
| `vite.config.ts:305-323` | PDF wording | Plan 020 already fixed it. Skip if gone. |

### Table B: constants and shared logic

| File:line | Phrase | Action and target |
| --- | --- | --- |
| `src/constants/routes.ts:44` | "There is no persistent app bar any more" | R. "Every screen draws its own header, so the way back has to be part of that header, and this decides whether it gets one." |
| `src/constants/transactionAmount.ts:11-17` | "That third case used to fall through the expense branch ..." | R. State the rule: "A negative expense must not get a second minus prefix, and must not go through `Math.abs`, which would report money that came back as spent." Keep the three-cases explanation above it. |
| `src/constants/recurring.ts:37` | "used to drop the final occurrence" | R. "Mixing a UTC-parsed date with a local one drops the final occurrence on its end date and skips a schedule's first occurrence when it started today." |
| `src/constants/recurring.ts:127-133` | "Three screens used to walk a schedule themselves ... the three walks disagreed" | R. "One walk shared by Today's seven-day bills, Plan's timeline and safe-to-spend's still due this month, so a list and the total that links to it cannot describe different months. A stale `last_generated_date` is caught up to the present, not read as nothing coming." |
| `src/constants/money.ts:16` | "Now that negative amounts are legal ..." | R. "Negative amounts are legal (refunds, split adjustments), so that asymmetry is a real reconciliation break, not a curiosity." |
| `src/constants/dataCache.ts:73-75` | "this was the one place still answering it separately" | D that sentence (020 fixed the `constants/dates.ts` path) |
| `src/constants/dataCache.ts:176-179` | "Releases before this cache stopped following package.json wrote versions as ..." | R. "Accept the legacy `<schema>:<app-version>` spelling for the current schema, so a snapshot already on the device is reused instead of causing one cold boot." |
| `src/constants/__tests__/recurring.test.ts:102` | "used to compare as already past" | R. "end_date is read as local midnight, not UTC midnight, so it does not compare as already past for most of the day in a positive-offset timezone." |
| `src/constants/__tests__/utils.test.ts:109` | "The 100x bug: ... used to mask" | R. `"250.5" masks to "250,5" and parses back as 250.5, not 2505.` |
| `src/constants/__tests__/baseline.test.ts:58` | "The failure the mean-based model had" | R. "A history containing one huge week still flags a merely-large week, because the median ignores the outlier when setting the bar." |
| `src/constants/offlineQueue.ts:312`, `src/common/contexts/__tests__/dataContextHelpers.test.ts:73` | "vanished ... reverted ... came back" | K (they describe the hazard a function guards, in the past tense of an example) |
| `src/common/components/onboarding/utils/onboarding.ts:11` | "Earlier orders opened on a welcome step that no longer exists" | K (explains the stored values) |

### Table C: components

| File:line | Phrase | Action and target |
| --- | --- | --- |
| `src/common/components/pro/PaywallHero.tsx:4-6` | "There was an accent haze blurred behind the tile ..." | D the two sentences about the haze. Keep "The solid tile carries the brand on its own." |
| `src/common/components/layout/SpeedDial.tsx:19-24` | "this used to hand out different actions per screen ..." | R. "The two things a money app is for. Both are always present, so the button does the same thing wherever you tap it. Category management lives inside the expense form's category picker, where you actually need it." |
| `src/common/components/layout/SpeedDial.tsx:192` | "This used to be a coloured bloom ..." | R. "`dock-action` is a grey drop under a lit glass rim. A coloured bloom from --primary would spread the hue around the button, which the palette will not do. The orange stops at the circle and the depth is grey." |
| `src/common/components/common/AppLoadingSkeleton.tsx:18` | "No app bar to stand in for any more" | R. "Every screen draws its own header, and the body below already opens with one." |
| `src/common/components/common/TransactionsSkeletonBody.tsx:10` | "a layout the app no longer has" | K (a rule, not a story) |
| `src/common/components/common/CategoryGlyph.tsx:23` | "The disc used to be a 22% tint, which read as a pastel wash." | D the sentence |
| `src/common/components/common/CategoryGlyph.tsx:28` | "While this was a bare glyph that transition had nothing to morph from." | D the sentence |
| `src/common/components/common/QuickAddName.tsx:17-19` | "The keypad screen used to name every expense after its category" | R. "A blank name falls back to the category, which is fine for a coffee and useless for the row you go looking for later. The field is optional, but the recent names are one tap, so the common case never needs the keyboard at all." |
| `src/common/components/common/YearPill.tsx:16-19` | "It used to sit halfway down beside the chart" | R. "The year the whole screen is about, in the header's trailing slot. Every figure on Trends moves when this changes, so it belongs where the screen names itself." |
| `src/pages/today/components/TodayHeader.tsx:9` | "There is no app bar behind it any more" | R. "Today's own header, which is also where the account lives: the avatar is the way into Settings from the tab people land on." |
| `src/pages/expenses/components/ExpenseCategoryField.tsx:38-41` | "Categories used to be created from the floating action button ..." | R. "New categories are created here, at the bottom of the picker, because the moment you need one is while filing an expense that has no home." |
| `src/pages/expenses/components/QuickAddSheet.tsx:33` | "no longer the toll every coffee has to pay" | R. "...behind \"More details\" for the expense that needs a date, a tag or a receipt, so it is not the toll every coffee has to pay." |
| `src/pages/activity/components/ActivityToolbar.tsx:17-19` | "used to be three rows a scroll would carry away" | R. "Search, the filter drawer and the month stepper are pinned together, so every way to narrow the list stays reachable without a trip back to the top." |
| `src/pages/activity/components/ActivityToolsMenu.tsx:32` | "They used to be pinned above a list opened every day" | R. "Import, export and tag management are things you do a handful of times a year, so an overflow menu on the page header is the right weight for them." |
| `src/common/components/charts/ChartAxes.tsx:119` | "which is what stopped Nov and Dec printing on top of each other" | K (explains the rule by example) |

### Table D: CSV import

| File:line | Phrase | Action and target |
| --- | --- | --- |
| `src/common/components/csvImport/utils/csvText.ts:43-50` | "Previously this was a single flag set by ANY cell ..." | R. "Which columns contain negative numbers, recorded per column so the decision follows the column the user maps as the amount, and the UI can show which way it resolved. A running-balance column, a \"-5%\" in a description or one refund row must not decide, for the whole file, whether an unsigned amount is an expense or an income." |
| `src/common/components/csvImport/utils/csvValues.ts:103-116` | "Two things this has to get right that it previously did not", "became 1 ... Three regexes covered", "now resolved", "Negative expenses are legal now" | R. Header: "Two things this has to get right:". Thousands paragraph: state the rule only ("whichever of . or , appears last is the decimal point, and a lone separator is a decimal only when 1 to 2 digits follow it, so \"1,234\" is 1234 and \"1.234\" is 1234, never 1 or 1.23"). Sign paragraph: drop "now" and "no longer just means", keep the bank-statement versus other-file rule. |
| `src/common/components/csvImport/hooks/useCsvImportFlow.ts:375-378` | "retrying used to send both and duplicate every one" | R. "A half that landed on an earlier attempt is not sent again. The two halves are separate inserts, so a failed income insert leaves the expenses written, and retrying both would duplicate every one of them." |
| `src/common/components/csvImport/hooks/__tests__/useCsvImportFlow.test.ts:313` | "importing again used to send them a second time" | R. "...the expenses are already saved, and importing again must not send them a second time." |
| `src/common/components/csvImport/utils/__tests__/csvImport.test.ts:172` | "used to flip the sign convention" | R. "A running-balance column, or a \"-5%\" in a description, must not flip the sign convention for the entire file." |
| `src/common/components/csvImport/utils/__tests__/csvImport.test.ts:541` | "used to parseFloat to 1" | R. `"1,234" and "1.234" are thousands separators, not 1 and 1.23.` |
| `src/common/components/csvImport/utils/__tests__/csvImport.test.ts:554` | "used to parse as positive" | R. `Some bank exports write "1234.56-" for a negative amount.` |
| `src/common/components/csvImport/utils/__tests__/csvImport.test.ts:567` | "came back as a +3.50 charge" | K (states the consequence of the wrong reading) |
| `src/common/components/categories/hooks/__tests__/useCategoryManager.test.ts:1-6` | "Regression coverage for a real bug: deleteImpact used to be a useMemo ..." | R. "deleteImpact is snapshotted once, when delete is requested. A merge reassigns the affected rows' category_id as its very first (optimistic) step, so a live count would drop to zero mid-confirm, flip which delete dialog is open and flash the plain confirm dialog before the mutation finishes." |

### Table E: hooks and data layer

| File:line | Phrase | Action and target |
| --- | --- | --- |
| `src/common/hooks/useToast.ts:23-27` | "the old 3s global default cleared a toast ..." | R. "The floor is reading time for one line in a second language, since a 3s default clears a toast with a second line before it can be read." |
| `src/common/hooks/__tests__/useToast.test.ts:95` | "used to stack two identical ... The same failure now updates one" | R. "Both refreshes failing on one bad connection show one \"Could not refresh\" toast, not two identical ones." |
| `src/common/hooks/useProGate.ts:14` | "Every gated action used to spell out ..." | R. "The one way to ask \"can this user do X?\". It checks the plan, toasts the limit and opens the upgrade flow in one place." |
| `src/common/hooks/useAnimatedNumber.ts:25` | "which is what made the old easing stutter" | D the clause, end the sentence at "standstill." |
| `src/common/hooks/dataOps/helpers.ts:44-49` | "what these used to do ... delete two goals" | R. "Restoring a snapshot of the whole list would also roll back every other write that overlapped: delete two rows, have the first fail, and the second comes back." (Plan 020 changed `goals` to `rows` already.) |
| `src/common/hooks/dataOps/useCategoryOps.ts:153` | "where restoring whole-list snapshots used to undo it too" | R. "...survives a failure here, because each rollback reverses only its own change." |
| `src/common/hooks/dataOps/useTagOps.ts:64-67` | "Capturing the previous list up front captured the empty placeholder, and a failed rename or delete wiped every tag" | R. "Capturing the previous list up front would capture the empty placeholder, and a failed rename or delete would wipe every tag." |
| `src/common/hooks/dataOps/__tests__/rollbackRealReducer.test.tsx:159` | "Undo used to restore a snapshot ..." | R. "Undo reverses only its own change: delete two tags, have the first fail, and the second, deleted on the server, stays gone." |
| `src/common/hooks/dataOps/__tests__/rollbackRealReducer.test.tsx:186` | "A failed merge used to restore snapshots ..." | R. "A failed merge is undone without losing an expense logged while it was in flight." |
| `src/common/hooks/data/__tests__/dataReducer.test.ts:163-165` | "The sign-out reset used to be a hand-written list of twenty setter calls ... Now it cannot drift" | R. "The reducer exists so the sign-out reset cannot drift: it is the state shape, not a list of setters to audit whenever a field is added." |
| `src/common/hooks/data/__tests__/useDataLayer.test.ts:291` | "A settings read that never lands used to hold back every expense" | R. "A settings read that never lands must not hold back every expense on screen, it is not part of the same Promise.all." |
| `src/common/hooks/useExchangeRate.ts:60-64` | "used to stamp the row ..." | R. "...switching USD to JPY and submitting inside the fetch window would stamp the row with original_currency JPY and the USD rate, an amount wrong by two orders of magnitude, carrying a rate that was never true for that pair." |
| `src/common/hooks/data/dataReducer.ts:51` | "can no longer fall out of step" | K |
| `src/pages/settings/hooks/useAccentColor.ts:46` | "is what used to leave orange links on a blue theme" | R. "Writing only the fill would leave orange links on a blue theme." |
| `src/pages/settings/hooks/useAccentColor.ts:17` | "can no longer be right in one place and stale in another" | K |
| `src/pages/activity/hooks/useRefundDialog.ts:19-23` | "Capping ... let the same 50 charge be refunded ... now answerable" | R. Present tense: "Capping each refund against the original amount would let the same 50 charge be refunded 50 five times and net to -200, because nothing ties a refund to the row it reverses. `refunded_expense_id` does, so the remaining balance is answerable and the credit carries an audit trail back to its charge." |
| `src/pages/plan/utils/__tests__/moneyTimeline.test.ts:166` | "the list used to drop them" | R. "Safe-to-spend catches these up, so the list lists them too, or the figure quotes money the list cannot account for." |
| `src/pages/today/hooks/useTodayGuidance.ts:59-63` | "rent hitting on the 1st used to read as ... Fixed costs were always planned" | R. "Pace is measured on everyday spending only. Recurring bills land as real expenses on their due date, so rent hitting on the 1st would read as 60% of the budget gone on day 1. Fixed costs are planned, they say nothing about how fast you are going." Plan 026 rewrites this file, match by phrase. |
| `src/pages/today/hooks/__tests__/useTodayGuidance.test.ts:58` | "The regression this model exists to kill: rent generated on the 1st used to read as ..." | R. "Rent generated on the 1st must not read as 60% of budget gone on day 1 or warn for over a fortnight." |
| `src/pages/analytics/hooks/useAnalyticsData.ts:72-75` | "It used to be applied in monthlyData only ..." | R. "The exclusion is applied here, once, rather than per memo, so the bar chart, the headline above it and the year totals share one population." |
| `src/pages/analytics/hooks/useAnalyticsData.ts:336` | "this no longer re-applies the exclusion" | R. "Callers pass the already-filtered `expenses` population, so this does not re-apply the exclusion." |
| `src/pages/activity/hooks/__tests__/useActivityFeed.test.ts:173` | "now that transactions carry one" | R. "Search reaches a note." |

### Table F: invariant tests

| File:line | Phrase | Action and target |
| --- | --- | --- |
| `src/test/invariants/functionSize.test.ts:7-8` | "The last exception was removed when useDataLayer's request state gained one lifecycle owner." | D the sentence. Keep "Hooks and utilities follow the same cap as components." |
| `src/test/invariants/typeScale.test.ts:34-42` | "The display face used to be summoned by hand ... thirty-nine times ... fortieth variant" | R. "Every heading and amount takes its weight and optical tracking from the `.type-*` scale in index.css, and that scale is the only thing that names the display face. A hand-written `font-display` at a call site lets weight and tracking drift per screen." |
| `src/test/invariants/componentReturn.test.ts:16-21` | "Pinned because this was the last house rule that was only written down, and it had drifted to sixteen implicit bodies ..." | R. "The walk starts from `src`, not the pages and common pair `componentSize.test.ts` measures, so a component at the src root is covered too." Drop the drift story and the counts. |
| `src/test/invariants/commentStyle.test.ts:50-52` | "This is pinned because the sweep has drifted once. The Sep 2026 pass ..." | R. "The pattern matches both the ASCII `// --- Helpers ---` and the box-drawing `// ─── Helpers ───` forms, which read identically." |
| `src/test/invariants/supabaseMaintenance.test.ts:32-34` | "On 4 Sep a rename to [local_smtp] made every command fail under a CLI that predated the key" | R. "A [local_smtp] section fails under a CLI that predates the key, and CLI v3 refuses [inbucket] outright." Keep the "asserted together" and "npx supabase" sentences. |

### Keep list (grep hits that are NOT history, do not touch)

`main.tsx:90`, `index.css:745`, `config/i18n.ts:111` ("old bundle"), `constants/authStore.ts:84`, `constants/lazyWithRetry.ts:8`,
`constants/offlineQueue.ts:312,332`, `constants/baseline.ts:8`, `layout/hooks/useNavAutoHide.ts:81`,
`constants/proPlans.ts:63` ("legacy/changed Stripe price"), `constants/__tests__/offlineQueueUpgrade.test.ts:24`
("legacy row"), `common/api/dataAccess.ts:12` and `common/api/supabaseCrud.ts:7` (the PGRST201 embed rule is load
bearing, CLAUDE.md documents it), `config/swBuildId.ts:25`, `constants/dates.ts:14`, `common/hooks/usePwaUpdate.ts:78,335`
(the loop the code prevents), `common/hooks/useOfflineSync.ts` comments, and every comment in `src/common/ui/`
(vendored). Also skip `src/test/invariants/agentDocsParity.test.ts:15`: the owner has uncommitted edits in that file.

## House rules for this change

- Comments only. Do not rename, reorder, reformat or "tidy" any code line, and do not change any string, selector or
  class that happens to sit inside a comment-adjacent line.
- Comment voice: short plain sentences, comma splices over semicolons, simple verbs, "do not" over "don't", no fancy
  words, no em or en dashes (the replacement text must not contain `—` or `–`), no emojis.
- A comment that explains a real quirk (a library, a browser, a database constraint) stays, even if it names the past.
  When in doubt, keep it and list it in your report.
- Where removing the history leaves nothing worth saying, delete the whole comment instead of writing a thinner one.
- Untouched comments stay as they are. Do not extend this sweep to comments that are merely long or dashed.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| All tests | `bun run test` | all pass (the count is whatever plans 020-030 left, no test is added or removed here) |
| Format | `bunx prettier --check <files you changed>` | exit 0 (never run prettier on `docs/*.md`) |
| Build | `bun run build` | exit 0, and `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html` or `netlify.toml` |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Suggested executor toolkit

`style-check` before reporting done.

## Scope

**In scope** (the only files you may modify): the files named in Tables A to F, plus any new hit you find in Step 1
that is classified D or R. Comment lines only.

**Out of scope** (do not touch, even though they look related):
- `src/common/ui/` (vendored shadcn).
- `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `scripts/syncAgentDocs.ts`, `src/test/invariants/agentDocsParity.test.ts`
  (owner edits in flight), `docs/`, `design/`, SQL migrations and `supabase/functions/`.
- Any non-comment line, including strings inside tests that describe history (test titles are code, leave them).
- Comments that are only long, dashed or badly worded but not history.

## Steps

### Step 1: Re-run the scan and reconcile

Run both greps from the repo root. Together they cover the phrases found at `9e2e4aa`:

```bash
grep -rnE --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.css' \
  "(//|^\s*\*|/\*).*(used to |previously|no longer|formerly|was removed|were removed|we used|[Ll]egacy|anymore|any more|no more|the old |an old |old (bundle|client|PWA|version)|before [0-9]\.|[Ss]ince [0-9]\.|originally|replaced by|replaces the|back when|reintroduc|reverted)" \
  src vite.config.ts | grep -v "^src/common/ui/" | grep -v locales
```

```bash
grep -rnE --include='*.ts' --include='*.tsx' --include='*.css' \
  "(//|^\s*\*|/\*).*(Now (the|a|an|it|that|this)|(This|It|That|They|These) (was|were|used)|was (a|an|the) |\bformer|[Ff]ormerly|There (was|were) |Regression coverage|[Pp]inned because|the sweep|(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* 20[0-9][0-9])" \
  src vite.config.ts | grep -v "^src/common/ui/" | grep -v locales
```

For every hit decide D, R or K with the rules in "Current state". Hits already in a table use that table's action. A
hit not in any table, or a table row whose comment no longer exists (a plan in 020-030 rewrote it), is handled as
follows: gone means skip, new means classify it yourself and add it to your report under "new hits". If a new hit
sits in a file plans 020-030 just rewrote and the comment reads as part of their explanation of the new design,
classify it K.

**Verify**: you hold a written list (in your scratch notes, not in the repo) where every grep hit has one of D, R, K.

### Step 2: Edit Tables A and B (design, CSS, config, constants)

Apply each D and R row. Open the file, read the full comment block (the phrase is often in the middle), edit only
the comment, keep the block's remaining sentences if they still read correctly. In `src/index.css` and
`src/design/palette.ts` a comment edit must not change any property, value or selector.

**Verify**: `bun run typecheck` → exit 0 and `bun run lint` → exit 0, 0 warnings.

### Step 3: Edit Tables C and D (components, CSV import)

Same rules. `AppLoadingSkeleton.tsx:18` is a JSX comment `{/* ... */}`: keep the braces and the closing `*/`.

**Verify**: `bun run typecheck` → exit 0 and `bun run test -- src/common/components` → all pass.

### Step 4: Edit Tables E and F (hooks, data layer, tests)

Same rules. For test comments the new text states what must hold, never what used to be wrong.

**Verify**: `bun run test -- src/common/hooks src/pages src/test/invariants src/constants` → all pass.

### Step 5: Prove the diff is comment-only and the grep is clean

1. Comment-only check. Every added or removed line must be a comment line:

```bash
git diff -U0 -- src vite.config.ts | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' \
  | grep -vE '^[+-]\s*(//|\*|/\*|\{/\*|\*/)'
```

   Expected: no output, except continuation lines of multi-line `/* ... */` comments in `src/index.css` and JSX
   `{/* ... */}` blocks (lines inside the block that do not start with `*`). Read each such line and confirm it sits
   inside a comment. Any other line in this output is a code change: revert it and STOP.
2. No em or en dashes in new comment text:

```bash
git diff -U0 -- src vite.config.ts | grep -E '^\+' | grep -vE '^\+\+\+' | grep -nE '—|–'
```

   Expected: no output.
3. Re-run both greps from Step 1. Every remaining hit must be in the Keep list or classified K in your notes.
4. Full gates: `bun run typecheck`, `bun run lint`, `bun run test`, `bunx prettier --check` on every changed file,
   `bun run build` (then `git status --short` must show no change to `src/design/tokens.generated.css`,
   `index.html` or `netlify.toml`), `~/.agents/house-style/bin/house-lint`, then the `style-check` skill.

**Verify**: all of the above hold. Report the final count of D, R and K rows plus any new hits and any row you
skipped because the comment was already gone.

## Test plan

No new tests, this is comments only. Existing tests prove nothing broke: `bun run test` must pass with the same
count as before the plan started (record the count before Step 2). The two `git diff` filters in Step 5 are the
proof that no code line changed. The invariant `src/test/invariants/commentStyle.test.ts` scans `src` for section
dividers, so a rewritten comment must not introduce a `// --- Helpers ---` style divider.

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0
- [ ] `bun run lint` exits 0 with 0 warnings
- [ ] `bun run test` passes with the same test count as before this plan
- [ ] `bun run build` exits 0 and leaves `tokens.generated.css`, `index.html`, `netlify.toml` unchanged
- [ ] `bunx prettier --check` clean on every changed file
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] The Step 5 comment-only filter prints nothing (or only verified comment continuation lines) and the dash
      filter prints nothing
- [ ] Both Step 1 greps return only Keep-list or K hits
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The Step 5 comment-only filter shows a code line you changed. Revert that line, then report.
- A test, the build or `git status` shows a generated file changed after a comment edit (for example
  `src/design/tokens.generated.css`). A comment edit in `palette.ts` or `index.css` must never do that.
- You cannot tell whether a comment is a real quirk or history. Keep it and list it in the report, do not guess.
- A replacement comment needs more than the original to say the same thing. Delete it instead, or report.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.
- A step's verification fails twice after a reasonable fix.

## Maintenance notes

- This is a one-time sweep. The lasting guard is review: a comment that says "used to", "no longer" or "was" about
  the code itself belongs in the commit message. There is no lint rule for it, because a rule cannot tell history
  from a quirk (the Keep list shows how many "no longer" hits are real). A reviewer can re-run the two greps in
  Step 1 at any time.
- The wording targets in the tables are a floor, not a script. Where a plan in 020-030 changed the surrounding
  code, trust the code and write the comment for what it does now.
- Not covered: comments in `supabase/functions/`, `scripts/`, `e2e/` and `docs/`. The scan found no systematic
  history narration outside `src` and `vite.config.ts`, and SQL migrations keep their history comments on purpose
  (they are the record).
- Test titles that narrate history (for example `it('...used to...')`) were not found. If one appears later, it is
  code and falls outside this plan.
