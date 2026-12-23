import {
  buildPlanMonth,
  carriesOver,
  isLimit,
  monthAfter,
  spendingTotal,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import { parseIsoDate, toIsoDate } from '@/constants/dates';
import type {
  AllocationKind,
  PlanSnapshot,
  SnapshotDraft,
} from '@/types/BudgetPlan';

export type PlanReportRow = {
  id: string;
  name: string;
  kind: AllocationKind;
  planned: number;
  // Money spent, or for savings the money that went in.
  actual: number;
  balance: number;
};

// One month as Trends and the PDF show it, whether it is still open or closed.
export type PlanReport = {
  month: string;
  income: number;
  planned: number;
  actual: number;
  // Bills and savings.
  rows: PlanReportRow[];
  // What they left to spend, and what was spent of it.
  toSpend: { planned: number; actual: number };
  // Parts of that spending the user put a limit on.
  limits: PlanReportRow[];
};

export const reportOfSnapshot = (snapshot: PlanSnapshot): PlanReport => {
  const rows = snapshot.planned.allocations.map((allocation) => {
    const actual = snapshot.actual.allocations[allocation.id];

    return {
      id: allocation.id,
      name: allocation.name,
      kind: allocation.kind,
      planned: allocation.planned,
      actual: actualOf(allocation.kind, actual),
      balance: actual.balance,
    };
  });

  return totalled({
    month: snapshot.month,
    income: snapshot.actual.income,
    unassigned: snapshot.actual.unassigned,
    toSpend: spendingTotal(
      snapshot.planned.income,
      snapshot.planned.allocations.map((allocation) => ({
        allocation,
        planned: allocation.planned,
      })),
    ),
    rows,
  });
};

export const reportOfMonth = (month: PlanMonth): PlanReport =>
  totalled({
    month: month.month,
    income: month.incomeReceived,
    unassigned: month.unassigned,
    toSpend: month.toSpend.total,
    rows: month.allocations.map((item) => ({
      id: item.allocation.id,
      name: item.allocation.name,
      kind: item.allocation.kind,
      planned: item.planned,
      actual: actualOf(item.allocation.kind, item),
      balance: item.left,
    })),
  });

const totalled = ({
  month,
  income,
  unassigned,
  toSpend,
  rows,
}: {
  month: string;
  income: number;
  unassigned: number;
  toSpend: number;
  rows: PlanReportRow[];
}): PlanReport => {
  const limits = rows.filter((row) => isLimit(row.kind));
  const setAside = rows.filter((row) => false === isLimit(row.kind));

  return {
    month,
    income,
    rows: setAside,
    toSpend: {
      planned: toSpend,
      actual: limits.reduce((total, row) => total + row.actual, unassigned),
    },
    limits,
    planned: setAside.reduce((total, row) => total + row.planned, toSpend),
    actual: rows.reduce((total, row) => total + row.actual, unassigned),
  };
};

const actualOf = (
  kind: AllocationKind,
  amounts: { spent: number; funded: number },
): number => {
  if (carriesOver(kind)) {
    return amounts.funded;
  } else {
    return amounts.spent;
  }
};

export const snapshotOfMonth = (month: PlanMonth): SnapshotDraft => ({
  month: month.month,
  planned: {
    income: month.incomeReceived + month.incomeExpected,
    allocations: month.allocations.map((item) => ({
      id: item.allocation.id,
      name: item.allocation.name,
      icon: item.allocation.icon,
      kind: item.allocation.kind,
      planned: item.planned,
    })),
  },
  actual: {
    income: month.incomeReceived,
    unassigned: month.unassigned,
    allocations: actualsOf(month),
  },
});

const actualsOf = (month: PlanMonth): PlanSnapshot['actual']['allocations'] => {
  const actuals: PlanSnapshot['actual']['allocations'] = {};
  for (const item of month.allocations) {
    actuals[item.allocation.id] = {
      spent: item.spent,
      funded: item.funded,
      balance: item.left,
    };
  }

  return actuals;
};

const LIVE_MONTHS = 11;

// The closed months whose snapshot is missing or no longer matches the rows.
// Months older than the loaded rows are left as they are.
export const staleSnapshots = (
  ledger: PlanLedger,
  now: Date,
): SnapshotDraft[] => {
  const current = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const oldestLive = toIsoDate(
    new Date(now.getFullYear(), now.getMonth() - LIVE_MONTHS, 1),
  );
  const started = `${toIsoDate(new Date(ledger.plan.created_at)).slice(0, 7)}-01`;

  return closedMonths(latest(started, oldestLive), current)
    .map((month) => draftFor(month, ledger))
    .filter((draft) => false === isStored(draft, ledger.snapshots));
};

const closedMonths = (from: string, before: string): string[] => {
  if (from < before) {
    return [from, ...closedMonths(monthAfter(from), before)];
  } else {
    return [];
  }
};

// A stored month keeps its own list of allocations, archived ones included,
// so only its actual amounts are recomputed.
const draftFor = (month: string, ledger: PlanLedger): SnapshotDraft => {
  const stored = ledger.snapshots.find((snapshot) => month === snapshot.month);
  const date = parseIsoDate(month);
  if (undefined === stored) {
    return snapshotOfMonth(buildPlanMonth(ledger, date));
  }

  const ids = stored.planned.allocations.map((allocation) => allocation.id);
  const allocations = ledger.allocations
    .filter((allocation) => ids.includes(allocation.id))
    .map((allocation) => ({ ...allocation, is_archived: false }));
  const live = snapshotOfMonth(
    buildPlanMonth({ ...ledger, allocations }, date),
  );

  return {
    month,
    planned: stored.planned,
    actual: {
      ...live.actual,
      allocations: { ...stored.actual.allocations, ...live.actual.allocations },
    },
  };
};

const isStored = (draft: SnapshotDraft, snapshots: PlanSnapshot[]): boolean =>
  snapshots.some(
    (snapshot) =>
      draft.month === snapshot.month &&
      stableText(draft.actual) === stableText(snapshot.actual),
  );

// jsonb returns its keys in its own order.
const stableText = (actual: PlanSnapshot['actual']): string =>
  JSON.stringify([
    actual.income,
    actual.unassigned,
    Object.keys(actual.allocations)
      .sort()
      .map((id) => {
        const { spent, funded, balance } = actual.allocations[id];

        return [id, spent, funded, balance];
      }),
  ]);

const latest = (first: string, second: string): string => {
  if (first < second) {
    return second;
  } else {
    return first;
  }
};
