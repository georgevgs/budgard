import { describe, expect, it } from 'vitest';
import type { PlanIncome } from '@/constants/budgetPlan';
import { incomeWrite } from '@/pages/plan/utils/incomeWrite';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

const pending: PlanIncome = {
  key: 'job|2026-12-25',
  description: 'Salary',
  date: '2026-12-25',
  amount: 240_000,
  isReceived: false,
  scheduleId: 'job',
  row: null,
};
const JOB = {
  id: 'job',
  amount: 2400,
  description: 'Salary',
} as RecurringExpense;

describe('incomeWrite', () => {
  it('writes the scheduled day and schedule, so the job cannot add it again', () => {
    const { fields, incomeId } = incomeWrite(pending, [JOB]);

    expect(incomeId).toBeUndefined();
    expect(fields).toMatchObject({
      amount: 2400,
      date: '2026-12-25',
      recurring_expense_id: 'job',
    });
    expect(fields.confirmed_at).toBeTruthy();
  });

  it('confirms and unconfirms a row without touching its amount', () => {
    const row = { id: 'row' } as Expense;
    const confirmed = incomeWrite({ ...pending, row }, [JOB]);
    const undone = incomeWrite({ ...pending, row, isReceived: true }, [JOB]);

    expect(confirmed.incomeId).toBe('row');
    expect(Object.keys(confirmed.fields)).toEqual(['confirmed_at']);
    expect(undone.fields).toEqual({ confirmed_at: null });
  });
});
