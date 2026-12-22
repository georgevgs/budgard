import type { PlanIncome } from '@/constants/budgetPlan';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

type IncomeWrite = { fields: Partial<Expense>; incomeId: string | undefined };

// Confirming marks the row the schedule wrote. When the money arrives before
// the job has run, it writes that row itself on the scheduled day, and the
// job then skips it.
export const incomeWrite = (
  income: PlanIncome,
  schedules: RecurringExpense[],
): IncomeWrite => {
  if (null === income.row) {
    const schedule = schedules.find((item) => item.id === income.scheduleId);
    if (undefined === schedule) {
      throw new Error('Missing income schedule');
    }

    return {
      incomeId: undefined,
      fields: {
        amount: schedule.amount,
        description: schedule.description,
        category_id: schedule.category_id ?? null,
        date: income.date,
        recurring_expense_id: schedule.id,
        confirmed_at: new Date().toISOString(),
      },
    };
  } else {
    return {
      incomeId: income.row.id,
      fields: { confirmed_at: nextConfirmationOrNull(income) },
    };
  }
};

const nextConfirmationOrNull = (income: PlanIncome): string | null => {
  if (income.isReceived) {
    return null;
  } else {
    return new Date().toISOString();
  }
};
