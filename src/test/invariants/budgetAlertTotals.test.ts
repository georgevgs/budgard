import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const todayView = readFileSync(
  path.resolve(__dirname, '../../pages/today/TodayView.tsx'),
  'utf8',
);

describe('budget alert totals', () => {
  it('feeds the in-app toast the ring figure', () => {
    expect(todayView).toContain('monthlyTotal: guidance.budgetSpent');
    expect(todayView).not.toContain('monthlyTotal: guidance.spentThisMonth');
  });
});
