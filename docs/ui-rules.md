# UI Rules (Strict)

> **`CLAUDE.md` / `AGENTS.md` in the repo root is the authority.** They are the
> same generated rulebook and every agent loads one of them. This document is
> the expanded form of one of its sections — if the two ever disagree, the
> rulebook wins and this file is the one to fix.

These rules are mandatory when building UI.

---

## Type

The display face is named in exactly one place: the `.type-*` scale in
`src/index.css`. A component never writes `font-display`, and
`src/test/invariants/typeScale.test.ts` fails the build if one does.

| class             | for                                        | size      | weight |
| ----------------- | ------------------------------------------ | --------- | ------ |
| `.type-slab`      | the figure a screen exists to answer       | 4rem      | 800    |
| `.type-figure-xl` | an amount being entered or inspected       | 2.75rem   | 780    |
| `.type-figure-lg` | the headline figure of a section           | 2rem      | 760    |
| `.type-figure`    | a number inside a module                   | 1.625rem  | 780    |
| `.type-figure-sm` | a number inside a row or a small tile      | 1.25rem   | 700    |
| `.type-title`     | a screen's own name (`PageHeader`)         | 2rem      | 800    |
| `.type-heading`   | a section's name                           | 1.25rem   | 750    |
| `.type-wordmark`  | the Budgard logotype                       | 0.9375rem | 700    |
| `.tile-label`     | an eyebrow over a figure (use `TileLabel`) | 0.8125rem | 600    |

Two rules hold it together:

- **Weight carries rank, not just size.** Overriding a class's weight with a
  `font-semibold` flattens the ladder, and a test rejects it. Size may be
  overridden where a screen genuinely needs a different one — the landing hero,
  the transaction hero — and the weight and tracking come along.
- **Tracking is optical and already set.** It tightens as the scale climbs
  (-0.055em at the top, -0.022em at the bottom). Never put a `tracking-[…]`
  next to a `.type-*` class.
- **One ladder on every screen:** the slab figure (64px) over the screen
  title (32px) over a section heading (20px) over a tile figure over a row
  title (15px / 600) over a caption (13px / 500, muted). Cents are
  `.type-fraction`, a size step, never an opacity.
- **Spacing:** a 20px page gutter, 24px from the header to the first module,
  32px between sections, 14px from a section heading to its content, 12px
  between bento tiles, rows padded 12px by 18px inside a panel, 24px between
  day groups in a feed.
- **Eyebrows are sentence case.** A section or module caption is `TileLabel`
  (or `.tile-label`): a grey 13px caption at 600. No `uppercase`, no
  letterspacing, those read as a template.

## Icons

- **3D for things, line for actions.** A thing the user browses, owns or
  logs (a category, a goal, a debt, an account, a planning tool, an empty
  state's subject) is a 3D object: `CategoryIcon` for a category's stored
  emoji, `Emoji3D` for any other, `ObjectTile` to set one on a quiet tile in a
  list. A control that does something (back, menu, add, search, filter,
  edit, delete, close, chevrons, the tab bar, the keypad) stays a lucide line
  icon. Airbnb's 2025 app splits its icons the same way.
- The objects are Microsoft's Fluent 3D emoji (MIT), as 128px WebP in
  `src/assets/emoji3d/`, mapped in `src/constants/emoji3d.ts`. A new object is
  a new file there plus one line in the map.
- A 3D object carries its own colour, so its tile carries none: `.object-tile`
  is white on the grey page and one grey step off the white inside a panel
  (`--object-tile`), like an app icon set into the row. A neon tile under a
  cartoon object reads as a toy, not a finance app. The category's own colour
  lives in charts, dots and chips.

---

## Layout

- Group related elements using spacing or containers
- Do not mix unrelated actions in the same section
- Use vertical flow for readability
- Avoid dense layouts — prefer whitespace
- There is no app bar. Every screen draws its own header via `PageHeader`,
  which decides the back button from the route — a screen cannot ship without
  a way out by forgetting to pass one. The one strip under
  the status bar (`body::before` in `index.css`) is the page colour fading to
  nothing, so content fades out under the clock. A frosted band there washed
  the date out up to a hard line.
- Mobile dialogs are bottom sheets and use their handle or draggable header to
  swipe closed. The shared top-right close button is hidden below `sm` and
  remains visible on desktop, where drag dismissal is disabled. A committed
  swipe continues from the finger's release position; the sheet stays opaque
  while it exits and the backdrop owns the fade.
- Today and Trends are bento grids: `BentoGrid` + `BentoTile`, two columns,
  one full-span slab, half tiles under it. Tones are `plain` / `slab` / `ink` /
  `ghost` / `bare` — at most one `ink` and one `slab` per screen.
- Today's grid is the user's: order and visibility live in `useTodayLayout`
  (localStorage for the instant/offline copy, synchronized through the
  owner-scoped `user_ui_preferences` row). A tile with nothing to say returns
  `null` and gives its cell back.

---

## Actions

- Each screen must have **one clear primary action**
- Primary buttons must be visually consistent across the app
- Do not place destructive actions next to primary actions
- Secondary actions must be visually de-emphasized

---

## Feedback

Every user action must provide feedback:

- Loading → spinner, skeleton, or disabled state
- Success → visible confirmation (UI update or message)
- Error → clear, human-readable message

---

## Forms

- Must have inline validation
- Do not rely only on toasts for errors
- Disable submit when invalid
- Show field-level error messages

---

## Lists & Content

- Lists must be vertically aligned and scannable
- Important information must appear first
- Avoid visual noise

---

## Consistency

- Same action = same style everywhere
- Same component = same behavior everywhere
- Do not introduce new UI patterns without reason

---

## Colour

- Every colour comes from `src/design/tokens.ts`. Use `bg-primary` /
  `text-income`; never a raw hue.
- The page is a 96% grey and a panel is white with a soft grey shadow and no
  hairline, the iOS grouped style: use `.surface-card` for a single panel,
  `.tile` for a module of the bento grid. Both resolve to the same white
  `--tile`. `--tile-ring` is transparent outside the high-contrast themes.
- A feed sits on the page: rows under a day heading, not a card per day.
- Links such as "View all" and "Manage" are muted text with no trailing
  arrow.
- Orange means three things only: the screen's answer (the slab, Plan's
  gauge), the primary action (the + and a sheet's CTA) and selection (a
  picked chip, the selected chart bar, the part of a composition the user can
  act on). Never a warning, never a progress ring, never text on the page.
- No ambient colour: no washes, no coloured glow, no tinted section bands.
  Depth is `.lift` (grey shadow). The source design put an orange bloom under
  the Today slab and the FAB; that is the one thing from it we did not take.
- One large orange fill per screen. Greys stay achromatic.
- The slab is the brand fill in every state. Over budget is carried by the
  label and the figure, not by a second hue: the eyebrow is promoted to
  `.tile-badge` (inverted out of the fill — `--foreground` carrying
  `--background`, so it flips correctly in both themes) and the figure shows
  the size of the overspend rather than a signed balance. See
  `SafeToSpendTile`.
- A status token is not a categorical colour. `--info`, `--warning`,
  `--income` and `--destructive` mean information, caution, money in and
  danger; using them to tell chart slices apart hands a generic palette
  semantic names it does not honour, and the card ends up with one hue meaning
  two things. `FiftyThirtyTwentyRing` is the worked example: needs take
  `--foreground` (the unavoidable bulk), wants take `--primary` (the share you
  can actually move), savings take `--income` (money kept — the one place the
  token means what it says), and the status labels below separate by weight
  instead of by a fourth and fifth hue.
- A fill's label is whatever `text-x-foreground` resolves to, never a
  hand-picked colour. One hue per colour, white on every fill: green and red
  are a single value each for fill and text, with no darker twin chosen only
  to pass WCAG 2. The yellow-green band (gold, lime, mint, warning) resolves
  to the app's near-black, and that is measured rather than chosen:

  | fill                         | white  | near-black  |
  | ---------------------------- | ------ | ----------- |
  | `--income` light `#00a862`   | 3.09:1 | 5.81:1      |
  | `--destructive` `#d92d20`    | 4.82:1 | 3.72:1      |
  | `--income` dark `#00eb95`    | 1.58:1 | **11.33:1** |
  | `--warning` light `#dba100`  | 2.31:1 | **7.78:1**  |
  | lime dark `#beff0a`          | 1.20:1 | **14.94:1** |

  Light green and red take white. Dark green, warning and lime take
  near-black, where white is not a bolder choice but an unreadable one.
  `tokens.test.ts` holds every pairing at 2.3:1 minimum, and every ink token
  at APCA Lc 50 on the page: the light green is 2.8:1 as text under WCAG 2
  and Lc 51 under APCA.

- Everything riding an accent fill is `text-primary-foreground`, at every
  size and in every mode, Increase Contrast included. On the brand orange that
  is white: APCA rates it Lc 53 against near-black's Lc 55, perceptually equal
  whatever WCAG 2's 2.47:1 says, and the owner reads the white better. White
  text on the orange is 16px / 650 or larger, a figure 24px or larger. Orange
  is never set as text on the page, captions and links are grey or ink. See
  the role rule in `src/design/tokens.ts`.

See `src/design/palette.ts` for the written reasoning behind each value.

---

## Accessibility (Baseline)

- Buttons must be clearly distinguishable
- Do not rely on color alone for meaning
- Interactive elements must have clear states

---

## Anti-Patterns (Never Do)

- Multiple competing primary actions
- No loading state
- Hidden errors
- Overloaded screens
