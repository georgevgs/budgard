/**
 * Tier 2 — semantic tokens. THE source of truth for every colour in Budgard.
 *
 * Edit a value here and it reaches all five places it has to land, because
 * they are all derived from this file rather than kept in step by hand:
 *   1. `src/design/tokens.generated.css` — the CSS custom properties
 *   2. the pre-paint theme script inlined into `index.html`
 *   3. the CSP sha256 in `netlify.toml` that allows that script
 *   4. `public/manifest.json`'s theme colour
 *   5. `useAccentColor` at runtime
 * The Vite plugin in `plugins/designTokens.ts` writes 1–4; `tokens.test.ts`
 * fails if any of them has drifted. Never hand-edit the generated CSS.
 *
 * Components never name a primitive and never name a hue — they use Tailwind
 * classes over these tokens (`bg-primary`, `text-income-ink`, `border-border`),
 * so a rethemed app is a rethemed file, not a sweep.
 *
 * ─── The three-role rule ─────────────────────────────────────────────────
 * Every branded colour exists as three tokens, and picking the wrong one is
 * the only way to write an illegible screen:
 *
 *   --x               the FILL. Neon. Goes behind something.   `bg-primary`
 *   --x-foreground    the label riding ON that fill.           `text-primary-foreground`
 *   --x-ink           the same hue, deep enough to BE text     `text-primary-ink`
 *                     directly on the page canvas.
 *
 * `bg-primary` + `text-primary-foreground` are a pair and travel together.
 * `text-primary-ink` stands alone on the canvas. A bare `text-primary` is
 * always a bug — it paints neon on the page background — and `tokens.test.ts`
 * greps for it so it cannot reach main.
 *
 * There were four. `--x-deep` held a darkened hue for the bento slab alone,
 * so a 3.5rem amount could clear 4.5:1 on its own fill; on the app's own
 * orange that resolved to a near-black caption stamped on a coloured box,
 * which reads as a mistake rather than as a brand. The slab now carries
 * `--x-foreground` like every other filled thing — white on the orange, the
 * drinks-can read the whole palette is built around — and buys back its
 * legibility with weight and size rather than with depth. See `.tile-slab`
 * and the `.type-*` scale in index.css.
 */

import {
  accent,
  barbie,
  ink,
  lift,
  neutral,
  status,
  type Hsl,
  type Swatch,
} from './palette.ts';

export type ThemeName = 'light' | 'dark' | 'barbie';

export type TokenMap = Record<string, string>;

export type ThemeDefinition = {
  name: ThemeName;
  /** Selector the theme's tokens are written under. */
  selector: string;
  tokens: TokenMap;
};

/**
 * Theme-independent tokens. Geometry, not colour — these belong to the app
 * chrome, and everything pinned to an edge of the screen anchors to them so a
 * bar can be resized in one place.
 *
 * `--dock-inset` is the ONLY bottom padding a page should carry; routes adding
 * their own stack the two into dead space at the end of the list.
 */
export const BASE_TOKENS: TokenMap = {
  // The two self-hosted variable faces (see src/design/fonts.css for why
  // these two and not the obvious rounded ones). Declared as tokens so the
  // family names live in one place: index.css reads them, and a swap is a
  // one-line edit here rather than a grep across every component.
  '--font-display':
    "'Commissioner', ui-rounded, 'SF Pro Rounded', system-ui, sans-serif",
  '--font-sans':
    "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  // Chrome above the content, which the bento redesign took to nothing: every
  // screen now draws its own header and it scrolls away with the page. Kept as
  // a token rather than deleted because the things that pin below the chrome —
  // the Activity feed's day dividers, the pull-to-refresh indicator — should
  // go on reading the height from one place if a bar ever comes back.
  '--header-height': '0rem',
  // The dock is set in px, not rem. On iOS the root rem follows Dynamic Type,
  // and iOS itself never grows a tab bar with the text size, a rem dock grew
  // until it covered the screen it was meant to navigate.
  '--dock-bottom': 'calc(env(safe-area-inset-bottom) + 12px)',
  '--dock-height': '64px',
  '--dock-clearance': 'calc(var(--dock-bottom) + var(--dock-height))',
  // The 64px add button plus the 10px gap between it and the capsule.
  '--dock-action-slot': '74px',
  // Phone-first: 16px from each edge. Past 480px the dock stops stretching
  // and centres instead, so it never spans a tablet window.
  '--dock-max-width': '480px',
  '--dock-edge':
    'max(16px, env(safe-area-inset-left), env(safe-area-inset-right), calc((100% - var(--dock-max-width)) / 2))',
  '--dock-inset': 'calc(var(--dock-clearance) + 8px)',
  // Modal context should remain recognisable instead of being almost erased.
  // The colour is themed below; this shared alpha keeps routine dialogs calm
  // and prevents nested confirmations from compounding into a black screen.
  '--modal-scrim-opacity': '0.48',
  // Barbie's pink, shown on the theme button while some OTHER theme is on —
  // the only spot in the app that needs a theme's colour outside that theme.
  '--barbie-swatch': accent.pink.solid,
};

/**
 * Light. A light grey page and white panels lifted off it by a soft grey
 * shadow, the iOS grouped style. No hairline round a panel and no tint in the
 * grey: the page steps back and the content is what carries colour.
 */
const light: TokenMap = {
  '--background': neutral[30],
  '--foreground': neutral[900],
  '--card': neutral[0],
  '--card-foreground': neutral[900],
  '--popover': neutral[0],
  '--popover-foreground': neutral[900],
  '--modal-scrim': neutral[900],
  '--primary': accent.orange.solid,
  '--primary-foreground': accent.orange.on,
  '--primary-ink': accent.orange.ink,
  '--secondary': neutral[75],
  '--secondary-foreground': neutral[700],
  '--muted': neutral[75],
  '--muted-foreground': neutral[500],
  '--accent': neutral[100],
  '--accent-foreground': neutral[800],
  '--destructive': status.danger.solid,
  '--destructive-foreground': status.danger.on,
  '--destructive-ink': status.danger.ink,
  '--tile': neutral[0],
  // No rim by default. The white panel and its shadow separate it from the
  // grey page. The high-contrast themes below bring the rim back.
  '--tile-ring': '0 0% 7% / 0',
  // The small tile a 3D object sits on: one step off the white panel it is
  // in, so the object reads as an app icon set into the row, not a sticker.
  '--object-tile': neutral[25],
  '--border': neutral[200],
  // A decorative rule can sit below 3:1; a field boundary can't — see the
  // note on `neutral[300]` in palette.ts.
  '--input': neutral[300],
  // The focus ring is the ink, never the fill: a ring has to clear 3:1 against
  // the canvas it is drawn on, which is exactly what the ink guarantees.
  '--ring': accent.orange.ink,
  '--income': status.income.solid,
  '--income-foreground': status.income.on,
  '--income-ink': status.income.ink,
  '--warning': status.warning.solid,
  '--warning-foreground': status.warning.on,
  '--warning-ink': status.warning.ink,
  '--info': status.info.solid,
  '--info-foreground': status.info.on,
  '--info-ink': status.info.ink,
  '--radius': '1rem',
  '--surface-ring': '1',
  // Alpha on the neutral drop shadow under a raised control. See `.lift` in
  // index.css — grey, never the accent.
  '--lift-strength': lift.light,
  // Alpha on the soft grey shadow under a white panel. See `.tile` in
  // index.css.
  '--panel-shadow-strength': '0.04',
  // Highlight sweeping across skeleton placeholders — light catching the
  // surface. White in every theme, far more transparent on dark where the
  // muted block already sits close to black.
  '--skeleton-sheen': '0 0% 100% / 0.75',
  // Liquid glass. WebKit cannot refract (SVG filters are barred from
  // backdrop-filter), so the read is built from translucency, a lit rim and
  // real elevation. Tuned per theme.
  '--glass-bg': neutral[0],
  // White at 68% over the grey page, with a lit white rim along the top: on a
  // grey ground the rim finally has something to read against. The sheen
  // stays off, and the shadow is plain black rather than warm brown.
  '--glass-alpha': '0.68',
  '--glass-sheen': '0',
  '--glass-rim': '0 0% 100% / 0.95',
  '--glass-drop': '0 0% 0% / 0.1',
};

/** Dark — the light theme read from the other end. Page and card are again the
 *  same tone with a rule between them, and the blacks carry no tint. The neon
 *  has somewhere to fall off into here, so every fill runs a step brighter
 *  than it can on the light canvas. */
const dark: TokenMap = {
  '--background': ink[950],
  '--foreground': ink[50],
  '--card': ink[950],
  '--card-foreground': ink[50],
  '--popover': ink[950],
  '--popover-foreground': ink[50],
  '--modal-scrim': ink[950],
  '--primary': accent.orange.solidDark,
  '--primary-foreground': accent.orange.on,
  '--primary-ink': accent.orange.inkDark,
  '--secondary': ink[800],
  '--secondary-foreground': ink[50],
  '--muted': ink[800],
  '--muted-foreground': ink[300],
  '--accent': ink[700],
  '--accent-foreground': ink[50],
  '--destructive': status.danger.solidDark,
  '--destructive-foreground': status.danger.on,
  '--destructive-ink': status.danger.inkDark,
  // The tile steps UP off a near-black page where light mode steps down off a
  // white one — same 2-4% separation, read from the other end. 900 is already
  // the dock capsule's ground, so the two surfaces that sit above the page
  // agree with each other.
  '--tile': ink[900],
  '--tile-ring': '0 0% 100% / 0',
  '--object-tile': ink[800],
  '--border': ink[600],
  '--input': ink[400],
  '--ring': accent.orange.inkDark,
  '--income': status.income.solidDark,
  '--income-foreground': status.income.onDark,
  '--income-ink': status.income.inkDark,
  '--warning': status.warning.solidDark,
  '--warning-foreground': status.warning.on,
  '--warning-ink': status.warning.inkDark,
  '--info': status.info.solidDark,
  '--info-foreground': status.info.on,
  '--info-ink': status.info.inkDark,
  '--surface-ring': '1',
  '--lift-strength': lift.dark,
  '--panel-shadow-strength': '0',
  '--skeleton-sheen': '0 0% 100% / 0.07',
  // The one surface allowed to sit above the page tone: the dock capsule has
  // content sliding under it, so it needs a ground of its own.
  '--glass-bg': ink[900],
  '--glass-alpha': '0.78',
  '--glass-sheen': '0.06',
  '--glass-rim': '0 0% 100% / 0.1',
  '--glass-drop': '0 0% 0% / 0.5',
};

/** Barbie — a full skin with its own fixed palette; the accent picker hides. */
const barbieTheme: TokenMap = {
  '--background': barbie.canvas,
  '--foreground': barbie.ink,
  '--card': neutral[0],
  '--card-foreground': barbie.ink,
  '--popover': neutral[0],
  '--popover-foreground': barbie.ink,
  '--modal-scrim': barbie.ink,
  '--primary': accent.pink.solid,
  '--primary-foreground': accent.pink.on,
  '--primary-ink': accent.pink.ink,
  '--secondary': barbie.secondary,
  '--secondary-foreground': barbie.secondaryInk,
  '--muted': barbie.muted,
  '--muted-foreground': barbie.mutedInk,
  '--accent': barbie.mint,
  '--accent-foreground': barbie.mintInk,
  '--destructive': status.danger.solid,
  '--destructive-foreground': status.danger.on,
  '--destructive-ink': status.danger.ink,
  // Barbie's page is already tinted, so a tile that stepped off it again would
  // be a second wash. Here the tile is the plain white card the theme already
  // uses, and the rim does the separating — the light theme's recipe inverted.
  '--tile': neutral[0],
  '--tile-ring': `${barbie.rule} / 0.5`,
  '--object-tile': neutral[0],
  '--border': barbie.rule,
  '--input': barbie.inputRule,
  '--ring': accent.pink.ink,
  '--income': status.income.solid,
  '--income-foreground': status.income.on,
  '--income-ink': status.income.ink,
  '--warning': status.warning.solid,
  '--warning-foreground': status.warning.on,
  '--warning-ink': status.warning.ink,
  '--info': status.info.solid,
  '--info-foreground': status.info.on,
  '--info-ink': status.info.ink,
  '--radius': '1.25rem',
  '--surface-ring': '0.45',
  '--lift-strength': lift.barbie,
  '--glass-bg': barbie.glass,
  '--glass-alpha': '0.7',
  '--glass-sheen': '0.46',
  '--glass-rim': '0 0% 100% / 0.8',
  '--glass-drop': `${barbie.glassDrop} / 0.25`,
};

/**
 * Light first: it carries every token, and the other two override only what
 * they change. A token added to light but forgotten in dark therefore
 * inherits rather than resolving to nothing.
 */
export const THEMES: ThemeDefinition[] = [
  { name: 'light', selector: ':root', tokens: light },
  { name: 'dark', selector: '.dark', tokens: dark },
  { name: 'barbie', selector: "[data-theme='barbie']", tokens: barbieTheme },
];

/**
 * Increase Contrast strengthens the supporting greys, rules and material
 * edges so the whole interface answers the system setting. It leaves the
 * brand orange alone in light and dark: white on it is already perceptually
 * equal to near-black (APCA Lc 53 against 55), so a deeper fill would only
 * make it a different orange. The foreground never flips to black.
 */
export const HIGH_CONTRAST_THEMES: ThemeDefinition[] = [
  {
    name: 'light',
    selector: ':root',
    tokens: {
      '--destructive': status.danger.ink,
      '--destructive-foreground': status.danger.on,
      '--info': status.info.ink,
      '--info-foreground': status.info.on,
      '--muted-foreground': neutral[700],
      '--tile-ring': '0 0% 7% / 0.22',
      '--border': neutral[500],
      '--input': neutral[500],
      '--glass-alpha': '0.98',
    },
  },
  {
    name: 'dark',
    selector: '.dark',
    tokens: {
      '--destructive': status.danger.ink,
      '--destructive-foreground': status.danger.on,
      '--info': status.info.ink,
      '--info-foreground': status.info.on,
      '--muted-foreground': ink[50],
      '--tile-ring': '0 0% 100% / 0.22',
      '--border': ink[300],
      '--input': ink[300],
      '--glass-alpha': '0.98',
    },
  },
  {
    name: 'barbie',
    selector: "[data-theme='barbie']",
    tokens: {
      '--primary': accent.pink.ink,
      '--primary-foreground': accent.pink.on,
      '--destructive': status.danger.ink,
      '--destructive-foreground': status.danger.on,
      '--info': status.info.ink,
      '--info-foreground': status.info.on,
      '--muted-foreground': barbie.ink,
      '--tile-ring': `${barbie.rule} / 0.9`,
      '--border': barbie.mutedInk,
      '--input': barbie.mutedInk,
      '--glass-alpha': '0.98',
    },
  },
];

export type AccentColorKey =
  | 'sunset'
  | 'coral'
  | 'gold'
  | 'lime'
  | 'mint'
  | 'ocean'
  | 'lavender'
  | 'electric';

export type AccentColor = {
  key: AccentColorKey;
  swatch: Swatch;
};

/**
 * User-selectable accents, ordered around the colour wheel so the picker grid
 * reads as a spectrum rather than a bag of colours.
 *
 * Keys are stored in localStorage, so they outlive any renaming of the hue
 * behind them — `sunset` has been the default since before it was Fanta.
 */
export const ACCENTS: AccentColor[] = [
  { key: 'sunset', swatch: accent.orange },
  { key: 'coral', swatch: accent.coral },
  { key: 'gold', swatch: accent.amber },
  { key: 'lime', swatch: accent.lime },
  { key: 'mint', swatch: accent.emerald },
  { key: 'ocean', swatch: accent.sky },
  { key: 'lavender', swatch: accent.violet },
  { key: 'electric', swatch: accent.indigo },
];

export const DEFAULT_ACCENT: AccentColorKey = 'sunset';

/** Properties the accent owns — the full set to set, and to clear for barbie. */
export const ACCENT_PROPERTIES = [
  '--primary',
  '--primary-foreground',
  '--primary-ink',
  '--ring',
] as const;

/**
 * The four values `applyAccentToDocument` and the pre-paint script write, in
 * the order `ACCENT_PROPERTIES` lists them. Kept here so the runtime hook and
 * the inlined script cannot disagree about what an accent means.
 *
 * The label is pinned to the fill it rides on and the ink to the canvas, so
 * both follow the theme. Increase Contrast does not change an accent: the
 * fill is the brand and white stays on it, see `HIGH_CONTRAST_THEMES`.
 */
export const accentValues = (
  swatch: Swatch,
  isDark: boolean,
): [Hsl, Hsl, Hsl, Hsl] => {
  if (isDark) {
    return [swatch.solidDark, swatch.onDark, swatch.inkDark, swatch.inkDark];
  } else {
    return [swatch.solid, swatch.on, swatch.ink, swatch.ink];
  }
};
