import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The service worker precaches every locale. A locale left to the runtime
// cache is missing after a background update, the new build asks for a new
// file name and an offline launch cannot fetch it.

const ROOT = path.resolve(import.meta.dirname, '../../..');

const read = (file: string): string =>
  readFileSync(path.join(ROOT, file), 'utf8');

const FALLBACK_LANG = 'en';

describe('locale precache policy', () => {
  it('gives every locale a stable chunk name', () => {
    // Hashed `translation-<hash>.js` names are indistinguishable, so
    // globIgnores could not target one without this.
    const config = read('vite.config.ts');

    expect(config).toContain('locale-${locale[1]}');
    expect(config).toMatch(/src\\\/locales\\\/\(\[a-z\]\{2\}\)/);
  });

  it('precaches every locale, so an update never leaves a language offline', () => {
    const config = read('vite.config.ts');

    expect(config).not.toContain('**/assets/locale-');
  });

  it('names the fallback language that i18n actually falls back to', () => {
    // If these two ever disagree, the precached locale is not the one a user
    // with no match gets, and the fallback path costs a network round trip.
    const i18n = read('src/config/i18n.ts');

    expect(i18n).toContain(`fallbackLng: '${FALLBACK_LANG}'`);
  });

  it('has a locale directory for every supported language', () => {
    const i18n = read('src/config/i18n.ts');
    const supported = [
      ...i18n.matchAll(/const SUPPORTED = \[([^\]]+)\]/g),
    ][0]?.[1];
    const langs = [...(supported ?? '').matchAll(/'([a-z]{2})'/g)].map(
      (m) => m[1],
    );
    const dirs = readdirSync(path.join(ROOT, 'src/locales'));

    expect(langs.length).toBeGreaterThan(0);
    expect(langs).toContain(FALLBACK_LANG);
    for (const lang of langs) {
      expect(dirs).toContain(lang);
    }
  });
});
