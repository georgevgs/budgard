import { differenceInCalendarDays, endOfMonth, startOfMonth } from 'date-fns';
import { parseIsoDate, toIsoDate } from '@/constants/dates';
import { toMinorUnits } from '@/constants/money';
import {
  allocationRange,
  countWeeks,
  isWithin,
  monthRange,
  weekRange,
  type DayRange,
} from '@/constants/planPeriods';
import {
  buildGeneratedCharges,
  collectPendingOccurrences,
} from '@/constants/recurring';
import { countsAsSpending, countsInTotals } from '@/constants/spending';
import type {
  AllocationKind,
  AllowancePeriod,
  PlanAllocation,
  PlanBooks,
  PlanSnapshot,
} from '@/types/BudgetPlan';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

// Every figure of the full plan comes from buildPlanMonth, in whole minor
// units. Plan, Payday, Today, Trends and the PDF read its result and never add
// up rows themselves. The rules are written out in docs/full-plan.md.

export type PlanLedger = PlanBooks & {
  expenses: Expense[];
  incomes: Expense[];
  recurringExpenses: RecurringExpense[];
  recurringIncomes: RecurringExpense[];
  categories: Category[];
};

export type PlanIncome = {
  key: string;
  description: string;
  date: string;
  amount: number;
  isReceived: boolean;
  scheduleId: string | null;
  row: Expense | null;
};

export type AllocationMonth = {
  allocation: PlanAllocation;
  planned: number;
  spent: number;
  funded: number;
  // What is left to spend. For money that carries over, the whole balance.
  left: number;
  // Overspending this month that has to come out of spending money.
  shortfall: number;
};

export type PlanAllowance = {
  period: AllowancePeriod;
  range: DayRange;
  total: number;
  left: number;
};

export type PlanMonth = {
  month: string;
  incomes: PlanIncome[];
  incomeReceived: number;
  incomeExpected: number;
  allocated: number;
  unallocated: number;
  allocations: AllocationMonth[];
  unassigned: number;
  allowance: PlanAllowance;
};

type AssignedRow = {
  date: string;
  minor: number;
  allocationId: string | null;
};

const CARRYING_KINDS: readonly AllocationKind[] = [
  'reserve',
  'investment',
  'goal',
];

export const carriesOver = (kind: AllocationKind): boolean =>
  CARRYING_KINDS.includes(kind);

export const buildPlanMonth = (ledger: PlanLedger, now: Date): PlanMonth => {
  const month = toIsoDate(startOfMonth(now));
  const rows = assignRows(ledger);
  const incomes = listIncomes(ledger, now);
  const allocations = ledger.allocations
    .filter((allocation) => false === allocation.is_archived)
    .map((allocation) => buildAllocationMonth(allocation, rows, ledger, now));
  const incomeReceived = sum(
    incomes
      .filter((income) => income.isReceived)
      .map((income) => income.amount),
  );
  const incomeExpected =
    sum(incomes.map((income) => income.amount)) - incomeReceived;
  const allocated = sum(allocations.map((item) => item.planned));

  return {
    month,
    incomes,
    incomeReceived,
    incomeExpected,
    allocated,
    unallocated: incomeReceived + incomeExpected - allocated,
    allocations,
    unassigned: sumIn(unassignedRows(rows, allocations), monthRange(now)),
    allowance: buildAllowance(
      ledger.plan.allowance_period,
      allocations,
      rows,
      now,
    ),
  };
};

// The row's own choice, then the schedule that wrote it, then its category.
export const resolveAllocationIdOrNull = (
  expense: Expense,
  recurringExpenses: RecurringExpense[],
  categories: Category[],
): string | null => {
  return (
    expense.allocation_id ??
    linkOfOrNull(recurringExpenses, expense.recurring_expense_id) ??
    linkOfOrNull(categories, expense.category_id)
  );
};

const linkOfOrNull = (
  owners: Array<{ id: string; allocation_id?: string | null }>,
  ownerId: string | null | undefined,
): string | null => {
  const owner = owners.find((item) => item.id === ownerId);
  if (undefined === owner) {
    return null;
  } else {
    return owner.allocation_id ?? null;
  }
};

export const plannedFor = (allocation: PlanAllocation, date: Date): number => {
  if ('weekly' === allocation.cadence) {
    return allocation.amount_minor * countWeeks(date);
  } else {
    return allocation.amount_minor;
  }
};

// Income, and money that moved without being spent, never reach an
// allocation. A refund is a negative row and gives its amount back.
const assignRows = (ledger: PlanLedger): AssignedRow[] =>
  ledger.expenses.filter(countsAsSpending).map((expense) => ({
    date: expense.date,
    minor: toMinorUnits(expense.amount, ledger.plan.currency),
    allocationId: resolveAllocationIdOrNull(
      expense,
      ledger.recurringExpenses,
      ledger.categories,
    ),
  }));

const listIncomes = (ledger: PlanLedger, now: Date): PlanIncome[] => {
  const range = monthRange(now);
  const toMinor = (amount: number) =>
    toMinorUnits(amount, ledger.plan.currency);
  const rows = ledger.incomes.filter((income) => isWithin(income.date, range));
  // Excluded rows still mark their occurrence as dealt with.
  const generated = buildGeneratedCharges(rows);
  const logged = rows.filter(countsInTotals).map((row) => ({
    key: row.id,
    description: row.description,
    date: row.date,
    amount: toMinor(row.amount),
    isReceived: isIncomeReceived(row),
    scheduleId: row.recurring_expense_id ?? null,
    row,
  }));
  const pending = ledger.recurringIncomes.flatMap((schedule) =>
    collectPendingOccurrences(
      schedule,
      { from: startOfMonth(now), to: endOfMonth(now), includeFrom: true },
      generated,
    ).map((date) => ({
      key: `${schedule.id}|${toIsoDate(date)}`,
      description: schedule.description,
      date: toIsoDate(date),
      amount: toMinor(schedule.amount),
      isReceived: false,
      scheduleId: schedule.id,
      row: null,
    })),
  );

  return [...logged, ...pending].sort((left, right) =>
    left.date.localeCompare(right.date),
  );
};

// Something the user logged by hand arrived. A row the schedule wrote only
// says the date passed, until the user confirms it.
const isIncomeReceived = (row: Expense): boolean =>
  null === (row.recurring_expense_id ?? null) ||
  null !== (row.confirmed_at ?? null);

const buildAllocationMonth = (
  allocation: PlanAllocation,
  rows: AssignedRow[],
  ledger: PlanLedger,
  now: Date,
): AllocationMonth => {
  const own = rows.filter((row) => allocation.id === row.allocationId);
  const planned = plannedFor(allocation, now);
  const funded = sum(
    ledger.fundings
      .filter((funding) => allocation.id === funding.allocation_id)
      .filter((funding) => toIsoDate(startOfMonth(now)) === funding.month)
      .map((funding) => funding.amount_minor),
  );

  if (carriesOver(allocation.kind)) {
    const { from, to } = monthRange(now);
    const spent = sumIn(own, {
      from: laterOf(from, allocation.starts_on),
      to,
    });
    const opening = balanceBefore(allocation, own, ledger, now);
    // A bill paid before payday is covered by the contribution still to come.
    const covered = opening + Math.max(funded, planned) - spent;

    return {
      allocation,
      planned,
      spent,
      funded,
      left: opening + funded - spent,
      shortfall: Math.max(debtOf(covered) - debtOf(opening), 0),
    };
  } else {
    const spent = sumIn(own, allocationRange(allocation.cadence, now));

    return {
      allocation,
      planned,
      spent,
      funded,
      left: planned - spent,
      shortfall: shortfallOf(allocation.kind, planned - spent),
    };
  }
};

// Flexible overspending already shows in the allowance itself.
const shortfallOf = (kind: AllocationKind, left: number): number => {
  if ('fixed' === kind) {
    return debtOf(left);
  } else {
    return 0;
  }
};

const debtOf = (balance: number): number => Math.max(-balance, 0);

// The device holds about a year of rows. Older months come from the last
// snapshot that closed before the oldest whole month it holds.
const balanceBefore = (
  allocation: PlanAllocation,
  own: AssignedRow[],
  ledger: PlanLedger,
  now: Date,
): number => {
  const month = toIsoDate(startOfMonth(now));
  const base = findBaseSnapshotOrNull(allocation.id, ledger.snapshots, now);
  const opening = openingFrom(allocation, base);
  const fundings = ledger.fundings.filter(
    (funding) =>
      allocation.id === funding.allocation_id &&
      opening.fundingsFrom <= funding.month &&
      funding.month < month,
  );
  const spent = own.filter(
    (row) => opening.rowsFrom <= row.date && row.date < month,
  );

  return (
    opening.balance +
    sum(fundings.map((funding) => funding.amount_minor)) -
    sum(spent.map((row) => row.minor))
  );
};

const LIVE_MONTHS = 11;

const findBaseSnapshotOrNull = (
  allocationId: string,
  snapshots: PlanSnapshot[],
  now: Date,
): PlanSnapshot | null => {
  const oldestLive = toIsoDate(
    new Date(now.getFullYear(), now.getMonth() - LIVE_MONTHS, 1),
  );
  const closed = snapshots
    .filter((snapshot) => snapshot.month < oldestLive)
    .filter((snapshot) => allocationId in snapshot.actual.allocations)
    .sort((left, right) => right.month.localeCompare(left.month));

  return closed[0] ?? null;
};

const openingFrom = (
  allocation: PlanAllocation,
  base: PlanSnapshot | null,
): { balance: number; rowsFrom: string; fundingsFrom: string } => {
  if (null === base) {
    return {
      balance: allocation.opening_minor,
      rowsFrom: allocation.starts_on,
      fundingsFrom: '',
    };
  } else {
    const next = monthAfter(base.month);

    return {
      balance: base.actual.allocations[allocation.id].balance,
      rowsFrom: next,
      fundingsFrom: next,
    };
  }
};

export const monthAfter = (month: string): string => {
  const date = parseIsoDate(month);

  return toIsoDate(new Date(date.getFullYear(), date.getMonth() + 1, 1));
};

const buildAllowance = (
  period: AllowancePeriod,
  allocations: AllocationMonth[],
  rows: AssignedRow[],
  now: Date,
): PlanAllowance => {
  const flexible = allocations.filter(
    (item) => 'flexible' === item.allocation.kind,
  );
  const shortfall = sum(allocations.map((item) => item.shortfall));
  const loose = unassignedRows(rows, allocations);

  if ('weekly' === period) {
    return buildWeeklyAllowance(flexible, loose, rows, shortfall, now);
  } else {
    const range = monthRange(now);

    return {
      period,
      range,
      total: sum(flexible.map((item) => item.planned)),
      left:
        sum(flexible.map((item) => item.left)) -
        sumIn(loose, range) -
        shortfall,
    };
  }
};

// Weekly amounts are used as they are. Monthly money, and whatever has to be
// made up for, is spread over the weeks the month has left.
const buildWeeklyAllowance = (
  flexible: AllocationMonth[],
  loose: AssignedRow[],
  rows: AssignedRow[],
  shortfall: number,
  now: Date,
): PlanAllowance => {
  const range = weekRange(now);
  const month = monthRange(now);
  const weekly = flexible.filter(
    (item) => 'weekly' === item.allocation.cadence,
  );
  const monthly = flexible.filter(
    (item) => 'monthly' === item.allocation.cadence,
  );
  const monthlyRows = [...loose, ...rowsOf(monthly, rows)];
  const weekInMonth = {
    from: laterOf(range.from, month.from),
    to: earlierOf(range.to, month.to),
  };
  const spentBefore = sum(
    monthlyRows
      .filter((row) => month.from <= row.date && row.date < weekInMonth.from)
      .map((row) => row.minor),
  );
  const pool =
    sum(monthly.map((item) => item.planned)) - spentBefore - shortfall;
  const share = Math.floor(pool / weeksLeft(weekInMonth.from, month.to));
  const weeklyTotal = sum(weekly.map((item) => item.allocation.amount_minor));

  return {
    period: 'weekly',
    range,
    total: weeklyTotal + Math.max(share, 0),
    left:
      weeklyTotal +
      share -
      sumIn(rowsOf(weekly, rows), range) -
      sumIn(monthlyRows, weekInMonth),
  };
};

const weeksLeft = (from: string, to: string): number =>
  Math.ceil(
    (differenceInCalendarDays(parseIsoDate(to), parseIsoDate(from)) + 1) / 7,
  );

const rowsOf = (
  allocations: AllocationMonth[],
  rows: AssignedRow[],
): AssignedRow[] =>
  rows.filter((row) =>
    allocations.some((item) => item.allocation.id === row.allocationId),
  );

// A row left on an archived allocation is loose too, nothing holds money
// for it any more.
const unassignedRows = (
  rows: AssignedRow[],
  allocations: AllocationMonth[],
): AssignedRow[] =>
  rows.filter((row) =>
    allocations.every((item) => item.allocation.id !== row.allocationId),
  );

const sumIn = (rows: AssignedRow[], range: DayRange): number =>
  sum(rows.filter((row) => isWithin(row.date, range)).map((row) => row.minor));

const sum = (amounts: number[]): number =>
  amounts.reduce((total, amount) => total + amount, 0);

const laterOf = (first: string, second: string): string => {
  if (first < second) {
    return second;
  } else {
    return first;
  }
};

const earlierOf = (first: string, second: string): string => {
  if (first < second) {
    return first;
  } else {
    return second;
  }
};
