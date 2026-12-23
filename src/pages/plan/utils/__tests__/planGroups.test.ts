import { describe, expect, it } from 'vitest';
import {
  spendingTotal,
  type AllocationMonth,
  type PlanMonth,
} from '@/constants/budgetPlan';
import { listGroups, nextStepFor } from '@/pages/plan/utils/planGroups';
import { listTransfers, staysInMain } from '@/pages/plan/utils/payday';
import type { AllocationKind } from '@/types/BudgetPlan';

const NOW = new Date(2026, 5, 17);

const item = (
  id: string,
  kind: AllocationKind,
  planned: number,
  fields: { funded?: number; source?: string } = {},
): AllocationMonth =>
  ({
    allocation: {
      id,
      name: id,
      kind,
      payment_source_id: fields.source ?? null,
    },
    planned,
    spent: 0,
    funded: fields.funded ?? 0,
    left: planned,
    shortfall: 0,
  }) as unknown as AllocationMonth;

const monthOf = (
  allocations: AllocationMonth[],
  income: { amount: number; date: string; isReceived: boolean } = {
    amount: 2000,
    date: '2026-06-10',
    isReceived: true,
  },
): PlanMonth => {
  const total = spendingTotal(income.amount, allocations);

  return {
    month: '2026-06-01',
    incomes: [income],
    incomeReceived: income.amount,
    incomeExpected: 0,
    toSpend: { total, left: total },
    allocations,
  } as unknown as PlanMonth;
};

describe('listGroups', () => {
  it('puts the five kinds in three groups', () => {
    const groups = listGroups(
      monthOf([
        item('food', 'flexible', 100),
        item('rent', 'fixed', 200),
        item('car', 'reserve', 30),
        item('trip', 'goal', 40),
        item('fund', 'investment', 50),
      ]),
    );

    expect(groups.map((group) => [group.id, group.planned])).toEqual([
      ['bills', 230],
      ['savings', 90],
      ['spending', 100],
    ]);
  });
});

describe('nextStepFor', () => {
  it('asks to lower savings before anything else, not a larger bill or limit', () => {
    const step = nextStepFor(
      monthOf([
        item('rent', 'fixed', 1500, { source: 'home' }),
        item('food', 'flexible', 900),
        item('trip', 'goal', 300),
        item('fund', 'investment', 400),
      ]),
      NOW,
    );

    expect(step).toMatchObject({
      kind: 'lower',
      item: { allocation: { id: 'fund' } },
    });
  });

  it('points at Payday while a transfer waits', () => {
    const month = monthOf([
      item('food', 'flexible', 300),
      item('trip', 'goal', 200),
      item('rent', 'fixed', 500, { source: 'home', funded: 500 }),
    ]);

    expect(nextStepFor(month, NOW)).toEqual({ kind: 'payday', toMove: 200 });
  });

  it('waits for the day the income is due', () => {
    const month = monthOf([item('trip', 'goal', 200)], {
      amount: 2000,
      date: '2026-06-25',
      isReceived: false,
    });

    expect(nextStepFor(month, NOW)).toEqual({ kind: 'none' });
  });

  it('asks about an income that is due and not confirmed', () => {
    const month = monthOf([item('food', 'flexible', 2000)], {
      amount: 2000,
      date: '2026-06-17',
      isReceived: false,
    });

    expect(nextStepFor(month, NOW)).toEqual({ kind: 'payday', toMove: 0 });
  });

  it('leaves money without a limit alone, it is there to spend', () => {
    expect(nextStepFor(monthOf([item('food', 'flexible', 200)]), NOW)).toEqual({
      kind: 'none',
    });
  });

  it('starts with the income when there is none', () => {
    const month = { ...monthOf([]), incomes: [] };

    expect(nextStepFor(month, NOW)).toEqual({ kind: 'addIncome' });
  });
});

describe('listTransfers', () => {
  it('leaves out money that is spent from the main account', () => {
    const month = monthOf([
      item('food', 'flexible', 300),
      item('card', 'flexible', 100, { source: 'card' }),
      item('fund', 'investment', 200),
    ]);

    expect(listTransfers(month).map((row) => row.allocation.id)).toEqual([
      'card',
      'fund',
    ]);
    expect(staysInMain(month)).toBe(1700);
  });
});
