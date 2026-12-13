import { format, startOfMonth, subMonths } from 'date-fns';
import { roundMoney, sumAmounts } from '@/constants/money';
import { countsAsSpending } from '@/constants/spending';
import type { Expense } from '@/types/Expense';

const WINDOW_MONTHS = 3;

// What each category cost per month over the last three complete months, in
// whole currency units. Months before the first stored row are unknown, not
// zero, so tracking that started inside the window shortens the divisor.
export const getRecentCategoryAverages = (
  expenses: Expense[],
  now: Date,
  currency: string,
): Map<string, number> => {
  const windowMonthKeys = getWindowMonthKeys(now);
  const firstMonthKey = findFirstMonthKeyOrNull(expenses);
  const averages = new Map<string, number>();

  if (null !== firstMonthKey) {
    const observedMonthKeys = windowMonthKeys.filter(
      (monthKey) => monthKey >= firstMonthKey,
    );
    const amountsByCategory = groupWindowAmounts(expenses, observedMonthKeys);

    if (0 < observedMonthKeys.length) {
      for (const [categoryId, amounts] of amountsByCategory) {
        const monthlyAverage =
          sumAmounts(amounts, currency) / observedMonthKeys.length;
        const wholeUnits = Math.ceil(roundMoney(monthlyAverage, currency));

        if (0 < wholeUnits) {
          averages.set(categoryId, wholeUnits);
        }
      }
    }
  }

  return averages;
};

const getWindowMonthKeys = (now: Date): string[] => {
  const currentMonthStart = startOfMonth(now);

  return Array.from({ length: WINDOW_MONTHS }, (_, offset) =>
    format(subMonths(currentMonthStart, offset + 1), 'yyyy-MM'),
  );
};

const findFirstMonthKeyOrNull = (expenses: Expense[]): string | null => {
  return expenses.reduce<string | null>((first, expense) => {
    const monthKey = expense.date.slice(0, 7);

    if (null === first || monthKey < first) {
      return monthKey;
    } else {
      return first;
    }
  }, null);
};

const groupWindowAmounts = (
  expenses: Expense[],
  monthKeys: string[],
): Map<string, number[]> => {
  const amountsByCategory = new Map<string, number[]>();

  for (const expense of expenses) {
    const categoryId = expense.category_id;

    if (
      undefined !== categoryId &&
      null !== categoryId &&
      countsAsSpending(expense) &&
      monthKeys.includes(expense.date.slice(0, 7))
    ) {
      const amounts = amountsByCategory.get(categoryId) ?? [];

      amountsByCategory.set(categoryId, [...amounts, expense.amount]);
    }
  }

  return amountsByCategory;
};
