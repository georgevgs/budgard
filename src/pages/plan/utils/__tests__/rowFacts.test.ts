import { describe, expect, it } from 'vitest';
import type { AllocationMonth, PlanLedger } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import { billProgressOf } from '@/pages/plan/utils/billProgress';
import { describeRow } from '@/pages/plan/utils/rowFacts';
import type { AllocationKind } from '@/types/BudgetPlan';

const NOW = new Date(2026, 5, 17);

const t = ((key: string, values: Record<string, unknown> = {}) =>
  [key.replace('fullPlan.row.', ''), ...Object.values(values)].join(
    ' ',
  )) as unknown as TranslateFunction;

const facts = (
  kind: AllocationKind,
  figures: { planned: number; left: number },
  fields: Partial<Parameters<typeof describeRow>[0]> = {},
) =>
  describeRow({
    item: {
      allocation: { id: 'a', name: 'Trip', kind },
      ...figures,
    } as unknown as AllocationMonth,
    target: null,
    needed: 0,
    bills: { paid: 0, count: 0, next: null },
    format: (minor) => minor.toString(),
    toDay: (date) => date.getDate().toString(),
    t,
    ...fields,
  });

describe('describeRow', () => {
  it('drains the bar of spending money', () => {
    expect(facts('flexible', { planned: 200, left: 50 })).toMatchObject({
      main: 'left 50',
      note: 'of 200',
      share: 0.25,
    });
  });

  it('says how far over it went, for bills too', () => {
    expect(facts('flexible', { planned: 200, left: -30 }).main).toBe('over 30');
    expect(facts('fixed', { planned: 200, left: -30 }).main).toBe('over 30');
  });

  it('offers the needed amount only to a target that is behind', () => {
    const target = { name: 'Trip', date: new Date(2026, 8, 1), amount: 1000 };
    const saving = { planned: 100, left: 400 };

    expect(facts('goal', saving, { target, needed: 150 })).toMatchObject({
      main: 'saved 400',
      side: 'behind',
      share: 0.4,
      fix: 150,
    });
    expect(facts('goal', saving, { target, needed: 100 })).toMatchObject({
      side: 'onTrack',
      fix: null,
    });
  });
});

describe('billProgressOf', () => {
  const bill = (id: string, day: string, allocationId: string) => ({
    id,
    description: id,
    amount: 10,
    frequency: 'monthly',
    start_date: `2026-06-${day}`,
    active: true,
    allocation_id: allocationId,
  });
  const charge = (amount: number, date: string) => ({
    amount,
    date,
    recurring_expense_id: 'net',
  });

  it('counts charges that went out, not their refunds or other bills', () => {
    const ledger = {
      recurringExpenses: [
        { ...bill('net', '05', 'home'), last_generated_date: '2026-06-05' },
        bill('rent', '28', 'home'),
        bill('power', '20', 'home'),
        bill('gym', '19', 'other'),
      ],
      expenses: [charge(10, '2026-06-05'), charge(-10, '2026-06-09')],
    } as unknown as PlanLedger;

    expect(billProgressOf('home', ledger, NOW)).toEqual({
      paid: 1,
      count: 3,
      next: { name: 'power', date: new Date(2026, 5, 20) },
    });
  });
});
