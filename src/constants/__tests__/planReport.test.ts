import { describe, expect, it } from 'vitest';
import { buildPlanMonth, type PlanLedger } from '@/constants/budgetPlan';
import { billsPerMonth, neededPerMonth } from '@/constants/planBills';
import {
  reportOfMonth,
  reportOfSnapshot,
  staleSnapshots,
} from '@/constants/planReport';
import type { PlanAllocation, PlanSnapshot } from '@/types/BudgetPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

const NOW = new Date(2026, 5, 17);

const car: PlanAllocation = {
  id: 'car',
  user_id: 'u',
  name: 'Car',
  icon: null,
  kind: 'reserve',
  cadence: 'monthly',
  amount_minor: 5000,
  payment_source_id: null,
  opening_minor: 0,
  starts_on: '2026-04-01',
  target_minor: null,
  target_date: null,
  position: 0,
  is_archived: false,
  created_at: '',
};

const books = (fields: Partial<PlanLedger> = {}): PlanLedger => ({
  plan: {
    id: 'p',
    user_id: 'u',
    is_enabled: true,
    allowance_period: 'monthly',
    currency: 'EUR',
    created_at: '2026-04-10T09:00:00Z',
    updated_at: '',
  },
  allocations: [car],
  fundings: [
    {
      id: 'f',
      user_id: 'u',
      allocation_id: 'car',
      month: '2026-04-01',
      amount_minor: 5000,
    },
  ],
  snapshots: [],
  sources: [],
  expenses: [],
  incomes: [],
  recurringExpenses: [],
  recurringIncomes: [],
  categories: [],
  ...fields,
});

const store = (ledger: PlanLedger): PlanSnapshot[] =>
  staleSnapshots(ledger, NOW).map((draft) => ({
    ...draft,
    id: draft.month,
    user_id: 'u',
  }));

describe('snapshots', () => {
  it('closes every month since the plan began and never the open one', () => {
    const months = staleSnapshots(books(), NOW).map((draft) => draft.month);

    expect(months).toEqual(['2026-04-01', '2026-05-01']);
  });

  it('writes nothing once the months are stored, whatever the key order', () => {
    const snapshots = store(books()).map((snapshot) => ({
      ...snapshot,
      actual: {
        allocations: snapshot.actual.allocations,
        unassigned: snapshot.actual.unassigned,
        income: snapshot.actual.income,
      },
    }));

    expect(staleSnapshots(books({ snapshots }), NOW)).toEqual([]);
  });

  it('keeps the old plan after an edit and follows a late expense', () => {
    const snapshots = store(books());
    const edited = books({
      snapshots,
      allocations: [{ ...car, amount_minor: 9999, is_archived: true }],
      expenses: [
        {
          id: 'e',
          user_id: 'u',
          amount: 20,
          description: 'Tyres',
          date: '2026-05-03',
          created_at: '',
          allocation_id: 'car',
        },
      ],
    });
    const stale = staleSnapshots(edited, NOW);

    expect(stale.map((draft) => draft.month)).toEqual(['2026-05-01']);
    expect(stale[0].planned.allocations[0].planned).toBe(5000);
    expect(stale[0].actual.allocations.car.balance).toBe(3000);
  });

  it('reports money put in as the actual of a saving', () => {
    const report = reportOfSnapshot(store(books())[0]);

    expect(report.planned).toBe(5000);
    expect(report.actual).toBe(5000);
  });
});

describe('the report', () => {
  it('counts a limit inside what was spent, never on top of it', () => {
    const spent = (
      id: string,
      amount: number,
      allocationId: string | null,
    ) => ({
      id,
      user_id: 'u',
      amount,
      description: '',
      date: '2026-06-03',
      created_at: '',
      allocation_id: allocationId,
    });
    const ledger = books({
      allocations: [
        car,
        { ...car, id: 'food', kind: 'flexible', amount_minor: 30_000 },
      ],
      fundings: [],
      expenses: [spent('a', 100, 'food'), spent('b', 20, null)],
      incomes: [{ ...spent('c', 1000, null), type: 'income' }],
    });
    const report = reportOfMonth(buildPlanMonth(ledger, NOW));

    expect(report.toSpend).toEqual({ planned: 95_000, actual: 12_000 });
    expect(report.limits.map((row) => row.actual)).toEqual([10_000]);
    expect(report.planned).toBe(100_000);
    expect(report.actual).toBe(12_000);
  });
});

describe('saving up for bills', () => {
  const bill = (fields: Partial<RecurringExpense>): RecurringExpense => ({
    id: 'b',
    user_id: 'u',
    amount: 100,
    description: 'Insurance',
    frequency: 'yearly',
    start_date: '2026-09-10',
    created_at: '',
    active: true,
    ...fields,
  });

  it('rounds the share of quarterly, yearly and multi-year bills up', () => {
    const bills = [
      bill({}),
      bill({ frequency: 'quarterly', amount: 90 }),
      bill({ interval_count: 3, amount: 360 }),
    ];

    // 8.33 and a third of a cent, 30.00 and 10.00.
    expect(billsPerMonth(bills, 'EUR')).toBe(4834);
  });

  it('asks for more when the date is close, this month included', () => {
    const item = {
      allocation: car,
      planned: 5000,
      spent: 0,
      funded: 1000,
      left: 3000,
      shortfall: 0,
    };
    const target = { name: 'x', date: new Date(2026, 8, 10), amount: 10_000 };

    // 80 is missing before this month's money, over June to September.
    expect(neededPerMonth(target, item, NOW)).toBe(2000);
    expect(
      neededPerMonth({ ...target, date: new Date(2026, 5, 1) }, item, NOW),
    ).toBe(8000);
  });
});
