import type { AllocationMonth, PlanMonth } from '@/constants/budgetPlan';
import type { PaymentSource } from '@/types/BudgetPlan';

export type PaydayGroup = {
  source: PaymentSource | null;
  items: AllocationMonth[];
  total: number;
};

// An allocation with nothing planned and nothing confirmed has no transfer.
export const listTransfers = (month: PlanMonth): AllocationMonth[] =>
  month.allocations.filter((item) => 0 < item.planned || 0 < item.funded);

export const isFunded = (item: AllocationMonth): boolean => 0 < item.funded;

export const groupBySource = (
  month: PlanMonth,
  sources: PaymentSource[],
): PaydayGroup[] => {
  const transfers = listTransfers(month);
  const named = sources.map((source) =>
    groupOf(
      source,
      transfers.filter(
        (item) => source.id === item.allocation.payment_source_id,
      ),
    ),
  );
  const loose = groupOf(
    null,
    transfers.filter((item) => null === item.allocation.payment_source_id),
  );

  return [...named, loose].filter((group) => 0 < group.items.length);
};

export const countPaydaySteps = (
  month: PlanMonth,
): { done: number; count: number } => {
  const transfers = listTransfers(month);
  const received = month.incomes.filter((income) => income.isReceived);

  return {
    done: received.length + transfers.filter(isFunded).length,
    count: month.incomes.length + transfers.length,
  };
};

const groupOf = (
  source: PaymentSource | null,
  items: AllocationMonth[],
): PaydayGroup => ({
  source,
  items,
  total: items.reduce((total, item) => total + amountOf(item), 0),
});

export const amountOf = (item: AllocationMonth): number => {
  if (isFunded(item)) {
    return item.funded;
  } else {
    return item.planned;
  }
};
