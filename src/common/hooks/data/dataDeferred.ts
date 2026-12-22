import { dataService } from '@/common/api/dataService';
import type { DataSession } from '@/common/hooks/data/dataSession';
import type { RecurringExpense } from '@/types/RecurringExpense';

// Recurring incomes feed Plan's timeline, so they retain foreground freshness
// without holding back Today's first answer.
export const fetchDeferredData = async (
  session: DataSession,
  signal: AbortSignal,
): Promise<RecurringExpense[]> => {
  const recurringIncomes = await dataService.getRecurringIncomes(
    session.userId,
    signal,
  );
  signal.throwIfAborted();
  session.setters.setRecurringIncomes(recurringIncomes);
  session.setters.setIsSecondaryLoaded(true);

  return recurringIncomes;
};
