import { describe, expect, it } from 'vitest';
import { getRecentCategoryAverages } from '@/pages/plan/utils/recentCategoryAverages';
import type { Expense } from '@/types/Expense';

const NOW = new Date(2026, 11, 13, 12); // 13 Dec 2026, local

const row = (overrides: Partial<Expense>): Expense => ({
  id: 'e',
  amount: 10,
  description: 'Row',
  date: '2026-11-10',
  category_id: 'food',
  user_id: 'u',
  created_at: '2026-11-10T10:00:00Z',
  ...overrides,
});

// An old row so tracking started before the window.
const OLD_ROW = row({ id: 'old', date: '2026-01-05', category_id: 'other' });

describe('getRecentCategoryAverages', () => {
  it('returns an empty map for no rows', () => {
    expect(getRecentCategoryAverages([], NOW, 'EUR').size).toBe(0);
  });

  it('averages the three months before the current one', () => {
    const averages = getRecentCategoryAverages(
      [
        OLD_ROW,
        row({ id: 'a', date: '2026-09-02', amount: 30 }),
        row({ id: 'b', date: '2026-10-02', amount: 60 }),
        row({ id: 'c', date: '2026-11-02', amount: 90 }),
      ],
      NOW,
      'EUR',
    );

    expect(averages.get('food')).toBe(60);
  });

  it('leaves out the current month and months before the window', () => {
    const averages = getRecentCategoryAverages(
      [
        OLD_ROW,
        row({ id: 'a', date: '2026-12-01', amount: 900 }),
        row({ id: 'b', date: '2026-08-31', amount: 900 }),
        row({ id: 'c', date: '2026-11-15', amount: 30 }),
      ],
      NOW,
      'EUR',
    );

    expect(averages.get('food')).toBe(10);
  });

  it('shortens the divisor when tracking started inside the window', () => {
    const averages = getRecentCategoryAverages(
      [
        row({ id: 'a', date: '2026-10-02', amount: 40 }),
        row({ id: 'b', date: '2026-11-02', amount: 60 }),
      ],
      NOW,
      'EUR',
    );

    expect(averages.get('food')).toBe(50);
  });

  it('returns nothing when tracking started this month', () => {
    const averages = getRecentCategoryAverages(
      [row({ date: '2026-12-02', amount: 40 })],
      NOW,
      'EUR',
    );

    expect(averages.size).toBe(0);
  });

  it('ignores income and excluded rows', () => {
    const averages = getRecentCategoryAverages(
      [
        OLD_ROW,
        row({ id: 'a', type: 'income', amount: 500 }),
        row({ id: 'b', is_excluded: true, amount: 500 }),
        row({ id: 'c', amount: 30 }),
      ],
      NOW,
      'EUR',
    );

    expect(averages.get('food')).toBe(10);
  });

  it('ignores rows without a category', () => {
    const averages = getRecentCategoryAverages(
      [
        OLD_ROW,
        row({ id: 'a', category_id: null, amount: 300 }),
        row({ id: 'b', category_id: undefined, amount: 300 }),
      ],
      NOW,
      'EUR',
    );

    expect(averages.size).toBe(0);
  });

  it('rounds up to a whole currency unit', () => {
    const averages = getRecentCategoryAverages(
      [OLD_ROW, row({ id: 'a', amount: 30.5 })],
      NOW,
      'EUR',
    );

    expect(averages.get('food')).toBe(11);
  });

  it('keeps only categories with an average above zero', () => {
    const averages = getRecentCategoryAverages(
      [OLD_ROW, row({ id: 'a', amount: 0 })],
      NOW,
      'EUR',
    );

    expect(averages.has('food')).toBe(false);
  });
});
