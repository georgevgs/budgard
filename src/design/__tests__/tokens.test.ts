import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildInlineHeadScript } from '../../boot/inlineHeadScript';
import {
  AA_LARGE,
  AA_TEXT,
  apcaContrast,
  contrastRatio,
} from '@/design/contrast';
import { buildManifestColors, buildTokensCss, hslToHex } from '../generate';
import { accent, dataColors, neutral, status, type Swatch } from '../palette';
import {
  ACCENTS,
  ACCENT_PROPERTIES,
  HIGH_CONTRAST_THEMES,
  THEMES,
  accentValues,
  type ThemeName,
} from '../tokens';

const ROOT = path.resolve(__dirname, '../../..');

const read = (file: string): string =>
  readFileSync(path.join(ROOT, file), 'utf8');

const tokensFor = (name: ThemeName): Record<string, string> => {
  const theme = THEMES.find((entry) => entry.name === name);

  if (!theme) {
    throw new Error(`No such theme: ${name}`);
  }

  return theme.tokens;
};

// The light theme carries every token; dark and barbie override a subset, so
// resolving a token means falling back to light exactly as the cascade does.
const resolve = (name: ThemeName, token: string): string => {
  const value = tokensFor(name)[token] ?? tokensFor('light')[token];

  if (!value) {
    throw new Error(`No such token: ${token}`);
  }

  return value;
};

const resolveHighContrast = (name: ThemeName, token: string): string => {
  const highContrastTheme = HIGH_CONTRAST_THEMES.find(
    (entry) => entry.name === name,
  );
  const value = highContrastTheme?.tokens[token];

  if (value) {
    return value;
  }

  return resolve(name, token);
};

describe('generated artefacts', () => {
  // These four are the reason the token module exists: each is a copy of the
  // palette living outside the module graph. If one drifts, the app ships a
  // colour nobody chose — or, for the CSP hash, a blank first paint.
  it('tokens.generated.css is what the tokens currently produce', () => {
    expect(read('src/design/tokens.generated.css')).toBe(buildTokensCss());
  });

  it('the netlify CSP allows the exact pre-paint script that gets inlined', () => {
    // Builds inline theme init AND the boot guard as one script, so the hash
    // must cover the composition, not just the theme half.
    const hash = createHash('sha256')
      .update(buildInlineHeadScript())
      .digest('base64');

    expect(read('netlify.toml')).toContain(`'sha256-${hash}'`);
  });

  it('index.html still has the placeholder the script is injected into', () => {
    expect(read('index.html')).toContain('<!--THEME_INIT-->');
  });

  it('the manifest carries the light theme colours', () => {
    const manifest = JSON.parse(read('public/manifest.json')) as Record<
      string,
      string
    >;
    const colors = buildManifestColors();

    expect(manifest.theme_color).toBe(colors.theme_color);
    expect(manifest.background_color).toBe(colors.background_color);
  });

  it('the installed app can rotate with the device', () => {
    const manifest = JSON.parse(read('public/manifest.json')) as Record<
      string,
      string
    >;

    expect(manifest.orientation).toBe('any');
  });

  it('converts HSL to the hex the manifest needs', () => {
    expect(hslToHex('0 0% 100%')).toBe('#ffffff');
    expect(hslToHex('0 0% 0%')).toBe('#000000');
    expect(hslToHex('15 92% 44%')).toBe('#d73d09');
  });
});

describe('contrast', () => {
  const themes: ThemeName[] = ['light', 'dark', 'barbie'];

  // Every filled control in the app puts its foreground token on its colour
  // token. `--primary` is Fanta's own orange and carries Fanta's own white
  // wordmark, 2.47:1 under WCAG 2, so the bar is the drinks can, not AA_TEXT.
  // APCA rates that white Lc 53 and near-black on it Lc 55, the reason the
  // owner kept white (Decision 1 in design/glass/README.md). See the note in
  // palette.ts. White text on the orange is 16px / 650 or larger. The
  // yellow-green hues, where white would land near 1.2:1, carry a near-black
  // label instead.
  //
  // Lowering LABEL_ON_FILL further is not a colour tweak, it is reopening a
  // product decision.
  const LABEL_ON_FILL = 2.3;

  const filled = [
    ['--primary', '--primary-foreground'],
    ['--destructive', '--destructive-foreground'],
    ['--income', '--income-foreground'],
    ['--warning', '--warning-foreground'],
    ['--info', '--info-foreground'],
  ] as const;

  it.each(themes)('%s: filled controls carry legible labels', (theme) => {
    for (const [surface, foreground] of filled) {
      const ratio = contrastRatio(
        resolve(theme, foreground),
        resolve(theme, surface),
      );

      expect(
        ratio,
        `${foreground} on ${surface} in ${theme} is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(LABEL_ON_FILL);
    }
  });

  // Increase Contrast may only strengthen a pairing, never weaken one, and it
  // keeps white on every fill that carries white.
  it.each(themes)(
    '%s: Increase Contrast never weakens a fill label or replaces white',
    (theme) => {
      for (const [surface, foreground] of filled) {
        const standard = contrastRatio(
          resolve(theme, foreground),
          resolve(theme, surface),
        );
        const ratio = contrastRatio(
          resolveHighContrast(theme, foreground),
          resolveHighContrast(theme, surface),
        );

        expect(
          ratio,
          `${foreground} on ${surface} in high-contrast ${theme} is ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(standard);
      }

      expect(resolveHighContrast(theme, '--primary-foreground')).toBe(
        neutral[0],
      );
    },
  );

  // Decision 2 in design/glass/README.md: Increase Contrast no longer deepens
  // the orange. The greys, rules and glass still strengthen.
  it.each(['light', 'dark'] as const)(
    '%s: Increase Contrast leaves the brand fill alone',
    (theme) => {
      expect(resolveHighContrast(theme, '--primary')).toBe(
        resolve(theme, '--primary'),
      );
      expect(resolveHighContrast(theme, '--border')).not.toBe(
        resolve(theme, '--border'),
      );
    },
  );

  // The other half of the three-role rule. Every `-ink` token is drawn AS text
  // straight onto the canvas: links, eyebrow labels, the amount on an income
  // row. Measured with APCA rather than WCAG 2 since Decision 3 in
  // design/glass/README.md: green and red are one value for fill and text,
  // and that green is 2.8:1 under WCAG 2 but Lc 51 under APCA, readable at
  // the sizes and weights amounts are set in. Lc 50 is the floor.
  const inks = [
    '--primary-ink',
    '--destructive-ink',
    '--income-ink',
    '--warning-ink',
    '--info-ink',
  ] as const;

  const INK_ON_CANVAS = 50;

  it.each(themes)('%s: ink tokens can be read on the canvas', (theme) => {
    for (const token of inks) {
      const lightness = Math.abs(
        apcaContrast(resolve(theme, token), resolve(theme, '--background')),
      );

      expect(
        lightness,
        `${token} on the ${theme} canvas is Lc ${lightness.toFixed(1)}`,
      ).toBeGreaterThanOrEqual(INK_ON_CANVAS);
    }
  });

  // A fill still has to read as a shape. Neon on a pale canvas cannot reach
  // 3:1 — that is the physics that forced the ink split in the first place —
  // but below about 2:1 a button stops looking like a button at all, so that
  // is where the floor sits for the light theme. This is the bar that caps
  // how bright `solid` may go, which is why `solidDark` exists: the dark
  // canvas imposes no such cap, so it runs the same hue at full neon and is
  // held to the full AA_LARGE instead.
  const SOLID_ON_LIGHT = 2.0;

  it.each(themes)('%s: filled controls read as shapes', (theme) => {
    const floor = theme === 'dark' ? AA_LARGE : SOLID_ON_LIGHT;

    for (const [surface] of filled) {
      const ratio = contrastRatio(
        resolve(theme, surface),
        resolve(theme, '--background'),
      );

      expect(
        ratio,
        `${surface} on the ${theme} canvas is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(floor);
    }
  });

  // The focus ring is a UI boundary, and the only thing that makes a keyboard
  // user's position visible. It is wired to the ink for exactly this reason.
  it.each(themes)('%s: the focus ring is visible on the canvas', (theme) => {
    const ratio = contrastRatio(
      resolve(theme, '--ring'),
      resolve(theme, '--background'),
    );

    expect(ratio).toBeGreaterThanOrEqual(AA_LARGE);
  });

  // A form field's own boundary is a UI component, not a decorative rule —
  // WCAG 1.4.11 holds it to AA_LARGE even though `--border` (used for plain
  // dividers) is deliberately allowed to sit below it. Checked against
  // `--card`, which is what every Input/Select actually sits on.
  it.each(themes)('%s: an input boundary reads against its card', (theme) => {
    const ratio = contrastRatio(
      resolve(theme, '--input'),
      resolve(theme, '--card'),
    );

    expect(
      ratio,
      `--input on --card in ${theme} is ${ratio.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(AA_LARGE);
  });

  // Same four rules again, but against the raw swatches rather than the token
  // maps: an accent the picker can select is never written into the light
  // theme, so it would otherwise ship unchecked.
  const swatches: [string, Swatch][] = [
    ...ACCENTS.map((item): [string, Swatch] => [item.key, item.swatch]),
    ['barbie pink', accent.pink],
    ...Object.entries(status).map(([key, value]): [string, Swatch] => [
      key,
      value,
    ]),
  ];

  it.each(swatches)(
    '%s carries its own label on its own fill',
    (key, swatch) => {
      const pairs = [
        [swatch.on, swatch.solid],
        [swatch.onDark, swatch.solidDark],
      ] as const;

      for (const [label, fill] of pairs) {
        const ratio = contrastRatio(label, fill);

        expect(
          ratio,
          `${key}: its label on ${fill} is ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(LABEL_ON_FILL);
      }
    },
  );

  it.each(swatches)('%s reads as text on both canvases', (key, swatch) => {
    const onLight = Math.abs(
      apcaContrast(swatch.ink, resolve('light', '--background')),
    );
    const onDark = Math.abs(
      apcaContrast(swatch.inkDark, resolve('dark', '--background')),
    );

    expect(
      onLight,
      `${key} ink on light is Lc ${onLight.toFixed(1)}`,
    ).toBeGreaterThanOrEqual(INK_ON_CANVAS);
    expect(
      onDark,
      `${key} ink on dark is Lc ${onDark.toFixed(1)}`,
    ).toBeGreaterThanOrEqual(INK_ON_CANVAS);
  });

  it.each(swatches)('%s reads as a shape on both canvases', (key, swatch) => {
    const onLight = contrastRatio(
      swatch.solid,
      resolve('light', '--background'),
    );
    const onDark = contrastRatio(
      swatch.solidDark,
      resolve('dark', '--background'),
    );

    expect(
      onLight,
      `${key} fill on light is ${onLight.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(SOLID_ON_LIGHT);
    expect(
      onDark,
      `${key} fill on dark is ${onDark.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(AA_LARGE);
  });

  it.each(themes)('%s: body text clears AA against the canvas', (theme) => {
    const ratio = contrastRatio(
      resolve(theme, '--foreground'),
      resolve(theme, '--background'),
    );

    expect(ratio).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(themes)('%s: muted text clears AA against the canvas', (theme) => {
    const ratio = contrastRatio(
      resolve(theme, '--muted-foreground'),
      resolve(theme, '--background'),
    );

    expect(ratio).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe('the three-role rule', () => {
  // `bg-primary` is neon and `--background` is plain white, so a bare
  // `text-primary` is orange-on-white — somewhere around 2.6:1. There is no
  // way to make that legible from the token side, so the rule is enforced from
  // the source side instead: the readable variant is `text-primary-ink`, and
  // the fill is only ever a background.
  const BARE =
    /\b(text|border)-(primary|income|destructive|warning|info)(?![-a-zA-Z/])/;

  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        return sources(full);
      }

      if (/\.tsx?$/.test(entry.name)) {
        return [full];
      }

      return [];
    });

  // The mirror mistake: `-foreground` is the label for a SOLID fill, so on a
  // `bg-x/14` tint it paints white on a pale wash. Found in the wild the day
  // the ink went white, which is why it is a test now.
  const ON_TINT =
    /bg-(primary|income|destructive|warning|info)\/\d+\D[^\n]*text-\1-foreground/;

  it('no component puts a fill label on a tint', () => {
    const offenders = sources(path.join(ROOT, 'src'))
      .filter((file) => !file.includes(path.join('src', 'design')))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .map((line, index) => ({ file, line, number: index + 1 }))
          .filter((entry) => ON_TINT.test(entry.line))
          .map((entry) => `${path.relative(ROOT, entry.file)}:${entry.number}`),
      );

    expect(offenders, 'a tint needs the -ink variant, not -foreground').toEqual(
      [],
    );
  });

  it('no component paints a neon fill onto the page as text', () => {
    const offenders = sources(path.join(ROOT, 'src'))
      .filter((file) => !file.includes(path.join('src', 'design')))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .map((line, index) => ({ file, line, number: index + 1 }))
          .filter((entry) => BARE.test(entry.line))
          .map((entry) => `${path.relative(ROOT, entry.file)}:${entry.number}`),
      );

    expect(offenders, 'use the -ink variant on these lines').toEqual([]);
  });
});

describe('data colours', () => {
  // These are written to the database, so a duplicate means two categories
  // that can never be told apart on a chart.
  it('every user-selectable swatch is distinct', () => {
    expect(new Set(dataColors).size).toBe(dataColors.length);
  });

  it('offers a full grid of swatches', () => {
    expect(dataColors.length).toBeGreaterThanOrEqual(16);
    expect(dataColors.every((color) => /^#[0-9a-f]{6}$/.test(color))).toBe(
      true,
    );
  });
});

describe('accents', () => {
  it('writes every property it owns, for both themes', () => {
    for (const item of ACCENTS) {
      for (const isDark of [false, true]) {
        const values = accentValues(item.swatch, isDark);

        expect(values, `${item.key} is missing a value`).toHaveLength(
          ACCENT_PROPERTIES.length,
        );
        expect(values.every(Boolean)).toBe(true);
      }
    }
  });

  it('does not branch the pre-paint accent on Increase Contrast', () => {
    expect(buildInlineHeadScript()).not.toContain('prefers-contrast');
  });
});
