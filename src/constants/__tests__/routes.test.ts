import { describe, it, expect } from 'vitest';
import {
  getInitialTabPathOrNull,
  isMainTabPath,
  LEGACY_TAB_REDIRECTS,
} from '@/constants/routes';

describe('getInitialTabPathOrNull', () => {
  it.each([
    ['/', '/today'],
    ['/plan', '/plan'],
    ['/income', '/activity'],
    ['/analytics', '/trends'],
    ['/review', '/activity'],
    ['/settings', null],
    ['/t/abc', null],
    ['/privacy', null],
  ])('resolves %s to %s', (pathname, expected) => {
    expect(getInitialTabPathOrNull(pathname)).toBe(expected);
  });
});

describe('LEGACY_TAB_REDIRECTS', () => {
  it('targets a main tab and never shadows one', () => {
    LEGACY_TAB_REDIRECTS.forEach((redirect) => {
      expect(isMainTabPath(redirect.to)).toBe(true);
      expect(isMainTabPath(redirect.from)).toBe(false);
    });
  });
});
