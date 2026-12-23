import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  endOfMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { parseIsoDate, toIsoDate } from '@/constants/dates';
import type { AllowancePeriod } from '@/types/BudgetPlan';

// Inclusive calendar days, yyyy-MM-dd.
export type DayRange = { from: string; to: string };

export const isWithin = (day: string, range: DayRange): boolean =>
  range.from <= day && day <= range.to;

export const countDays = (range: DayRange): number =>
  differenceInCalendarDays(parseIsoDate(range.to), parseIsoDate(range.from)) +
  1;

export const monthRange = (date: Date): DayRange => ({
  from: toIsoDate(startOfMonth(date)),
  to: toIsoDate(endOfMonth(date)),
});

export const weekStartOf = (date: Date): Date =>
  startOfWeek(date, { weekStartsOn: 1 });

export const weekRange = (date: Date): DayRange => ({
  from: toIsoDate(weekStartOf(date)),
  to: toIsoDate(addDays(weekStartOf(date), 6)),
});

// A week belongs to the month its Monday falls in, so every week is counted
// once and a weekly amount never has to be cut at a month boundary.
export const countWeeks = (date: Date): number => {
  const first = firstMondayOf(date);

  return Math.floor(differenceInCalendarDays(endOfMonth(date), first) / 7) + 1;
};

export const allocationRange = (
  cadence: AllowancePeriod,
  date: Date,
): DayRange => {
  if ('weekly' === cadence) {
    const first = firstMondayOf(date);

    return {
      from: toIsoDate(first),
      to: toIsoDate(addDays(addWeeks(first, countWeeks(date)), -1)),
    };
  } else {
    return monthRange(date);
  }
};

const firstMondayOf = (date: Date): Date =>
  weekStartOf(addDays(startOfMonth(date), 6));
