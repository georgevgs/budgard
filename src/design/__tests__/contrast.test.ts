import { describe, expect, it } from 'vitest';

import { apcaContrast, contrastRatio } from '@/design/contrast';

const WHITE = '0 0% 100%';
const BLACK = '0 0% 0%';
const GREY_888 = '0 0% 53.3333%';
const BRAND_ORANGE = '30.8 100% 50%';
const INK = '0 0% 7.84%';

describe('APCA 0.0.98G-4g', () => {
  // The worked examples published with apca-w3.
  it('matches the reference values for #888 and white', () => {
    expect(apcaContrast(GREY_888, WHITE)).toBeCloseTo(63.06, 1);
    expect(apcaContrast(WHITE, GREY_888)).toBeCloseTo(-68.54, 1);
  });

  it('rates white and ink on the brand orange about the same', () => {
    expect(apcaContrast(WHITE, BRAND_ORANGE)).toBeCloseTo(-52.9, 0);
    expect(apcaContrast(INK, BRAND_ORANGE)).toBeCloseTo(55.1, 0);
    expect(apcaContrast(BLACK, BRAND_ORANGE)).toBeCloseTo(56.1, 0);
  });

  it('is signed by polarity, unlike the WCAG 2 ratio', () => {
    expect(apcaContrast(BLACK, WHITE)).toBeGreaterThan(100);
    expect(apcaContrast(WHITE, BLACK)).toBeLessThan(-100);
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(
      contrastRatio(WHITE, BLACK),
    );
  });

  it('reads identical colours as no contrast', () => {
    expect(apcaContrast(BRAND_ORANGE, BRAND_ORANGE)).toBe(0);
  });
});
