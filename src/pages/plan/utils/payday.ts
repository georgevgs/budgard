import {
  carriesOver,
  type AllocationMonth,
  type PlanMonth,
} from '@/constants/budgetPlan';
import type { PaymentSource } from '@/types/BudgetPlan';

// One transfer in the bank: everything that goes to the same account, or one
// thing put aside that has no account of its own.
export type Transfer = {
  id: string;
  source: PaymentSource | null;
  items: AllocationMonth[];
  total: number;
  isDone: boolean;
};

// Money moves when it has an account of its own or is put aside. The rest is
// spent from the main account, so there is nothing to transfer.
export const listTransfers = (month: PlanMonth): AllocationMonth[] =>
  month.allocations
    .filter((item) => 0 < item.planned || 0 < item.funded)
    .filter(
      (item) =>
        null !== item.allocation.payment_source_id ||
        carriesOver(item.allocation.kind),
    );

export const staysInMain = (month: PlanMonth): number =>
  month.incomeReceived +
  month.incomeExpected -
  listTransfers(month).reduce((total, item) => total + amountOf(item), 0);

export const isFunded = (item: AllocationMonth): boolean => 0 < item.funded;

export const groupTransfers = (
  month: PlanMonth,
  sources: PaymentSource[],
): Transfer[] => {
  const moving = listTransfers(month);
  const toAccounts = sources.reduce<Transfer[]>(
    (all, source) => [
      ...all,
      ...splitByDone(
        source,
        moving.filter(
          (item) => source.id === item.allocation.payment_source_id,
        ),
      ),
    ],
    [],
  );
  const loose = moving
    .filter((item) => null === item.allocation.payment_source_id)
    .map((item) => transferOf(item.allocation.id, null, [item]));

  return [...toAccounts, ...loose];
};

// What was added after payday is a transfer of its own, the one already made
// stays ticked. A single transfer keeps the plain id, so a tick keeps focus.
const splitByDone = (
  source: PaymentSource,
  items: AllocationMonth[],
): Transfer[] => {
  const done = items.filter(isFunded);
  const waiting = items.filter((item) => false === isFunded(item));
  if (0 < done.length && 0 < waiting.length) {
    return [
      transferOf(source.id, source, done),
      transferOf(`${source.id}-added`, source, waiting),
    ];
  } else if (0 < items.length) {
    return [transferOf(source.id, source, items)];
  } else {
    return [];
  }
};

const transferOf = (
  id: string,
  source: PaymentSource | null,
  items: AllocationMonth[],
): Transfer => ({
  id,
  source,
  items,
  total: items.reduce((total, item) => total + amountOf(item), 0),
  isDone: items.every(isFunded),
});

export const amountOf = (item: AllocationMonth): number => {
  if (isFunded(item)) {
    return item.funded;
  } else {
    return item.planned;
  }
};
