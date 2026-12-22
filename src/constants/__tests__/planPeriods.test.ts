import { expect, it } from 'vitest';
import { addMonths } from 'date-fns';
import { allocationRange, countWeeks } from '@/constants/planPeriods';
import { parseIsoDate, toIsoDate } from '@/constants/dates';

it('covers every day once across four years of weekly windows', () => {
  const months = Array.from({ length: 48 }, (_, index) =>
    addMonths(new Date(2025, 0, 1), index),
  );

  months.slice(1).forEach((month, index) => {
    const previous = allocationRange('weekly', months[index]);
    const current = allocationRange('weekly', month);
    const dayAfter = parseIsoDate(previous.to);
    dayAfter.setDate(dayAfter.getDate() + 1);

    expect(toIsoDate(dayAfter)).toBe(current.from);
    expect([4, 5]).toContain(countWeeks(month));
  });
});
