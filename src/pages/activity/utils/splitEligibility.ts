import type { Expense } from '@/types/Expense';

const isFilled = (value: string | null | undefined): boolean =>
  undefined !== value && null !== value && '' !== value;

// Splitting rewrites the amount, so it follows the same rules as editing:
// not for debt payments, recurring-generated rows, or refunds.
export const canSplit = (expense: Expense): boolean =>
  'debt_payment' !== expense.type &&
  false === isFilled(expense.debt_id) &&
  false === isFilled(expense.recurring_expense_id) &&
  0 < expense.amount;
