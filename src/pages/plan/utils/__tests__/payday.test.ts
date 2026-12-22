import { describe, expect, it } from 'vitest';
import type { AllocationMonth, PlanMonth } from '@/constants/budgetPlan';
import { groupTransfers } from '@/pages/plan/utils/payday';
import type { AllocationKind, PaymentSource } from '@/types/BudgetPlan';

const HOME = { id: 'home', name: 'Home' } as PaymentSource;
const SAVINGS = { id: 'savings', name: 'Savings' } as PaymentSource;

const item = (
  id: string,
  kind: AllocationKind,
  source: string | null,
  planned: number,
  funded = 0,
): AllocationMonth =>
  ({
    allocation: { id, name: id, kind, payment_source_id: source },
    planned,
    funded,
  }) as AllocationMonth;

const transfersOf = (allocations: AllocationMonth[]) =>
  groupTransfers({ allocations } as PlanMonth, [HOME, SAVINGS]).map(
    ({ id, items, total, isDone }) => ({
      id,
      items: items.map((part) => part.allocation.id),
      total,
      isDone,
    }),
  );

describe('groupTransfers', () => {
  it('makes one transfer per account, and one per thing without an account', () => {
    expect(
      transfersOf([
        item('car', 'reserve', 'savings', 40),
        item('food', 'flexible', null, 500),
        item('fund', 'investment', null, 250),
        item('extra', 'goal', null, 10),
        item('trip', 'goal', 'savings', 150),
        item('rent', 'fixed', 'home', 700),
      ]),
    ).toEqual([
      { id: 'home', items: ['rent'], total: 700, isDone: false },
      { id: 'savings', items: ['car', 'trip'], total: 190, isDone: false },
      { id: 'fund', items: ['fund'], total: 250, isDone: false },
      { id: 'extra', items: ['extra'], total: 10, isDone: false },
    ]);
  });

  it('keeps what was moved at its amount and adds the rest as a new one', () => {
    expect(
      transfersOf([
        item('car', 'reserve', 'savings', 40),
        item('trip', 'goal', 'savings', 200, 150),
      ]),
    ).toEqual([
      { id: 'savings', items: ['trip'], total: 150, isDone: true },
      { id: 'savings-added', items: ['car'], total: 40, isDone: false },
    ]);
  });
});
