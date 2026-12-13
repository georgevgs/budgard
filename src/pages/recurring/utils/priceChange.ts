import { roundMoney, toMinorUnits } from '@/constants/money';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

export type PriceChange = {
  lastAmount: number;
  // Last charge minus planned amount, so a positive number is a price rise.
  difference: number;
};

const compareNewestFirst = (first: Expense, second: Expense): number => {
  if (first.date !== second.date) {
    return second.date.localeCompare(first.date);
  } else {
    return second.created_at.localeCompare(first.created_at);
  }
};

export const findPriceChangeOrNull = (
  recurring: RecurringExpense,
  expenses: Expense[],
  currency: string,
): PriceChange | null => {
  const linked = expenses.filter(
    (expense) => recurring.id === expense.recurring_expense_id,
  );
  const [latest] = [...linked].sort(compareNewestFirst);

  if (undefined === latest) {
    return null;
  } else if (
    toMinorUnits(latest.amount, currency) ===
    toMinorUnits(recurring.amount, currency)
  ) {
    return null;
  } else {
    return {
      lastAmount: latest.amount,
      difference: roundMoney(latest.amount - recurring.amount, currency),
    };
  }
};
