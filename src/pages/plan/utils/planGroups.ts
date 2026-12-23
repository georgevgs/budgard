import {
  isLimit,
  plannedFor,
  spendingTotal,
  type AllocationMonth,
  type PlanMonth,
} from '@/constants/budgetPlan';
import { parseIsoDate, toIsoDate } from '@/constants/dates';
import { isFunded, listTransfers } from '@/pages/plan/utils/payday';
import type { AllocationKind, PlanAllocation } from '@/types/BudgetPlan';

export type PlanGroupId = 'spending' | 'bills' | 'savings';

export type PlanGroup = {
  id: PlanGroupId;
  items: AllocationMonth[];
  planned: number;
  left: number;
};

const GROUP_KINDS: Record<PlanGroupId, readonly AllocationKind[]> = {
  spending: ['flexible'],
  bills: ['fixed', 'reserve'],
  savings: ['goal', 'investment'],
};

// The order the month's sum takes them in, what is left comes last.
const GROUP_IDS: readonly PlanGroupId[] = ['bills', 'savings', 'spending'];

export const listGroups = (month: PlanMonth): PlanGroup[] =>
  GROUP_IDS.map((id) => {
    const items = month.allocations.filter((item) =>
      GROUP_KINDS[id].includes(item.allocation.kind),
    );

    return {
      id,
      items,
      planned: items.reduce((total, item) => total + item.planned, 0),
      left: items.reduce((total, item) => total + item.left, 0),
    };
  });

export const groupHeadingId = (id: PlanGroupId): string => `plan-${id}`;

// What an allocation can become without leaving its group.
export const kindsBeside = (kind: AllocationKind): readonly AllocationKind[] =>
  GROUP_IDS.map((id) => GROUP_KINDS[id]).find((kinds) =>
    kinds.includes(kind),
  ) ?? [kind];

// What "Something else" in a group starts as.
export const kindToAdd = (id: PlanGroupId): AllocationKind =>
  GROUP_KINDS[id][0];

// The month as it would look with another amount on one allocation.
export const withAmount = (
  month: PlanMonth,
  allocation: PlanAllocation,
  amount: number,
): PlanMonth => {
  const planned = plannedFor(
    { ...allocation, amount_minor: amount },
    parseIsoDate(month.month),
  );
  const allocations = month.allocations.map((item) => {
    if (allocation.id === item.allocation.id) {
      return { ...item, planned };
    } else {
      return item;
    }
  });
  const total = spendingTotal(
    month.incomeReceived + month.incomeExpected,
    allocations,
  );
  const left = month.toSpend.left + total - month.toSpend.total;

  return {
    ...month,
    allocations,
    toSpend: { ...month.toSpend, total, left },
  };
};

export type NextStep =
  | { kind: 'addIncome' }
  | { kind: 'lower'; item: AllocationMonth }
  | { kind: 'payday'; toMove: number }
  | { kind: 'none' };

// The one thing worth doing now, the most pressing first.
export const nextStepFor = (month: PlanMonth, now: Date): NextStep => {
  const today = toIsoDate(now);
  const due = month.incomes.filter((income) => income.date <= today);
  const toMove = listTransfers(month)
    .filter((item) => false === isFunded(item))
    .reduce((total, item) => total + item.planned, 0);
  const isSorted =
    0 === toMove && due.every((income) => true === income.isReceived);

  if (0 === month.incomes.length) {
    return { kind: 'addIncome' };
  } else if (0 > month.toSpend.total) {
    return { kind: 'lower', item: easiestToLower(month.allocations) };
  } else if (0 < due.length && false === isSorted) {
    return { kind: 'payday', toMove };
  } else {
    return { kind: 'none' };
  }
};

// Savings are a choice, a bill is not. Limits take nothing from the income, so
// lowering one would not help.
const easiestToLower = (items: AllocationMonth[]): AllocationMonth => {
  const bySize = [...items]
    .filter((item) => false === isLimit(item.allocation.kind))
    .sort((left, right) => right.planned - left.planned);

  return (
    bySize.find(
      (item) =>
        GROUP_KINDS.savings.includes(item.allocation.kind) && 0 < item.planned,
    ) ?? bySize[0]
  );
};
