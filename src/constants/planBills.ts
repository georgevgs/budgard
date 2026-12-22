import { addYears, differenceInCalendarMonths, startOfDay } from 'date-fns';
import { parseIsoDate } from '@/constants/dates';
import { toMinorUnits } from '@/constants/money';
import { collectOccurrences, getMonthlyAmount } from '@/constants/recurring';
import type { AllocationMonth } from '@/constants/budgetPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

export type SavingTarget = {
  name: string;
  date: Date | null;
  amount: number;
};

// The even monthly share of a set of bills, rounded up so a year of
// contributions never lands a cent short.
export const billsPerMonth = (
  bills: RecurringExpense[],
  currency: string,
): number =>
  Math.ceil(
    bills.reduce(
      (total, bill) =>
        total + toMinorUnits(getMonthlyAmount(bill) * PRECISION, currency),
      0,
    ) / PRECISION,
  );

const PRECISION = 1000;

const LOOKAHEAD_YEARS = 31;

export const nextBillOrNull = (
  bills: RecurringExpense[],
  now: Date,
  currency: string,
): SavingTarget | null => {
  const from = startOfDay(now);
  const upcoming = bills
    .map((bill) => ({
      bill,
      dates: collectOccurrences(bill, {
        from,
        to: addYears(from, LOOKAHEAD_YEARS),
        includeFrom: true,
      }),
    }))
    .filter((item) => 0 < item.dates.length)
    .sort((left, right) => left.dates[0].getTime() - right.dates[0].getTime());
  if (0 < upcoming.length) {
    return {
      name: upcoming[0].bill.description,
      date: upcoming[0].dates[0],
      amount: toMinorUnits(upcoming[0].bill.amount, currency),
    };
  } else {
    return null;
  }
};

// What the money is being saved towards: the user's own target, or the next
// bill that will be paid from it.
export const savingTargetOrNull = (
  item: AllocationMonth,
  bills: RecurringExpense[],
  now: Date,
  currency: string,
): SavingTarget | null => {
  const { target_minor: target, target_date: date, name } = item.allocation;
  if (null !== target) {
    return { name, date: parseOrNull(date), amount: target };
  } else {
    return nextBillOrNull(bills, now, currency);
  }
};

// What has to go in each month, this one included, to be ready on the day.
export const neededPerMonth = (
  target: SavingTarget,
  item: Pick<AllocationMonth, 'left' | 'funded'>,
  now: Date,
): number => {
  if (null === target.date) {
    return 0;
  }

  const missing = Math.max(target.amount - (item.left - item.funded), 0);
  const months = differenceInCalendarMonths(target.date, now) + 1;

  return Math.ceil(missing / Math.max(months, 1));
};

const parseOrNull = (date: string | null): Date | null => {
  if (null === date) {
    return null;
  } else {
    return parseIsoDate(date);
  }
};
