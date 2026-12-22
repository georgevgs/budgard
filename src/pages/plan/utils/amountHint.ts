import type { AllocationMonth, PlanLedger } from '@/constants/budgetPlan';
import { carriesOver, resolveAllocationIdOrNull } from '@/constants/budgetPlan';
import { toMinorUnits } from '@/constants/money';
import {
  billsPerMonth,
  neededPerMonth,
  savingTargetOrNull,
} from '@/constants/planBills';
import { getRecentCategoryAverages } from '@/pages/plan/utils/recentCategoryAverages';

export type AmountHint =
  | { kind: 'needed'; amount: number; date: Date }
  | { kind: 'bills'; amount: number; count: number }
  | { kind: 'average'; amount: number };

// The one amount worth suggesting: what a dated target needs, what the bills
// add up to, or what was really spent.
export const amountHintOrNull = (
  item: AllocationMonth,
  ledger: PlanLedger,
  now: Date,
): AmountHint | null => {
  const { allocation } = item;
  const { currency } = ledger.plan;
  const bills = ledger.recurringExpenses.filter(
    (bill) => bill.active && allocation.id === bill.allocation_id,
  );
  if (carriesOver(allocation.kind)) {
    const target = savingTargetOrNull(item, bills, now, currency);
    if (null !== target && null !== target.date) {
      const amount = neededPerMonth(target, item, now);

      return whenPositiveOrNull({ kind: 'needed', amount, date: target.date });
    } else {
      return null;
    }
  } else if (0 < bills.length) {
    const amount = billsPerMonth(bills, currency);

    return whenPositiveOrNull({ kind: 'bills', amount, count: bills.length });
  } else {
    return whenPositiveOrNull({
      kind: 'average',
      amount: averageSpent(item, ledger, now),
    });
  }
};

const whenPositiveOrNull = (hint: AmountHint): AmountHint | null => {
  if (0 < hint.amount) {
    return hint;
  } else {
    return null;
  }
};

const WEEKS_A_YEAR = 52;
const MONTHS_A_YEAR = 12;

// The averages group by category, so every row is filed under the allocation
// that paid for it instead.
const averageSpent = (
  { allocation }: AllocationMonth,
  ledger: PlanLedger,
  now: Date,
): number => {
  const { currency } = ledger.plan;
  const rows = ledger.expenses.map((expense) => ({
    ...expense,
    category_id: resolveAllocationIdOrNull(
      expense,
      ledger.recurringExpenses,
      ledger.categories,
    ),
  }));
  const monthly =
    getRecentCategoryAverages(rows, now, currency).get(allocation.id) ?? 0;
  if ('weekly' === allocation.cadence) {
    return toMinorUnits(
      Math.ceil((monthly * MONTHS_A_YEAR) / WEEKS_A_YEAR),
      currency,
    );
  } else {
    return toMinorUnits(monthly, currency);
  }
};
