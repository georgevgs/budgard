import { addDays, addWeeks, endOfMonth, startOfDay } from 'date-fns';
import {
  addMonthsAnchored,
  anchorDayOf,
  parseIsoDate,
  startOfToday,
  toIsoDate,
} from '@/constants/dates';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

// Calendar-month approximations used to convert sub-monthly cadences into a
// single "monthly equivalent" figure. The exact ratio is 365.25 / 12 / 7 ≈
// 4.348 weeks/month; we round to 4.33 (and 2.17 for biweekly) to match the
// values most household-budgeting tools display. The drift is ≤0.5% per
// conversion and is acceptable for projection-style UIs that already round to
// the nearest unit. Do not change without updating tests that pin these.
const WEEKS_PER_MONTH = 4.33;
const BIWEEKLY_PERIODS_PER_MONTH = 2.17;

// Belt-and-braces cap. With a weekly cadence this covers ~19 years of
// catch-up; anything beyond that points to bad data (start_date in the
// distant past with no last_generated_date) and we'd rather bail than spin.
const MAX_CATCHUP_ITERATIONS = 1000;

export const calculateNextOccurrence = (
  expense: RecurringExpense,
  now: Date = new Date(),
): Date | null => {
  if (!expense.active) {
    return null;
  }

  const today = startOfToday(now);

  // Both sides of this comparison are local midnight. Mixing a UTC-parsed
  // date with a local one drops the final occurrence on its end date, and
  // skips a schedule's first occurrence when it started today.
  if (expense.end_date && parseIsoDate(expense.end_date) < today) {
    return null;
  }

  const startDate = parseIsoDate(expense.start_date);

  if (expense.last_generated_date) {
    const fromDate = parseIsoDate(expense.last_generated_date);

    return advanceOccurrence(expense, fromDate);
  }

  if (startDate >= today) {
    return startDate;
  }

  let next = startDate;
  let iterations = 0;
  while (next < today) {
    next = advanceOccurrence(expense, next);
    iterations += 1;
    if (iterations >= MAX_CATCHUP_ITERATIONS) {
      return null;
    }
  }

  return next;
};

// The next occurrence of a schedule after `fromDate`, anchored on the
// schedule's own start day. Mirrors calculate_next_occurrence in
// 20261222100000_add_full_plan.sql, the two must agree,
// because the DB generates the rows and the client previews them.
export const advanceOccurrence = (
  expense: Pick<
    RecurringExpense,
    'frequency' | 'start_date' | 'interval_count'
  >,
  fromDate: Date,
): Date => {
  return advanceByFrequency(
    fromDate,
    expense.frequency,
    intervalOf(expense),
    anchorDayOf(expense.start_date),
  );
};

const intervalOf = (
  expense: Pick<RecurringExpense, 'interval_count'>,
): number => expense.interval_count ?? 1;

// A bonus or a single payment is a schedule that ends the day it starts.
export const isOneOff = (
  expense: Pick<RecurringExpense, 'start_date' | 'end_date'>,
): boolean => expense.start_date === expense.end_date;

export const getMonthlyAmount = (expense: RecurringExpense): number => {
  if (isOneOff(expense)) {
    return 0;
  } else {
    return getMonthlyAmountOfOne(expense) / intervalOf(expense);
  }
};

const getMonthlyAmountOfOne = (expense: RecurringExpense): number => {
  switch (expense.frequency) {
    case 'weekly':
      return expense.amount * WEEKS_PER_MONTH;
    case 'biweekly':
      return expense.amount * BIWEEKLY_PERIODS_PER_MONTH;
    case 'quarterly':
      return expense.amount / 3;
    case 'yearly':
      return expense.amount / 12;
    default:
      return expense.amount;
  }
};

const advanceByFrequency = (
  fromDate: Date,
  frequency: RecurringExpense['frequency'],
  interval: number,
  anchor: number,
): Date => {
  switch (frequency) {
    case 'weekly':
      return addWeeks(fromDate, interval);
    case 'biweekly':
      return addWeeks(fromDate, 2 * interval);
    case 'quarterly':
      return addMonthsAnchored(fromDate, 3 * interval, anchor);
    case 'yearly':
      return addMonthsAnchored(fromDate, 12 * interval, anchor);
    default:
      return addMonthsAnchored(fromDate, interval, anchor);
  }
};

/**
 * Every charge a schedule makes inside a window, in calendar order.
 *
 * One walk shared by Today's seven-day bills, Plan's timeline and
 * safe-to-spend's "still due this month", so a list and the total that links
 * to it cannot describe different months. A stale `last_generated_date` is
 * caught up to the present, not read as "nothing is coming".
 */
export type OccurrenceWindow = {
  /** Local midnight of the first day the window covers. */
  from: Date;
  /** Local midnight of the last day the window covers. Inclusive. */
  to: Date;
  /** Whether a charge falling on `from` itself belongs to the window. */
  includeFrom: boolean;
};

export const collectOccurrences = (
  expense: RecurringExpense,
  window: OccurrenceWindow,
): Date[] => {
  if (!expense.active) {
    return [];
  }

  let cursor = firstOccurrenceIn(expense, window);
  if (cursor === null) {
    return [];
  }

  const dates: Date[] = [];
  let iterations = 0;
  while (cursor <= window.to) {
    if (isPastEndDate(expense, cursor)) {
      break;
    }
    dates.push(cursor);
    cursor = advanceOccurrence(expense, cursor);
    iterations += 1;
    if (iterations >= MAX_CATCHUP_ITERATIONS) {
      break;
    }
  }

  return dates;
};

// The first charge at or after the window opens, catching a lagging schedule
// up to the present. A `last_generated_date` months behind means the cron has
// not run, not that the charge has stopped coming.
const firstOccurrenceIn = (
  expense: RecurringExpense,
  window: OccurrenceWindow,
): Date | null => {
  let cursor = seedOccurrence(expense);
  let iterations = 0;
  while (isBeforeWindow(cursor, window)) {
    cursor = advanceOccurrence(expense, cursor);
    iterations += 1;
    if (iterations >= MAX_CATCHUP_ITERATIONS) {
      return null;
    }
  }

  return cursor;
};

const seedOccurrence = (expense: RecurringExpense): Date => {
  if (expense.last_generated_date) {
    return advanceOccurrence(
      expense,
      parseIsoDate(expense.last_generated_date),
    );
  }

  return parseIsoDate(expense.start_date);
};

const isBeforeWindow = (cursor: Date, window: OccurrenceWindow): boolean => {
  if (window.includeFrom) {
    return cursor < window.from;
  }

  return cursor <= window.from;
};

const isPastEndDate = (expense: RecurringExpense, date: Date): boolean => {
  if (!expense.end_date) {
    return false;
  }

  return date > parseIsoDate(expense.end_date);
};

/**
 * The window "still to come this month" is cut from: today through the last
 * day of the current month.
 *
 * Today is in, and `withoutGenerated` is what keeps that from double-counting.
 * The scheduled job writes a charge's expense row on its due date, but at an
 * hour this app does not choose — so a window that simply skipped today left a
 * bill due today out of safe-to-spend entirely until the job ran: neither
 * spent yet, nor still to come. A charge counts as still to come until its row
 * exists, whichever order the two arrive in. Safe-to-spend and Plan's month
 * timeline both cut from here, which is what makes the figure and the list it
 * opens agree.
 */
export const restOfMonthWindow = (now: Date): OccurrenceWindow => ({
  from: startOfDay(now),
  to: endOfMonth(now),
  includeFrom: true,
});

/** The charges already written as expense rows, keyed schedule + day. */
export const buildGeneratedCharges = (
  rows: ReadonlyArray<Pick<Expense, 'recurring_expense_id' | 'date'>>,
): Set<string> =>
  new Set(
    rows
      .filter((row) => row.recurring_expense_id)
      .map((row) => chargeKey(row.recurring_expense_id as string, row.date)),
  );

/** A schedule's charges in the window that have no expense row yet. */
export const collectPendingOccurrences = (
  expense: RecurringExpense,
  window: OccurrenceWindow,
  generated: ReadonlySet<string>,
): Date[] =>
  collectOccurrences(expense, window).filter(
    (date) => !generated.has(chargeKey(expense.id, toIsoDate(date))),
  );

const chargeKey = (scheduleId: string, day: string): string =>
  `${scheduleId}|${day}`;

/**
 * A plain forward-looking calendar window of `days` whole days from today.
 *
 * Today counts, unlike the month window above: this one answers "what is
 * about to leave the account", where a bill going out this morning is the
 * first thing worth seeing rather than a double count.
 */
export const nextDaysWindow = (now: Date, days: number): OccurrenceWindow => {
  const from = startOfDay(now);

  return { from, to: addDays(from, days), includeFrom: true };
};
