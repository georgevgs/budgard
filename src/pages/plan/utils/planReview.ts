import {
  buildPlanMonth,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import { createLinkChange } from '@/common/hooks/dataOps/helpers';
import type { TranslateFunction } from '@/constants/translate';
import { buildStarterPlan } from '@/pages/plan/utils/starterPlan';
import type { NewAllocation, PlanAllocation } from '@/types/BudgetPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

export type PlanChange = {
  updated: { id: string; amount_minor: number }[];
  created: NewAllocation[];
  billLinks: { allocationId: string; ids: string[] }[];
};

export type PlanReview = { change: PlanChange; month: PlanMonth };

type ReviewInput = {
  ledger: PlanLedger;
  // What each saving gets, in minor units. One left out keeps its amount.
  amounts: Record<string, number>;
  // For a plan that has no savings yet, in minor units.
  firstSavings: number;
  now: Date;
  t: TranslateFunction;
};

// The setup's questions asked again. Bills the plan does not hold yet join it,
// savings take the new amounts, everything else stays as it is.
export const buildPlanReview = (input: ReviewInput): PlanReview => {
  const { ledger, now, t } = input;
  const live = liveAllocations(ledger);
  const starter = buildStarterPlan({
    savings: input.firstSavings,
    recurringExpenses: listLooseBills(ledger),
    currency: ledger.plan.currency,
    now,
    t,
  });
  const placed = starter.allocations.map((draft) => ({
    draft,
    host: findHostOrNull(live, draft),
  }));
  const updated = live
    .map((allocation) => ({
      id: allocation.id,
      amount_minor:
        (input.amounts[allocation.id] ?? allocation.amount_minor) +
        joiningAmount(allocation, placed),
    }))
    .filter((next) =>
      live.some(
        (allocation) =>
          next.id === allocation.id &&
          next.amount_minor !== allocation.amount_minor,
      ),
    );
  const created = placed
    .filter((item) => null === item.host)
    .map((item) => ({
      ...item.draft,
      position: item.draft.position + nextPosition(ledger),
    }));
  const change = {
    updated,
    created,
    billLinks: starter.billLinks.map((link) => ({
      ...link,
      allocationId: placeOf(link.allocationId, placed),
    })),
  };

  return { change, month: buildPlanMonth(applyChange(ledger, change), now) };
};

export const isUnchanged = (change: PlanChange): boolean =>
  0 === change.updated.length &&
  0 === change.created.length &&
  0 === change.billLinks.length;

// Active bills that no part of the plan pays for.
export const listLooseBills = (ledger: PlanLedger): RecurringExpense[] => {
  const ids = liveAllocations(ledger).map((allocation) => allocation.id);

  return ledger.recurringExpenses.filter(
    (bill) => bill.active && false === ids.includes(bill.allocation_id ?? ''),
  );
};

type Placed = { draft: NewAllocation; host: PlanAllocation | null };

const liveAllocations = (ledger: PlanLedger): PlanAllocation[] =>
  ledger.allocations.filter((allocation) => false === allocation.is_archived);

// Monthly bills share one amount. Money saved up is often for one bill, so
// only the plan's own yearly bills take another one in.
const findHostOrNull = (
  live: PlanAllocation[],
  draft: NewAllocation,
): PlanAllocation | null =>
  live.find(
    (allocation) =>
      draft.kind === allocation.kind &&
      draft.cadence === allocation.cadence &&
      ('fixed' === draft.kind || draft.name === allocation.name),
  ) ?? null;

const joiningAmount = (allocation: PlanAllocation, placed: Placed[]): number =>
  placed
    .filter((item) => allocation === item.host)
    .reduce((total, item) => total + item.draft.amount_minor, 0);

const placeOf = (draftId: string, placed: Placed[]): string => {
  const match = placed.find((item) => draftId === item.draft.id);
  if (undefined !== match && null !== match.host) {
    return match.host.id;
  } else {
    return draftId;
  }
};

const nextPosition = (ledger: PlanLedger): number =>
  Math.max(-1, ...ledger.allocations.map((item) => item.position)) + 1;

const applyChange = (ledger: PlanLedger, change: PlanChange): PlanLedger => ({
  ...ledger,
  allocations: [
    ...ledger.allocations.map((allocation) => ({
      ...allocation,
      ...change.updated.find((next) => next.id === allocation.id),
    })),
    ...change.created.map((draft) => ({
      ...draft,
      user_id: '',
      created_at: '',
    })),
  ],
  recurringExpenses: createLinkChange(change.billLinks).apply(
    ledger.recurringExpenses,
  ),
});
