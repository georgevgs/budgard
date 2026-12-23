import { describe, expect, it } from 'vitest';
import { buildPlanMonth, type PlanLedger } from '@/constants/budgetPlan';
import type { PlanAllocation } from '@/types/BudgetPlan';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

// June 2026 starts on a Monday and has five of them.
const NOW = new Date(2026, 5, 17);

const allocation = (fields: Partial<PlanAllocation>): PlanAllocation => ({
  id: 'spend',
  user_id: 'u',
  name: 'Everyday',
  icon: null,
  kind: 'flexible',
  cadence: 'monthly',
  amount_minor: 60_000,
  payment_source_id: null,
  opening_minor: 0,
  starts_on: '2026-01-01',
  target_minor: null,
  target_date: null,
  position: 0,
  is_archived: false,
  created_at: '2026-01-01T00:00:00Z',
  ...fields,
});

const expense = (fields: Partial<Expense>): Expense => ({
  id: 'e',
  user_id: 'u',
  amount: 10,
  description: 'Shop',
  date: '2026-06-10',
  type: 'expense',
  created_at: '2026-06-10T10:00:00Z',
  ...fields,
});

const salary: RecurringExpense = {
  id: 'salary',
  user_id: 'u',
  amount: 2000,
  description: 'Salary',
  frequency: 'monthly',
  start_date: '2026-01-25',
  last_generated_date: '2026-05-25',
  created_at: '2026-01-01T00:00:00Z',
  active: true,
  type: 'income',
};

const ledger = (fields: Partial<PlanLedger>): PlanLedger => ({
  plan: {
    id: 'p',
    user_id: 'u',
    is_enabled: true,
    allowance_period: 'monthly',
    currency: 'EUR',
    created_at: '',
    updated_at: '',
  },
  allocations: [allocation({})],
  fundings: [],
  snapshots: [],
  sources: [],
  expenses: [],
  incomes: [],
  recurringExpenses: [],
  recurringIncomes: [],
  categories: [],
  ...fields,
});

const weeklyPlan = { ...ledger({}).plan, allowance_period: 'weekly' as const };

const funding = (allocationId: string, month: string, amount: number) => ({
  id: `${allocationId}-${month}`,
  user_id: 'u',
  allocation_id: allocationId,
  month,
  amount_minor: amount,
});

describe('income', () => {
  it('adds several sources and a one-off bonus into what there is to spend', () => {
    const bonus = {
      ...salary,
      id: 'bonus',
      amount: 500,
      start_date: '2026-06-20',
      end_date: '2026-06-20',
      last_generated_date: undefined,
    };
    const result = buildPlanMonth(
      ledger({ recurringIncomes: [salary, bonus] }),
      NOW,
    );

    expect(result.incomeExpected).toBe(250_000);
    expect(result.incomeReceived).toBe(0);
    // The limit of 600 sits inside it and takes nothing off.
    expect(result.toSpend.total).toBe(250_000);
  });

  it('counts a generated income once, and as received only when confirmed', () => {
    const row = expense({
      id: 'i',
      type: 'income',
      amount: 2000,
      date: '2026-06-25',
      recurring_expense_id: 'salary',
    });
    const waiting = buildPlanMonth(
      ledger({ recurringIncomes: [salary], incomes: [row] }),
      NOW,
    );
    const confirmed = buildPlanMonth(
      ledger({
        recurringIncomes: [salary],
        incomes: [{ ...row, amount: 2100, confirmed_at: '2026-06-25' }],
      }),
      NOW,
    );

    expect(waiting.incomeExpected).toBe(200_000);
    expect(waiting.incomeReceived).toBe(0);
    expect(confirmed.incomeExpected).toBe(0);
    expect(confirmed.incomeReceived).toBe(210_000);
  });

  it('does not expect an excluded income again', () => {
    const row = expense({
      type: 'income',
      amount: 2000,
      date: '2026-06-25',
      recurring_expense_id: 'salary',
      is_excluded: true,
    });
    const result = buildPlanMonth(
      ledger({ recurringIncomes: [salary], incomes: [row] }),
      NOW,
    );

    expect(result.incomeExpected + result.incomeReceived).toBe(0);
  });
});

describe('assignment', () => {
  it('prefers the row, then its schedule, then its category', () => {
    const result = buildPlanMonth(
      ledger({
        allocations: [
          allocation({ id: 'row' }),
          allocation({ id: 'schedule' }),
          allocation({ id: 'category' }),
        ],
        recurringExpenses: [
          { ...salary, id: 'bill', type: 'expense', allocation_id: 'schedule' },
        ],
        categories: [
          {
            id: 'c',
            name: '',
            color: '',
            icon: null,
            user_id: 'u',
            created_at: '',
            allocation_id: 'category',
          },
        ],
        expenses: [
          expense({ amount: 1, category_id: 'c' }),
          expense({
            amount: 2,
            category_id: 'c',
            recurring_expense_id: 'bill',
          }),
          expense({
            amount: 4,
            category_id: 'c',
            recurring_expense_id: 'bill',
            allocation_id: 'row',
          }),
        ],
      }),
      NOW,
    );

    expect(result.allocations.map((item) => item.spent)).toEqual([
      400, 200, 100,
    ]);
  });

  it('nets refunds and ignores transfers', () => {
    const result = buildPlanMonth(
      ledger({
        expenses: [
          expense({ amount: 80.1, allocation_id: 'spend' }),
          expense({ amount: -30.05, allocation_id: 'spend' }),
          expense({ amount: 500, allocation_id: 'spend', is_excluded: true }),
        ],
      }),
      NOW,
    );

    expect(result.allowance.left).toBe(60_000 - 5005);
  });

  it('takes unassigned and archived spending out of the allowance', () => {
    const result = buildPlanMonth(
      ledger({
        allocations: [
          allocation({}),
          allocation({ id: 'old', is_archived: true }),
        ],
        expenses: [
          expense({ amount: 10 }),
          expense({ amount: 5, allocation_id: 'old' }),
        ],
      }),
      NOW,
    );

    expect(result.unassigned).toBe(1500);
    expect(result.allowance.left).toBe(58_500);
  });
});

describe('weekly allowance', () => {
  it('counts a weekly amount once per Monday in the month', () => {
    const result = buildPlanMonth(
      ledger({
        allocations: [allocation({ cadence: 'weekly', amount_minor: 10_000 })],
      }),
      NOW,
    );

    expect(result.allocations[0].planned).toBe(50_000);
  });

  it('counts what was spent before the week and ends it on Sunday', () => {
    const result = buildPlanMonth(
      ledger({
        plan: weeklyPlan,
        allocations: [allocation({ cadence: 'weekly', amount_minor: 10_000 })],
        expenses: [
          expense({ amount: 90, date: '2026-06-14', allocation_id: 'spend' }),
          expense({ amount: 30, date: '2026-06-15', allocation_id: 'spend' }),
        ],
      }),
      NOW,
    );

    expect(result.allowance.range).toEqual({
      from: '2026-06-15',
      to: '2026-06-21',
    });
    // 500 less 90, seven of the sixteen days left, less this week's 30.
    expect(result.allowance.left).toBe(17_937 - 3000);
  });

  it('shares the month over the days it has left', () => {
    // 600 less 100 already spent, seven of the sixteen days from the 15th on.
    const result = buildPlanMonth(
      ledger({
        plan: weeklyPlan,
        expenses: [
          expense({ amount: 100, date: '2026-06-03', allocation_id: 'spend' }),
          expense({ amount: 20, date: '2026-06-16', allocation_id: 'spend' }),
        ],
      }),
      NOW,
    );

    expect(result.allowance.total).toBe(21_875);
    expect(result.allowance.left).toBe(19_875);
  });
});

describe('what there is to spend', () => {
  const plan = {
    recurringIncomes: [salary],
    allocations: [
      allocation({ amount_minor: 30_000 }),
      allocation({ id: 'rent', kind: 'fixed', amount_minor: 70_000 }),
      allocation({ id: 'pot', kind: 'goal', amount_minor: 20_000 }),
    ],
  };

  it('is the income less bills and savings, a limit takes nothing off', () => {
    const { toSpend } = buildPlanMonth(ledger(plan), NOW);

    expect(toSpend.total).toBe(110_000);
    expect(toSpend.left).toBe(110_000);
  });

  it('goes down with every expense but a planned bill', () => {
    const result = buildPlanMonth(
      ledger({
        ...plan,
        expenses: [
          expense({ amount: 700, allocation_id: 'rent' }),
          expense({ amount: 40, allocation_id: 'spend' }),
          expense({ amount: 15 }),
        ],
      }),
      NOW,
    );

    expect(result.toSpend.left).toBe(104_500);
  });

  it('goes below zero when bills and savings take more than comes in', () => {
    const result = buildPlanMonth(
      ledger({ ...plan, recurringIncomes: [{ ...salary, amount: 800 }] }),
      NOW,
    );

    expect(result.toSpend.total).toBe(-10_000);
  });

  it('gives a week the month cuts short its own days only', () => {
    // Monday the 29th and Tuesday the 30th are all that is left of June.
    const { thisWeek, toSpend } = buildPlanMonth(
      ledger(plan),
      new Date(2026, 5, 30),
    );

    expect(thisWeek.range).toEqual({ from: '2026-06-29', to: '2026-06-30' });
    expect(thisWeek.left).toBe(toSpend.left);
  });
});

describe('money that carries over', () => {
  const reserve = allocation({
    id: 'car',
    kind: 'reserve',
    amount_minor: 5000,
    opening_minor: 10_000,
    starts_on: '2026-04-10',
  });

  it('keeps unused contributions and ignores spending before the start', () => {
    const result = buildPlanMonth(
      ledger({
        allocations: [reserve],
        fundings: [
          funding('car', '2026-04-01', 5000),
          funding('car', '2026-05-01', 5000),
          funding('car', '2026-06-01', 5000),
        ],
        expenses: [
          expense({ amount: 999, date: '2026-04-09', allocation_id: 'car' }),
          expense({ amount: 40, date: '2026-05-02', allocation_id: 'car' }),
        ],
      }),
      NOW,
    );

    expect(result.allocations[0].left).toBe(21_000);
    expect(result.allocations[0].funded).toBe(5000);
  });

  it('charges an uncovered bill to spending money once, not every month', () => {
    const books = ledger({
      allocations: [allocation({}), reserve],
      expenses: [
        expense({ amount: 250, date: '2026-05-20', allocation_id: 'car' }),
      ],
    });
    const may = buildPlanMonth(books, new Date(2026, 4, 31));
    const june = buildPlanMonth(books, NOW);

    // 100 opening and 50 planned cover 150 of the 250.
    expect(may.allowance.left).toBe(60_000 - 10_000);
    expect(june.allowance.left).toBe(60_000);
  });

  it('starts from the last snapshot once the rows are too old to be loaded', () => {
    const result = buildPlanMonth(
      ledger({
        allocations: [{ ...reserve, starts_on: '2020-01-01' }],
        snapshots: [
          {
            id: 's',
            user_id: 'u',
            month: '2025-06-01',
            planned: { income: 0, allocations: [] },
            actual: {
              income: 0,
              unassigned: 0,
              allocations: { car: { spent: 0, funded: 0, balance: 70_000 } },
            },
          },
        ],
        fundings: [
          funding('car', '2025-06-01', 5000),
          funding('car', '2025-07-01', 5000),
        ],
        expenses: [
          expense({ amount: 40, date: '2025-06-30', allocation_id: 'car' }),
          expense({ amount: 10, date: '2025-07-01', allocation_id: 'car' }),
        ],
      }),
      NOW,
    );

    expect(result.allocations[0].left).toBe(74_000);
  });
});

it('takes fixed overspending out of the allowance, and leaves underspending', () => {
  const books = (amount: number) =>
    ledger({
      allocations: [
        allocation({}),
        allocation({ id: 'rent', kind: 'fixed', amount_minor: 70_000 }),
      ],
      expenses: [expense({ amount, allocation_id: 'rent' })],
    });

  expect(buildPlanMonth(books(720), NOW).allowance.left).toBe(58_000);
  expect(buildPlanMonth(books(650), NOW).allowance.left).toBe(60_000);
});

it('stores yen without inventing cents', () => {
  const result = buildPlanMonth(
    ledger({
      plan: { ...ledger({}).plan, currency: 'JPY' },
      expenses: [expense({ amount: 1500, allocation_id: 'spend' })],
    }),
    NOW,
  );

  expect(result.allowance.left).toBe(58_500);
});
