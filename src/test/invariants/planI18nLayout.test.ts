import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '@/locales/en/translation.json';
import el from '@/locales/el/translation.json';

const ROOT = path.resolve(__dirname, '../../..');
const MAX_TITLE_LENGTH = 20;
const MAX_WORD_LENGTH = 10;

const OVERVIEW_TITLES = [en.plan.recurring.title, el.plan.recurring.title];

describe('Plan translation layout', () => {
  it('caps overview copy before a word can overflow a half tile', () => {
    OVERVIEW_TITLES.forEach((title) => {
      const longestWord = Math.max(
        ...title.split(/\s+/u).map((word) => [...word].length),
      );

      expect([...title].length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
      expect(longestWord).toBeLessThanOrEqual(MAX_WORD_LENGTH);
    });
  });

  it('offers setup instead of rendering an empty zero value', () => {
    const source = readFileSync(
      path.join(ROOT, 'src/pages/plan/components/PlanOverviewCard.tsx'),
      'utf8',
    );

    expect(source).toContain("null !== value && '' !== value");
    expect(source).toContain('{setupLabel}');
  });
});
