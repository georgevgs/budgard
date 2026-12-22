import {
  plannedFor,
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

const GROUP_IDS: readonly PlanGroupId[] = ['spending', 'bills', 'savings'];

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
  const allocated = allocations.reduce(
    (total, item) => total + item.planned,
    0,
  );

  return {
    ...month,
    allocations,
    allocated,
    unallocated: month.unallocated + month.allocated - allocated,
  };
};

export type NextStep =
  | { kind: 'addIncome' }
  | { kind: 'lower'; item: AllocationMonth }
  | { kind: 'payday'; toMove: number }
  | { kind: 'planRest' }
  | { kind: 'none' };

// The one action the screen leads with, the most pressing first.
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
  } else if (0 > month.unallocated) {
    return { kind: 'lower', item: easiestToLower(month.allocations) };
  } else if (0 < due.length && false === isSorted) {
    return { kind: 'payday', toMove };
  } else if (0 < month.unallocated) {
    return { kind: 'planRest' };
  } else {
    return { kind: 'none' };
  }
};

// Spending money is a choice, a bill is not. Only a plan without any spending
// money points at something else.
const easiestToLower = (items: AllocationMonth[]): AllocationMonth => {
  const bySize = [...items].sort((left, right) => right.planned - left.planned);

  return (
    bySize.find(
      (item) => 'flexible' === item.allocation.kind && 0 < item.planned,
    ) ?? bySize[0]
  );
};
