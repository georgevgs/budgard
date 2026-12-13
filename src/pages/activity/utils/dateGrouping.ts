import { format, parseISO, isToday, isYesterday } from 'date-fns';
import { enUS } from 'date-fns/locale';
import type { Expense } from '@/types/Expense';
import type { TranslateFunction } from '@/constants/translate';

type Locale = typeof enUS;

export type DateGroup = {
  label: string;
  date: string;
  expenses: Expense[];
};

export const getDateLabel = (
  dateString: string,
  dateLocale: Locale,
  t: TranslateFunction,
): string => {
  const parsed = parseISO(dateString);

  if (isToday(parsed)) {
    return t('dateGroup.today');
  } else if (isYesterday(parsed)) {
    return t('dateGroup.yesterday');
  } else {
    return format(parsed, 'EEEE, d MMM', { locale: dateLocale });
  }
};

export const groupExpensesByDate = (
  expenses: Expense[],
  dateLocale: Locale,
  t: TranslateFunction,
): DateGroup[] => {
  const groups = new Map<string, Expense[]>();

  for (const expense of expenses) {
    const dateKey = expense.date;
    const existing = groups.get(dateKey);
    if (existing) {
      existing.push(expense);
    } else {
      groups.set(dateKey, [expense]);
    }
  }

  return Array.from(groups.entries()).map(([date, groupExpenses]) => ({
    label: getDateLabel(date, dateLocale, t),
    date,
    expenses: groupExpenses,
  }));
};
