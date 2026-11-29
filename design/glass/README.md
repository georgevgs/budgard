# Budgard Glass: redesign handoff

The light-theme redesign of Today, Activity, Plan, Trends and Quick add. The
mockups are the six `.dc.html` files in `mockups/`: plain HTML with inline
styles, so every value below can be checked against them. Their `/_blob/...`
image URLs do not resolve locally; they are the Fluent 3D objects already in
`src/assets/emoji3d/` (money bag, cart, coffee, house, and so on).

CLAUDE.md, `docs/ui-rules.md` and the owner's global rules still govern the
code. Where this document changes a rule written there, it says so under
**Decisions**, and the doc that states the old rule is updated in the same
change.

---

## Decisions (owner-approved, do not reopen)

1. **Orange stays `#FF8300` with white on it, in every mode.** APCA rates
   white on it at Lc 53 and ink at Lc 55: perceptually equal, whatever WCAG 2's
   2.47:1 says. The owner reads the white version better. White text on orange
   is 16px / 650 or larger; figures are 24px or larger.
2. **Increase Contrast no longer deepens the orange.** Drop the `--primary`
   override from `HIGH_CONTRAST_THEMES` (light and dark). Keep every other
   override there (greys, borders, glass alpha).
3. **One hue per colour, white on every fill.** No darker `-ink` duplicate
   chosen only to pass WCAG 2.
   - Green becomes one value, `#00A862` (`155 100% 33%`), for fill and text,
     with a white label (APCA Lc 63 for white on it, Lc 51 as text on the page).
   - Red becomes one value, `#D92D20` (`4 74% 49%`), for fill and text (WCAG
     4.83:1 either way).
   - Orange keeps `--primary-ink` in the palette but the redesign never sets
     orange as text: captions and links are grey or ink.
4. **Orange means three things only:** the screen's answer (the slab), the
   primary action (the + and the sheet CTA), and selection (picked chip,
   selected chart bar, the part of a composition you can act on). Never a
   warning, never a progress ring, never text on the canvas.
5. **Page and panel swap.** The page becomes light grey and panels become
   white with a soft grey shadow (Airbnb / iOS grouped style). No hairlines,
   no coloured shadows, no washes.

---

## 1. Tokens (`src/design/palette.ts`, `src/design/tokens.ts`)

Light theme only. Dark and Barbie are out of scope for this pass but must
still build and pass their tests.

| Token | Now | New |
|---|---|---|
| `--background` | `neutral[0]` | `0 0% 96%` (`#F5F5F5`), add as `neutral[30]` or similar |
| `--tile` | `neutral[25]` | `neutral[0]` (white) |
| `--object-tile` | `neutral[0]` | `neutral[25]` (one step off the white panel) |
| `--muted-foreground` | unchanged | `neutral[500]` reads 5.3:1 on the new page |
| `--glass-alpha` | `0.8` | `0.68` |
| `--glass-rim` | `0 0% 100% / 0` | `0 0% 100% / 0.95` |
| `status.income` | solid `158 100% 38%`, ink `163 100% 24%`, on `neutral[900]` | solid and ink `155 100% 33%`, on `neutral[0]`; dark values unchanged |
| `status.danger` | solid `4 100% 58%`, ink `356 85% 45%` | solid and ink `4 74% 49%`, on `neutral[0]` |
| `HIGH_CONTRAST_THEMES` light/dark `--primary` | `accent.orange.ink` | remove the override |

Then run `npm run build` so the generated CSS, the pre-paint script, the CSP
hash and the manifest are rewritten. Never hand-edit those.

**Tests.** `src/design/__tests__/tokens.test.ts` encodes the WCAG 2 position
this redesign overrides:
- `LABEL_ON_FILL = 2.3` still holds for every new pairing (orange 2.47, green
  3.10, red 4.83). Keep it.
- "ink tokens can be read on the canvas" will fail for `--income-ink` at 2.84:1.
  Add an APCA helper to `src/design/contrast.ts` (APCA 0.0.98G-4g, the same
  constants the canvas was checked with) and assert ink tokens at
  **Lc >= 50** on `--background`, with a comment pointing at Decision 3. Do not
  delete the test: change what it measures.
- Update the reasoning blocks in `palette.ts` and `docs/ui-rules.md` that
  argue for the old values, in the repo's comment voice (no em dashes).

## 2. Surfaces, type and spacing (`src/index.css`)

| Class | Change |
|---|---|
| `.tile`, `.surface-card`, `.surface-card-flush`, `.tile-flush` | radius `1.5rem`; add light-theme shadow `0 1px 2px hsl(0 0% 0% / 0.04), 0 6px 20px hsl(0 0% 0% / 0.04)`; dark keeps the ring |
| `.tile-slab` | radius `2rem`, padding `1.5rem`, shadow `inset 0 1px 0 hsl(0 0% 100% / 0.35), 0 14px 32px hsl(0 0% 0% / 0.12)` |
| `.type-slab` | `min(4rem, 22cqi)`, weight 800, tracking -0.055em |
| `.type-title` | `2rem`, weight 800, tracking -0.045em |
| `.type-heading` | `1.25rem`, weight 750, tracking -0.03em |
| `.object-tile` | 44px square, radius `0.875rem`, object 28px |
| `.segmented` | track `hsl(0 0% 92%)`, 40px high; active item is a **white** pill with `0 1px 2px / 0 3px 8px` grey shadow and ink text (iOS style), replacing the ink pill |
| `.page-shell` | horizontal padding `max(1.25rem, safe-area)` |
| `.bento` | gap `0.75rem` |

Spacing scale used everywhere: 20px gutter, **32px between sections**,
**14px from a section heading to its content**, 24px between the header and
the first module, row padding 12px vertical / 18px horizontal inside a panel,
24px between day groups in a feed.

Type ladder on every screen: one slab figure (64px) > screen title (32px) >
section heading (20px) > tile figure (26px, display face, 780) > row title
(15px / 600) > caption (13px / 500, muted). Cents are `.type-fraction`
(size step, never opacity).

## 3. Chrome

- **Dock** (`NavTabs.tsx`, `nav-dock`, `glass-capsule`): `--dock-height` 64px.
  The active tab keeps the grey `nav-indicator-skin` and ink label; inactive
  labels `hsl(0 0% 36%)`. Labels 10px / 600, active 700.
- **Add button** (`SpeedDial.tsx`): sits in the existing `--dock-action-slot`
  beside the capsule, 64px circle, `bg-primary` with a white 26px plus, shadow
  `inset 0 1px 0 hsl(0 0% 100% / 0.45), inset 0 -2px 0 hsl(0 0% 0% / 0.1)`
  plus `.lift`. Only this control gets a coloured glass background (Apple HIG:
  colour the background of one control only).
- **Scroll edge**: add a bottom scrim mirroring `TopScrim`: 150px, page colour
  at 96% from 35% up, fading to 0, `pointer-events: none`, under the dock.
- **Header buttons**: one shared round 44px glass button (white 72%, blur 20,
  saturate 180%, white top rim, 0.5px grey edge, soft drop). Used for search,
  filter and the month/year pills in `PageHeader`'s action slot.

## 4. Screens

Mockup file in brackets. Copy is final English; every string goes through
`t()` with `el` translations added.

### Today (`Main.dc.html`)
1. `TodayHeader`: date caption (13px muted) over "Good morning, George"
   (24px display, 760). Right: search glass button, then the 44px ink avatar.
2. `SafeToSpendTile` (slab): "Safe to spend" 16px / 650 white, an ink chip
   "On track" with a green dot, the money-bag 3D object 64px top-right
   (rotated 8deg, grey drop shadow), figure at `.type-slab`, "Left this month
   after planned bills" 16px / 550, then a white progress bar on a 34% white
   track with a 3px ink tick at expected pace, and "€1,158 of €2,000" /
   "12 days left" 14px / 650. Over budget still promotes the label to
   `.tile-badge` and shows the overspend size, per the existing rule.
3. `TodayActions`: four 52px white circles with grey `.lift-soft`, label
   12px / 500. Keep the current four actions and their objects.
4. Two half tiles: "Left for today" (26px figure, **ink** progress ring, "of
   €46 a day") and "Under allowance" ("5 of 7 days", seven bars, ink for good
   days, `hsl(0 0% 89%)` for misses).
5. `UpcomingTile` becomes a horizontal carousel of 148px white cards: a 96px
   object well (`--object-tile`, 56px object), then "Tomorrow" caption, name,
   amount. The last card bleeds off the right edge.
6. `RecentActivityTile`: one white panel, rows with object tile, name, meta,
   amount (green with "+" for income).

### Activity (`Activity.dc.html`)
Title "Activity" + filter glass button. Search pill (white, 46px). Month
summary on the page, not in a card: "November 2026" with two 44px grey round
steppers, then Spent / Received figures (28px, cents as fraction, received in
green). Segmented All / Spent / Received. Feed rows sit on the page under day
headings (14px / 650, day total muted on the right), object tile white, 24px
between days. Swipe reveals two 52px round buttons: ink Split, red Delete.

### Plan (`Plan.dc.html`)
Title + month glass pill. White hero card (radius 2rem): "This month's
budget", a semicircle gauge (r 116, stroke 18, grey track, **orange** fill,
since it is this screen's answer) with "€842" (48px) and "left of €2,000"
inside, a grey stat well (Spent / Still planned / Days left), and a grey
secondary "Adjust budget" button. Categories: one panel, two-line rows (name
plus optional badge, "€212 of €320" right; then a 6px bar). Normal bars
`hsl(0 0% 74%)`; near-limit and over bars ink; badges: "€28 over" ink chip,
"€18 left" grey chip. **No orange or red for budget status.** Next 14 days:
one panel, date tile (weekday 11px over day 18px display) per row. Goals:
164px carousel cards with object, name, "€2,480 of €4,000", green bar and
percent.

### Trends (`Trends.dc.html`)
Title + year pill, segmented Week / Month / Year. Figure on the page
("Spent in November", 60px, cents as fraction) and a white chip with a green
trend arrow ("€176 less than this point in October"). Six-month bar card:
past bars `hsl(0 0% 90%)`, the selected month orange with an ink value bubble,
a dashed average line labelled in the header. "Where it went": composition bar
and rows in greys from ink to `hsl(0 0% 86%)`, with the one category the user
can act on (over budget) in orange and its name at 650. "This month in brief"
panel with the sparkles object and an underlined ink link.

### Quick add (`QuickAdd.dc.html`, the one interactive mockup)
`QuickAddSheet`: grab handle, close button, Spent / Received segmented.
Amount at 80px display / 800 with an orange caret, then an impact chip
("€25.80 left for today after this", or the overspend). Category chips with
3D objects: grey by default, **orange with white label when picked**. Date /
Note / Receipt grey pills. Keypad 3x4, 30px display digits, no key
backgrounds. CTA 58px full-width, orange, white 18px / 700, disabled grey
when the amount is zero.

---

## 5. Claude Code prompts

Run them in order on a branch, one phase per session, each ending green.

**0. Setup**
> Create a branch `redesign/glass`. Read `design/glass/README.md` fully and
> skim the six mockups in `design/glass/mockups/`. Then read CLAUDE.md,
> `docs/ui-rules.md`, `src/design/palette.ts`, `src/design/tokens.ts` and
> `src/index.css`. List every place where the README's Decisions contradict
> those docs or tests, and the files each phase will touch. Do not edit yet.

**1. Tokens**
> Implement README section 1. Add the APCA helper to `src/design/contrast.ts`
> with unit tests against known values (white on #FF8300 is Lc about 53, black
> on it about 55). Change the ink-on-canvas test to APCA Lc >= 50, keep
> `LABEL_ON_FILL`. Update the palette.ts reasoning and docs/ui-rules.md colour
> section to the Decisions. Run `npm run build`, then lint, test, typecheck,
> format:check.

**2. Surfaces, type, spacing**
> Implement README section 2 in `src/index.css`. Do not touch component
> files except where a hard-coded radius, gap or font size fights the new
> scale; list those instead of guessing. Screenshot Today, Activity, Plan and
> Trends at 390x844 light with Playwright (deviceScaleFactor 2) before and
> after, and report what moved.

**3. Chrome**
> Implement README section 3: dock height, add-button styling, the bottom
> scroll-edge scrim, and one shared `GlassIconButton` component used by
> PageHeader actions. Keep auto-hide, the dock action slot logic and every
> aria-label. i18n for any new string.

**4. Today**
> Implement README section 4, Today, against `design/glass/mockups/Main.dc.html`.
> SafeToSpendTile, TodayHeader, TodayActions, the two half tiles,
> UpcomingTile carousel and RecentActivityTile. Keep useTodayLayout
> ordering and hide-when-empty behaviour. Update or add tests for the slab's
> on-track and over-budget states.

**5. Activity**
> Implement README section 4, Activity, against `Activity.dc.html`: search
> pill, month summary on the page, segmented filter, feed spacing, round
> swipe actions. Do not change filtering, paging or offline behaviour.

**6. Plan**
> Implement README section 4, Plan, against `Plan.dc.html`. Add a
> `BudgetGauge` component in `src/pages/plan/components/BudgetGauge/` with an
> accessible label. Budget status uses ink and words, never orange or red.

**7. Trends**
> Implement README section 4, Trends, against `Trends.dc.html` using the
> existing chart primitives in `src/common/components/charts/`. The selected
> month bar and the actionable category are the only orange. Keep
> `chartAccessibility.test.ts` passing.

**8. Quick add**
> Implement README section 4, Quick add, against `QuickAdd.dc.html` in
> `QuickAddSheet`, `AmountKeypad`, `QuickAddCategories`. Picked chip and CTA
> are orange with white labels. Keep the draft, haptics and swipe-to-close
> behaviour and their tests.

**9. Verify**
> Run lint, test, typecheck, build, format:check and knip. Screenshot every
> redesigned screen at 390x844 light, side by side with the mockups, and list
> any difference in spacing, type size, colour or order. Check dark and
> Barbie themes still render without broken contrast. Summarise what changed
> per phase for the PR description.
