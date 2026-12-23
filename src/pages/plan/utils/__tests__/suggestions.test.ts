import { describe, expect, it } from 'vitest';
import { buildPlanMonth, type PlanLedger } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import { amountHintOrNull } from '@/pages/plan/utils/amountHint';
import { withAmount } from '@/pages/plan/utils/planGroups';
import { listSuggestions } from '@/pages/plan/utils/suggestions';
import type { PlanAllocation } from '@/types/BudgetPlan';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

const NOW = new Date(2026, 5, 17);
const t = ((key: string) => key) as unknown as TranslateFunction;

const allocation = (fields: Partial<PlanAllocation>): PlanAllocation =>
  ({
    id: 'food',
    name: 'Food',
    kind: 'flexible',
    cadence: 'monthly',
    amount_minor: 10_000,
    payment_source_id: null,
    opening_minor: 0,
    starts_on: '2026-01-01',
    target_minor: null,
    target_date: null,
    position: 0,
    is_archived: false,
    ...fields,
  }) as PlanAllocation;

const category = (id: string, fields: Partial<Category> = {}): Category =>
  ({ id, name: id, icon: null, type: 'expense', ...fields }) as Category;

const bill = (id: string, fields: Partial<RecurringExpense>) =>
  ({
    id,
    description: id,
    amount: 30,
    frequency: 'monthly',
    start_date: '2026-06-20',
    active: true,
    ...fields,
  }) as RecurringExpense;

// The same row in each of the last three whole months.
const everyMonth = (amount: number, fields: Partial<Expense>): Expense[] =>
  ['03', '04', '05'].map(
    (month) =>
      ({
        id: `${month}-${amount.toString()}`,
        amount,
        type: 'expense',
        date: `2026-${month}-10`,
        ...fields,
      }) as Expense,
  );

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
  sources: [],
  allocations: [],
  fundings: [],
  snapshots: [],
  expenses: [],
  incomes: [],
  recurringExpenses: [],
  recurringIncomes: [],
  categories: [],
  ...fields,
});

describe('listSuggestions', () => {
  it('offers spending no allocation pays for, the largest first', () => {
    const books = ledger({
      allocations: [
        allocation({}),
        allocation({ id: 'gone', is_archived: true }),
      ],
      categories: [
        category('groceries', { allocation_id: 'food' }),
        category('gifts'),
        category('health', { allocation_id: 'gone' }),
      ],
      recurringExpenses: [bill('gym', { allocation_id: 'food' })],
      expenses: [
        ...everyMonth(200, { category_id: 'groceries' }),
        ...everyMonth(20, { category_id: 'gifts' }),
        ...everyMonth(50, { category_id: 'health' }),
        ...everyMonth(35, {
          category_id: 'gifts',
          recurring_expense_id: 'gym',
        }),
      ],
    });

    expect(
      listSuggestions('spending', books, NOW, t).map((item) => [
        item.id,
        item.amount,
      ]),
    ).toEqual([
      ['health', 5000],
      ['gifts', 2000],
    ]);
  });

  it('saves up for a yearly bill in the months it has left', () => {
    const books = ledger({
      allocations: [allocation({})],
      recurringExpenses: [
        bill('insurance', {
          amount: 180,
          frequency: 'yearly',
          start_date: '2026-08-12',
        }),
        bill('phone', {}),
        bill('rent', { allocation_id: 'food' }),
        bill('old', { active: false }),
      ],
    });

    expect(
      listSuggestions('bills', books, NOW, t).map((item) => [
        item.id,
        item.values.kind,
        item.amount,
      ]),
    ).toEqual([
      ['phone', 'fixed', 3000],
      ['insurance', 'reserve', 6000],
    ]);
  });

  it('offers an emergency fund once', () => {
    const idsOf = (allocations: PlanAllocation[]) =>
      listSuggestions(
        'savings',
        ledger({ allocations, recurringExpenses: [bill('phone', {})] }),
        NOW,
        t,
      ).map((item) => item.id);

    expect(idsOf([])).toEqual(['emergency', 'investment', 'goal']);
    expect(
      idsOf([allocation({ name: 'fullPlan.addSheet.emergency' })]),
    ).toEqual(['investment', 'goal']);
  });
});

describe('amountHintOrNull', () => {
  const hintForOrNull = (books: PlanLedger) =>
    amountHintOrNull(buildPlanMonth(books, NOW).allocations[0], books, NOW);

  it('suggests what was really spent, by the week for a weekly amount', () => {
    const spent = {
      categories: [category('groceries', { allocation_id: 'food' })],
      expenses: everyMonth(130, { category_id: 'groceries' }),
    };

    expect(
      hintForOrNull(ledger({ ...spent, allocations: [allocation({})] })),
    ).toEqual({ kind: 'average', amount: 13_000 });
    expect(
      hintForOrNull(
        ledger({ ...spent, allocations: [allocation({ cadence: 'weekly' })] }),
      ),
    ).toEqual({ kind: 'average', amount: 3000 });
  });

  it('suggests the sum of the bills it pays', () => {
    const books = ledger({
      allocations: [allocation({ kind: 'fixed' })],
      recurringExpenses: [
        bill('phone', { allocation_id: 'food' }),
        bill('net', { amount: 40, allocation_id: 'food' }),
        bill('other', {}),
      ],
    });

    expect(hintForOrNull(books)).toEqual({
      kind: 'bills',
      amount: 7000,
      count: 2,
    });
  });
});

describe('withAmount', () => {
  const INCOME = {
    id: 'pay',
    user_id: 'u',
    amount: 1000,
    description: 'Pay',
    date: '2026-06-02',
    created_at: '',
    type: 'income' as const,
  };

  it('takes more savings from what there is to spend', () => {
    const pot = allocation({ kind: 'goal', amount_minor: 1000 });
    const month = buildPlanMonth(
      ledger({ allocations: [pot], incomes: [INCOME] }),
      NOW,
    );
    const next = withAmount(month, pot, 5000);

    expect(month.toSpend.total).toBe(99_000);
    expect(next.toSpend.total).toBe(95_000);
    expect(next.toSpend.left).toBe(95_000);
  });

  it('counts a weekly limit once a week and takes nothing for it', () => {
    const weekly = allocation({
      kind: 'flexible',
      cadence: 'weekly',
      amount_minor: 1000,
    });
    const month = buildPlanMonth(
      ledger({ allocations: [weekly], incomes: [INCOME] }),
      NOW,
    );
    // June 2026 has five Mondays.
    const next = withAmount(month, weekly, 2000);

    expect(next.toSpend.total).toBe(month.toSpend.total);
    expect(next.allocations[0].planned).toBe(10_000);
  });
});
