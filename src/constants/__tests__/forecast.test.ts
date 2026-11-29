import { describe, it, expect } from 'vitest';
import { computeUpcomingRecurringThisMonth } from '@/constants/forecast';
import type { RecurringExpense } from '@/types/RecurringExpense';

// Local-time constructor (month is 0-based) — matches how forecast.ts
// compares parseISO local midnights, so tests are TZ-independent.
const JULY_15_2026 = new Date(2026, 6, 15, 10, 0, 0);
const DEC_20_2026 = new Date(2026, 11, 20, 10, 0, 0);

const buildRecurring = (
  overrides: Partial<RecurringExpense>,
): RecurringExpense => ({
  id: 'r1',
  user_id: 'u1',
  amount: 10,
  description: 'Netflix',
  frequency: 'monthly',
  start_date: '2026-01-01',
  active: true,
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('computeUpcomingRecurringThisMonth', () => {
  it('returns 0 for an empty list', () => {
    expect(computeUpcomingRecurringThisMonth([], JULY_15_2026, [])).toBe(0);
  });

  it('ignores a monthly item whose next charge falls in the next month', () => {
    const items = [buildRecurring({ last_generated_date: '2026-07-05' })];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(0);
  });

  it('counts a monthly item still due later this month', () => {
    // start_date carries the anchor day, so it has to agree with the day the
    // item last generated on — real data always does.
    const items = [
      buildRecurring({
        start_date: '2026-01-20',
        last_generated_date: '2026-06-20',
      }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(10);
  });

  it('counts every remaining weekly occurrence in the month', () => {
    // Last charged Jul 14 → Jul 21 and Jul 28 remain; Aug 4 is out.
    const items = [
      buildRecurring({
        frequency: 'weekly',
        last_generated_date: '2026-07-14',
      }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(20);
  });

  it('uses the actual charge amount for quarterly items, not the monthly equivalent', () => {
    // Quarterly 30 due Jul 20 costs 30 this month, not 10.
    const items = [
      buildRecurring({
        amount: 30,
        frequency: 'quarterly',
        start_date: '2026-01-20',
        last_generated_date: '2026-04-20',
      }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(30);
  });

  it('ignores inactive items', () => {
    const items = [
      buildRecurring({ active: false, last_generated_date: '2026-06-20' }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(0);
  });

  it('ignores occurrences beyond the end_date', () => {
    const items = [
      buildRecurring({
        last_generated_date: '2026-06-20',
        end_date: '2026-07-18',
      }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(0);
  });

  // The job that writes a charge's row runs at an hour the app does not
  // choose. Skipping today outright left a bill due today out of the figure
  // until then — neither spent yet nor still to come.
  it('counts a charge due today until its row is written', () => {
    const items = [
      buildRecurring({
        start_date: '2026-01-15',
        last_generated_date: '2026-06-15',
      }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(10);
  });

  it('drops a charge due today once its row exists', () => {
    const items = [
      buildRecurring({
        start_date: '2026-01-15',
        last_generated_date: '2026-06-15',
      }),
    ];
    const written = [{ recurring_expense_id: 'r1', date: '2026-07-15' }];
    expect(
      computeUpcomingRecurringThisMonth(items, JULY_15_2026, written),
    ).toBe(0);
  });

  it('counts an item whose start_date falls later this month', () => {
    const items = [
      buildRecurring({
        start_date: '2026-07-25',
        last_generated_date: undefined,
      }),
    ];
    expect(computeUpcomingRecurringThisMonth(items, JULY_15_2026, [])).toBe(10);
  });

  it('does not leak January charges into December (year boundary)', () => {
    const dueNextJanuary = buildRecurring({
      start_date: '2026-01-05',
      last_generated_date: '2026-12-05',
    });
    const dueDec28 = buildRecurring({
      id: 'r2',
      start_date: '2026-01-28',
      last_generated_date: '2026-11-28',
    });
    const items = [dueNextJanuary, dueDec28];
    expect(computeUpcomingRecurringThisMonth(items, DEC_20_2026, [])).toBe(10);
  });
});
