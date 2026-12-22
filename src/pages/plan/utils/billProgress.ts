import { endOfMonth, startOfMonth } from 'date-fns';
import type { PlanLedger } from '@/constants/budgetPlan';
import { isWithin, monthRange } from '@/constants/planPeriods';
import {
  buildGeneratedCharges,
  collectPendingOccurrences,
} from '@/constants/recurring';

export type BillProgress = {
  paid: number;
  count: number;
  next: { name: string; date: Date } | null;
};

// How many of this month's charges went out, for the bills an allocation pays.
export const billProgressOf = (
  allocationId: string,
  ledger: PlanLedger,
  now: Date,
): BillProgress => {
  const bills = ledger.recurringExpenses.filter(
    (bill) => allocationId === bill.allocation_id,
  );
  const ids = bills.map((bill) => bill.id);
  // A refund is a negative row, it does not make a charge.
  const charges = ledger.expenses
    .filter((row) => isWithin(row.date, monthRange(now)) && 0 < row.amount)
    .filter((row) => ids.includes(row.recurring_expense_id ?? ''));
  const generated = buildGeneratedCharges(charges);
  const pending = bills
    .map((bill) =>
      collectPendingOccurrences(
        bill,
        { from: startOfMonth(now), to: endOfMonth(now), includeFrom: true },
        generated,
      ).map((date) => ({ name: bill.description, date })),
    )
    .flat()
    .sort((left, right) => left.date.getTime() - right.date.getTime());

  return {
    paid: generated.size,
    count: generated.size + pending.length,
    next: pending[0] ?? null,
  };
};
