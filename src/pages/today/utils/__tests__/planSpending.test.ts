import { describe, expect, it } from 'vitest';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import {
  isAheadOfPlan,
  spendableOfPlan,
} from '@/pages/today/utils/planSpending';

const active = (left: number): ActivePlan =>
  ({
    ledger: { plan: { currency: 'EUR' } },
    month: {
      allowance: {
        period: 'weekly',
        range: { from: '2026-12-21', to: '2026-12-27' },
        total: 14_000,
        left,
      },
    },
  }) as unknown as ActivePlan;

// Tuesday, the second of seven days.
const NOW = new Date(2026, 11, 22, 9);

describe('spendableOfPlan', () => {
  it('counts the days of the week, today included, in currency units', () => {
    const spendable = spendableOfPlan(active(10_550), NOW);

    expect(spendable.safeToSpend).toBe(105.5);
    expect(spendable.budget).toBe(140);
    expect(spendable.daysRemaining).toBe(6);
    expect(spendable.timeProgress).toBeCloseTo(28.57, 1);
  });

  it('is ahead only when money goes faster than the days', () => {
    expect(isAheadOfPlan(spendableOfPlan(active(10_000), NOW))).toBe(false);
    expect(isAheadOfPlan(spendableOfPlan(active(7000), NOW))).toBe(true);
  });
});
