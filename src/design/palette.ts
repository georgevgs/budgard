/**
 * Tier 1 — primitives.
 *
 * Raw colour values with no meaning attached. Nothing in the app may read
 * these directly: components consume Tailwind classes, which resolve to the
 * semantic tokens in `tokens.ts`, which are the only things allowed to name a
 * primitive. That one rule is what makes a colour change a one-line edit.
 *
 * Values are stored as bare HSL triples ("H S% L%") because every consumer
 * wraps them in `hsl(... / <alpha>)` — keeping the alpha slot free is what
 * lets `bg-primary/10` work at all. The exception is `dataColors`, which is
 * hex because those values are written to the database.
 */

export type Hsl = string;

/**
 * A hue in its three jobs. Splitting them is what lets the palette be neon at
 * all — see the note on `accent` below.
 *
 *   solid      the filled surface on the LIGHT canvas.
 *   solidDark  the same fill on the dark canvas, where it can run hotter.
 *   ink        the same hue at a depth that can be READ as text on the canvas.
 *   on         the label that rides on top of the fill, at any size.
 *   onDark     the same label on `solidDark`, which is usually `on` again.
 */
export type Swatch = {
  /** Filled surfaces, light theme. Capped by the white canvas. */
  solid: Hsl;
  /** Filled surfaces, dark theme. Full neon — near-black gives it room. */
  solidDark: Hsl;
  /** Text and icons on the light canvas. */
  ink: Hsl;
  /** Text and icons on the dark canvas. */
  inkDark: Hsl;
  /**
   * Label riding on the fill.
   *
   * White wherever white survives — white on saturated colour is the read
   * every drinks can and every finance app trains people on, it is what makes
   * Fanta orange look like Fanta orange, and it is a deliberate product call
   * that a dark label would undo. It is priced honestly: see `accent`.
   *
   * The exception is the yellow-green band. White on `#bbff00` measures
   * 1.2:1 — that is not a relaxed standard, it is an invisible label — so
   * gold, lime and mint carry the app's own near-black instead, which is
   * also what makes those three able to go full neon.
   *
   * This is the label AT EVERY SIZE, the bento slab included. There used to be
   * a fourth role, `deep`, holding a darkened hue at 4.5:1 for the slab alone,
   * on the reasoning that a 3.5rem amount is read rather than glanced. It was
   * dropped: on the app's own orange it produced a near-black caption stamped
   * on a coloured box, which reads as a mistake rather than as a brand. White
   * on the orange is what the brand looks like, so the slab carries white and
   * earns its legibility with weight and size instead of with depth — see
   * `.tile-slab` and `.type-slab` in index.css.
   */
  on: Hsl;
  /**
   * Label riding on `solidDark`. The same as `on` for every hue but income:
   * light mode takes income down to a green white can sit on, dark mode keeps
   * the brighter neon fill, and white on that measures 1.6:1.
   */
  onDark: Hsl;
};

/**
 * Greys, with the hue and the saturation taken out. The light theme's
 * canvas, surfaces and rules.
 *
 * Dead neutral on purpose. These used to be warm greys sitting under a cream
 * canvas, which made the whole app read as tinted before a single piece of
 * content had loaded. Any hue left in this ramp would show up as a cast across
 * every screen rather than as warmth. Colour in this app is a signal, the
 * ground it sits on is not allowed to be one.
 *
 *   0    every panel: tiles, cards, sheets, the dock's glass
 *   25   the object tile inside a white panel, one step off it
 *   30   the page. See the note under `30` below
 *   50   the quiet pill inside a white panel
 *   75   filled-but-quiet on the page: secondary buttons, tracks, skeletons
 *   100  the hover step above that
 *   200  the hairline
 *   500  muted text, held to 4.5:1 on the page by `tokens.test.ts`
 *   900  body text
 *
 * `200` is set darker than a hairline strictly needs, and that is on purpose:
 * roughly a hundred call sites draw an INNER rule as `border-border/40` or
 * `/50` to sit a step below a panel. At 83% the whole ladder still lands
 * somewhere visible, `/40` at #ededed, `/50` at #e9e9e9, full strength at
 * #d4d4d4. Lightening this token quietly deletes a hundred dividers.
 */
export const neutral = {
  0: '0 0% 100%',
  25: '0 0% 96.5%',
  /**
   * The page. Light grey, with the panels on it white.
   *
   * This is the iOS grouped list and the Airbnb card read: the page steps back
   * and every module is a white object lifted off it by a soft grey shadow.
   * It replaced a white page with panels 3.5% darker than it, which read as
   * shapes cut into the page rather than things resting on it. Still dead
   * achromatic, so the grey costs the app no colour.
   */
  30: '0 0% 96%',
  50: '0 0% 94%',
  /**
   * A quiet fill has to sit below the page to read on it. `50` did when the
   * page was white, on a 96% page it all but vanishes, so the secondary
   * buttons, segmented tracks and skeleton blocks on the page take this step.
   */
  75: '0 0% 92%',
  100: '0 0% 90%',
  200: '0 0% 83%',
  /**
   * `--input` only. A decorative rule can sit below 3:1 — WCAG 1.4.11 exempts
   * anything that doesn't carry meaning — but a form field's own boundary is
   * the thing that tells someone where to tap, so it is held to the
   * non-text-contrast floor (`AA_LARGE` in `tokens.test.ts`) on purpose. `200`
   * measures 1.49:1 against the white card and stays exactly where it is for
   * every OTHER hairline; this step exists so the one boundary that has to
   * read as a control can clear 3:1 without dragging the other hundred call
   * sites along with it. 57% clears it at 3.14:1, with room for rounding.
   */
  300: '0 0% 57%',
  500: '0 0% 42%',
  700: '0 0% 15%',
  800: '0 0% 11%',
  900: '0 0% 9%',
} as const;

/**
 * Near-blacks, same treatment — the dark theme's canvas and surfaces.
 *
 * Mirrors the light ramp rather than inverting it loosely: `950` is both the
 * page and the card, and `600` is the hairline that separates them, so the
 * two themes are the same system seen from opposite ends instead of two
 * different ideas about depth.
 *
 *   950  the canvas AND every card on it
 *   900  the one surface allowed to sit above the page: the dock capsule
 *   800  filled-but-quiet: secondary buttons, skeleton blocks
 *   700  the hover step above that
 *   600  the hairline — separate from 700 so a rule and a hover fill can be
 *        tuned independently, which they cannot on a near-black page
 *   300  muted text
 *   50   body text
 */
export const ink = {
  950: '0 0% 6%',
  900: '0 0% 10%',
  800: '0 0% 15%',
  700: '0 0% 20%',
  600: '0 0% 27%',
  /** `--input` only, dark theme — the mirror of `neutral[300]` above. `600`
   *  measures 1.99:1 against the near-black card; `400` clears 3:1, at
   *  3.21:1 with room for rounding. */
  400: '0 0% 39%',
  300: '0 0% 68%',
  50: '0 0% 96%',
} as const;

/**
 * Accent hues, each at the most saturated value its role allows.
 *
 * Every value here is pinned by a test in `tokens.test.ts`, which is worth
 * knowing before nudging one:
 *
 *   `on` on the fill                >= 2.3    WCAG 2 (see below, a deliberate bar)
 *   `ink`/`inkDark` on the canvas   >= Lc 50  APCA (links, amounts, eyebrow labels)
 *   `solid` on the light canvas     >= 2.0    (a fill that reads as a shape)
 *   `solidDark` on the dark canvas  >= 3.0
 *
 * WHY THE FIRST BAR IS 2.3 AND NOT 4.5. `--primary` is Fanta's own orange,
 * `#ff8300`, and Fanta's own can puts a white wordmark on it. WCAG 2 rates
 * that pairing 2.47:1 and near-black on it 7.5:1. APCA, which models how a
 * light label on a mid-tone fill is actually seen, rates them Lc 53 and Lc 55:
 * perceptually equal. The owner reads the white version better, so white it
 * is, at every mode, on the condition that white text on the orange is
 * 16px / 650 or larger and a figure on it is 24px or larger. Holding white to
 * 4.5:1 instead forces any hue down to the muddy mid-tone band this palette
 * exists to escape, the reason an earlier orange came out `#e67700`.
 *
 * WHY THE INK BAR IS APCA. One hue per colour: green and red are a single
 * value for fill and text, with white on the fill, rather than a fill plus a
 * darker `-ink` twin picked only to pass WCAG 2. The green that carries white
 * measures 2.8:1 as text on the page under WCAG 2, which would push it back
 * to two greens. APCA puts it at Lc 51, readable at the sizes and weights the
 * app sets amounts in, so the ink tokens are held to Lc 50 instead.
 *
 * WHY `solid` AND `solidDark` DIFFER. The canvas caps the fill, not the label.
 * White leaves a bright hue nowhere to sit, so light mode takes each colour to
 * the brightest value that still reads as a shape on it; near-black leaves all
 * the room in the world, so dark mode runs the same hue at full neon. Dark
 * mode is where this palette is loudest, and that is the correct place for
 * neon to be loudest.
 */
export const accent = {
  /** Fanta US, `#ff8300`, to the hue. The brand, and the default accent. */
  orange: {
    solid: '30.8 100% 50%',
    solidDark: '31 100% 52%',
    ink: '25 100% 33%',
    inkDark: '33 100% 62%',
    on: neutral[0],
    onDark: neutral[0],
  },
  /** Hot coral, the Monzo note — a red that reads as warm rather than alarming. */
  coral: {
    solid: '8 100% 62%',
    solidDark: '8 100% 64%',
    ink: '357 90% 42%',
    inkDark: '8 100% 70%',
    on: neutral[0],
    onDark: neutral[0],
  },
  /** Gold, lime and mint are the yellow-green band: they take the near-black
   *  label, which is exactly what buys them the room to be this bright. */
  amber: {
    solid: '44 100% 43%',
    solidDark: '44 100% 52%',
    ink: '36 100% 29%',
    inkDark: '44 100% 58%',
    on: neutral[900],
    onDark: neutral[900],
  },
  /** 37% rather than 38% so the fill still reads as a shape on the grey
   *  page, at 2.06:1 against the 2.0 floor. */
  lime: {
    solid: '76 100% 37%',
    solidDark: '76 100% 52%',
    ink: '82 100% 24%',
    inkDark: '76 100% 55%',
    on: neutral[900],
    onDark: neutral[900],
  },
  emerald: {
    solid: '158 100% 38%',
    solidDark: '158 100% 48%',
    ink: '163 100% 25%',
    inkDark: '158 100% 50%',
    on: neutral[900],
    onDark: neutral[900],
  },
  sky: {
    solid: '199 100% 50%',
    solidDark: '199 100% 52%',
    ink: '204 100% 31%',
    inkDark: '199 100% 60%',
    on: neutral[0],
    onDark: neutral[0],
  },
  violet: {
    solid: '262 100% 60%',
    solidDark: '264 100% 64%',
    ink: '262 90% 50%',
    inkDark: '264 100% 78%',
    on: neutral[0],
    onDark: neutral[0],
  },
  indigo: {
    solid: '236 100% 62%',
    solidDark: '236 100% 66%',
    ink: '236 90% 50%',
    inkDark: '236 100% 78%',
    on: neutral[0],
    onDark: neutral[0],
  },
  /** Barbie's own pink. Not in the accent picker — the theme owns it. */
  pink: {
    solid: '330 100% 62%',
    solidDark: '330 100% 64%',
    ink: '333 90% 43%',
    inkDark: '330 100% 74%',
    on: neutral[0],
    onDark: neutral[0],
  },
} as const;

/**
 * Status hues. Money-in green, caution gold, neutral-information blue, red.
 *
 * Same shape as the accents. On the light canvas green and red are ONE value
 * each, fill and ink alike, with white riding the fill: `#00a862` for money
 * in and `#d92d20` for danger. A second, darker green existed only to pass
 * WCAG 2 as text, and two greens for one meaning is the duplicate this
 * palette drops. See the note on `accent` for why APCA is the bar for ink.
 *
 * Dark mode keeps its brighter values, so income takes the near-black label
 * there through `onDark`. Warning still sits in the yellow-green band and
 * takes the near-black label in both themes.
 */
export const status = {
  income: {
    solid: '155 100% 33%',
    solidDark: '158 100% 46%',
    ink: '155 100% 33%',
    inkDark: '158 100% 50%',
    on: neutral[0],
    onDark: neutral[900],
  },
  warning: {
    solid: '44 100% 43%',
    solidDark: '44 100% 52%',
    ink: '32 100% 30%',
    inkDark: '42 100% 58%',
    on: neutral[900],
    onDark: neutral[900],
  },
  info: {
    solid: '199 100% 50%',
    solidDark: '199 100% 52%',
    ink: '207 100% 34%',
    inkDark: '199 100% 62%',
    on: neutral[0],
    onDark: neutral[0],
  },
  /** One red for fill and text, 4.8:1 with white on it and as text on
   *  white. Spent on delete and danger only. `inkDark` sits at 72% so it
   *  clears Lc 50 on the near-black page. */
  danger: {
    solid: '4 74% 49%',
    solidDark: '4 100% 62%',
    ink: '4 74% 49%',
    inkDark: '4 100% 72%',
    on: neutral[0],
    onDark: neutral[0],
  },
} as const;

/** Barbie's own bubblegum canvas — it is a themed skin, not a tint. */
export const barbie = {
  canvas: '326 100% 97%',
  ink: '288 60% 12%',
  secondary: '286 100% 94%',
  secondaryInk: '284 70% 30%',
  muted: '320 80% 93%',
  mutedInk: '308 32% 40%',
  mint: '172 100% 88%',
  mintInk: '178 90% 16%',
  rule: '318 80% 86%',
  /** `--input` only — same hue as `rule`, taken dark enough to clear 3:1
   *  against the white card instead of the tinted canvas. */
  inputRule: '318 70% 56%',
  glass: '326 100% 98%',
  glassDrop: '328 85% 45%',
} as const;

/**
 * How far a raised control reads off the page. Multiplied into the alpha of
 * the plain black drop shadow behind the FAB and the pricing card.
 *
 * There is no coloured bloom any more. A bloom is lighting, and lighting a
 * white page in the accent hue is exactly the tint this palette exists to
 * avoid — so depth is carried by grey and the hue is spent only on the shape
 * throwing it. Dark carries more alpha because a black shadow on a near-black
 * page has to work much harder to be seen at all.
 */
export const lift = {
  light: '0.1',
  dark: '0.6',
  barbie: '0.14',
} as const;

/**
 * Swatches offered when the USER picks a colour — categories, tags, goals,
 * debts and accounts. Hex rather than HSL because these are written to the
 * database and read back by anything that renders a dot.
 *
 * Kept here, with the rest of the palette, because five separate copies of
 * this list had drifted apart across the app: the category picker offered
 * colours the tag picker never cycled, the onboarding presets used a sixth
 * set, and the confetti fired in a seventh that matched none of them.
 *
 * Named rather than a bare array so a form's default swatch can be a
 * reference (`swatch.violet`) instead of yet another loose hex literal.
 */
export const swatch = {
  red: '#ff3b30',
  flame: '#ff6b35',
  /** The brand, as a data colour. */
  orange: '#ff8300',
  amber: '#ffa300',
  gold: '#ffc700',
  citron: '#ffe600',
  lime: '#c8f000',
  spring: '#8de000',
  green: '#3ddb4f',
  mint: '#00d97e',
  aqua: '#00debb',
  cyan: '#00d5f0',
  sky: '#00b0ff',
  azure: '#3d8bff',
  indigo: '#4d5eff',
  violet: '#7c4dff',
  purple: '#a855f7',
  magenta: '#d946ef',
  pink: '#ff3da6',
  rose: '#ff5c8a',
  peach: '#ff8e5e',
  teal: '#00a896',
  steel: '#8892b0',
  slate: '#39415c',
} as const;

/** The picker grid, ordered by hue so it reads as a spectrum. */
export const dataColors = Object.values(swatch);

/** Income categories start from the money-in end of the ramp. */
export const incomeColors = [
  swatch.mint,
  swatch.green,
  swatch.spring,
  swatch.aqua,
  swatch.cyan,
  swatch.teal,
] as const;

/** Fired on a reached goal or a cleared debt — the brightest of the ramp. */
export const celebrationColors = [
  swatch.orange,
  swatch.pink,
  swatch.mint,
  swatch.sky,
  swatch.violet,
  swatch.citron,
] as const;
